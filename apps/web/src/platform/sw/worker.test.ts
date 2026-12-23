import { describe, expect, it, vi } from 'vitest';
import { API_CACHE, ASSET_CACHE, CACHED_AT_HEADER, OFFLINE_HEADER, PRECACHE, type PrecacheEntry } from './rules.ts';
import {
  type LifecycleEvent,
  type WorkerClient,
  type WorkerConfig,
  type WorkerFetchEvent,
  type WorkerMessageEvent,
  type WorkerScope,
  NOTICE_INTERVAL_MS,
  WRITE_SETTLE_MS,
  installWorker,
} from './worker.ts';

const ORIGIN = 'https://guild.test';

// --- an in-memory Cache Storage ---------------------------------------------------------------------------

const urlOf = (key: RequestInfo | URL): string => (typeof key === 'string' ? key : key instanceof URL ? key.href : key.url);

class MemoryCache {
  entries: { url: string; response: Response }[] = [];
  async match(key: RequestInfo | URL): Promise<Response | undefined> {
    return this.entries.find((entry) => entry.url === urlOf(key))?.response.clone();
  }
  async put(key: RequestInfo | URL, response: Response): Promise<void> {
    const url = urlOf(key);
    this.entries = this.entries.filter((entry) => entry.url !== url);
    this.entries.push({ url, response });
  }
  async delete(key: RequestInfo | URL): Promise<boolean> {
    const before = this.entries.length;
    this.entries = this.entries.filter((entry) => entry.url !== urlOf(key));
    return this.entries.length < before;
  }
  async keys(): Promise<Request[]> {
    return this.entries.map((entry) => new Request(entry.url));
  }
  urls(): string[] {
    return this.entries.map((entry) => entry.url.replace(ORIGIN, ''));
  }
}

class MemoryCacheStorage {
  stores = new Map<string, MemoryCache>();
  async open(name: string): Promise<MemoryCache> {
    let cache = this.stores.get(name);
    if (!cache) this.stores.set(name, (cache = new MemoryCache()));
    return cache;
  }
  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
  urls(name: string): string[] {
    return this.stores.get(name)?.urls() ?? [];
  }
}

// --- a worker scope with a scripted network ------------------------------------------------------------------

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify({ ok: status < 400, data }), { status, headers: { 'content-type': 'application/json' } });

const PRECACHE_LIST: PrecacheEntry[] = [
  { url: '/index.html', revision: 'r1' },
  { url: '/assets/index-abc.js', revision: null },
  { url: '/assets/index-abc.css', revision: null },
];

function harness(overrides: Partial<WorkerConfig> = {}) {
  const caches = new MemoryCacheStorage();
  const listeners: {
    install?: (event: LifecycleEvent) => void;
    activate?: (event: LifecycleEvent) => void;
    fetch?: (event: WorkerFetchEvent) => void;
    message?: (event: WorkerMessageEvent) => void;
  } = {};
  const newWindow = () => ({ postMessage: vi.fn<WorkerClient['postMessage']>() });
  const windows = [newWindow()];
  const clock = { now: 1_000_000 };
  /** path (with query) -> what the network answers; a missing path is a network failure. */
  const routes = new Map<string, () => Response | Promise<Response>>();
  const requests: string[] = [];

  const scope: WorkerScope = {
    location: { origin: ORIGIN },
    caches: caches as unknown as CacheStorage,
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll: vi.fn(async () => windows),
    },
    fetch: async (input) => {
      const url = new URL(typeof input === 'string' ? input : input.url);
      const key = url.pathname + url.search;
      requests.push(key);
      const answer = routes.get(key);
      if (!answer) throw new TypeError('Failed to fetch');
      return answer();
    },
    skipWaiting: vi.fn(async () => undefined),
    addEventListener: (type: string, listener: never) => {
      (listeners as Record<string, unknown>)[type] = listener;
    },
  };
  installWorker(scope, { version: 'v1', precache: PRECACHE_LIST, shellUrl: '/index.html', now: () => clock.now, ...overrides });

  const lifecycle = async (type: 'install' | 'activate'): Promise<void> => {
    const pending: Promise<unknown>[] = [];
    listeners[type]?.({ waitUntil: (promise) => void pending.push(promise) });
    await Promise.all(pending);
  };

  /** Dispatches a fetch event. `response` is undefined when the worker left the request to the browser. */
  const dispatch = async (
    path: string,
    init: RequestInit & { navigate?: boolean } = {},
  ): Promise<{ response: Response | undefined; error: unknown; background: () => Promise<void> }> => {
    const { navigate, ...requestInit } = init;
    const request = new Request(path.startsWith('http') ? path : ORIGIN + path, requestInit);
    if (navigate) Object.defineProperty(request, 'mode', { value: 'navigate' });
    const pending: Promise<unknown>[] = [];
    let responding: Promise<Response> | undefined;
    listeners.fetch?.({
      request,
      waitUntil: (promise) => void pending.push(promise),
      respondWith: (response) => {
        responding = Promise.resolve(response);
      },
    });
    let response: Response | undefined;
    let error: unknown;
    try {
      response = await responding;
    } catch (caught) {
      error = caught;
    }
    return { response, error, background: async () => void (await Promise.allSettled(pending)) };
  };

  const message = async (data: unknown): Promise<void> => {
    const pending: Promise<unknown>[] = [];
    listeners.message?.({ data, waitUntil: (promise) => void pending.push(promise) });
    await Promise.all(pending);
  };

  return { scope, caches, windows, newWindow, clock, routes, requests, lifecycle, dispatch, message };
}

function serveBuild(h: ReturnType<typeof harness>): void {
  h.routes.set('/index.html', () => new Response('<html>shell</html>', { headers: { 'content-type': 'text/html' } }));
  h.routes.set('/assets/index-abc.js', () => new Response('js'));
  h.routes.set('/assets/index-abc.css', () => new Response('css'));
}

const LESSON = '/api/learning/lessons/offers/the-grand-slam-offer';

describe('install and activate', () => {
  it('stores the app shell and every script and stylesheet of the build', async () => {
    const h = harness();
    serveBuild(h);
    await h.lifecycle('install');
    expect(h.caches.urls(PRECACHE).sort()).toEqual(['/assets/index-abc.css', '/assets/index-abc.js', '/index.html?__rev=r1']);
    expect(h.scope.skipWaiting).not.toHaveBeenCalled();
  });

  it('downloads only what a previous version did not already store', async () => {
    const h = harness();
    serveBuild(h);
    const cache = await h.caches.open(PRECACHE);
    await cache.put(`${ORIGIN}/assets/index-abc.js`, new Response('js'));
    await h.lifecycle('install');
    expect(h.requests.sort()).toEqual(['/assets/index-abc.css', '/index.html']);
  });

  it('fails the install when a file is missing, so a half-stored build never takes over', async () => {
    const h = harness();
    serveBuild(h);
    h.routes.set('/assets/index-abc.css', () => new Response('Not found', { status: 404 }));
    await expect(h.lifecycle('install')).rejects.toThrow(/index-abc\.css.*404/);
  });

  it('removes the previous build and unknown caches on activation, then takes control', async () => {
    const h = harness();
    serveBuild(h);
    const precache = await h.caches.open(PRECACHE);
    await precache.put(`${ORIGIN}/index.html?__rev=old`, new Response('old shell'));
    await precache.put(`${ORIGIN}/assets/index-old.js`, new Response('old js'));
    await h.caches.open('guild-api-v0');
    await h.caches.open('someone-elses-cache');

    await h.lifecycle('install');
    await h.lifecycle('activate');

    expect(h.caches.urls(PRECACHE).sort()).toEqual(['/assets/index-abc.css', '/assets/index-abc.js', '/index.html?__rev=r1']);
    expect(await h.caches.keys()).toEqual(expect.arrayContaining([PRECACHE, 'someone-elses-cache']));
    expect(await h.caches.keys()).not.toContain('guild-api-v0');
    expect(h.scope.clients.claim).toHaveBeenCalledTimes(1);
  });
});

describe('the app shell', () => {
  it('opens any page offline from the stored shell', async () => {
    const h = harness();
    serveBuild(h);
    await h.lifecycle('install');
    h.routes.clear(); // offline

    const { response } = await h.dispatch('/learn/offers/the-grand-slam-offer', { navigate: true });
    expect(await response?.text()).toBe('<html>shell</html>');
    const script = await h.dispatch('/assets/index-abc.js');
    expect(await script.response?.text()).toBe('js');
  });

  it('falls back to the network when the shell is not stored', async () => {
    const h = harness();
    h.routes.set('/home', () => new Response('from the server'));
    const { response } = await h.dispatch('/home', { navigate: true });
    expect(await response?.text()).toBe('from the server');
  });

  it('caches other hashed assets the first time they are used', async () => {
    const h = harness();
    h.routes.set('/assets/fraunces-latin.woff2', () => new Response('font'));
    const first = await h.dispatch('/assets/fraunces-latin.woff2');
    expect(await first.response?.text()).toBe('font');
    await first.background();
    h.routes.clear();
    const second = await h.dispatch('/assets/fraunces-latin.woff2');
    expect(await second.response?.text()).toBe('font');
    expect(h.caches.urls(ASSET_CACHE)).toEqual(['/assets/fraunces-latin.woff2']);
  });

  it('does not cache a failed asset request', async () => {
    const h = harness();
    h.routes.set('/assets/missing.woff2', () => new Response('Not found', { status: 404 }));
    const { response, background } = await h.dispatch('/assets/missing.woff2');
    await background();
    expect(response?.status).toBe(404);
    expect(h.caches.urls(ASSET_CACHE)).toEqual([]);
  });
});

describe('what is never intercepted', () => {
  it('leaves auth, writes, the realtime stream, AI and other origins to the browser', async () => {
    const h = harness();
    const untouched: [string, RequestInit?][] = [
      ['/api/auth/me'],
      ['/api/auth/login', { method: 'POST', body: '{}' }],
      ['/api/me', { method: 'PATCH', body: '{}' }],
      ['/api/stream', { headers: { accept: 'text/event-stream' } }],
      ['/api/ai/chat', { method: 'POST', body: '{}' }],
      ['/api/ai/conversations'],
      ['/api/billing/subscription'],
      ['/api/messaging/conversations'],
      ['/api/community/posts'],
      ['/api/learning/lessons/a/b/complete', { method: 'POST' }],
      ['https://images.example.com/avatar.png'],
    ];
    for (const [path, init] of untouched) {
      const { response, background } = await h.dispatch(path, init);
      await background();
      expect(response, path).toBeUndefined();
    }
    expect(h.requests).toEqual([]);
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });
});

describe('lesson and library reads', () => {
  it('stores a read and then answers from the stored copy while refreshing it', async () => {
    const h = harness();
    let version = 1;
    h.routes.set(LESSON, () => json({ title: 'The Grand Slam Offer', version }));

    const first = await h.dispatch(LESSON);
    expect(await first.response?.json()).toEqual({ ok: true, data: { title: 'The Grand Slam Offer', version: 1 } });
    await first.background();
    expect(h.caches.urls(API_CACHE)).toEqual([LESSON]);

    version = 2;
    h.clock.now += 60_000;
    const second = await h.dispatch(LESSON);
    // Stale-while-revalidate: the stored copy at once...
    expect((await second.response?.json()).data.version).toBe(1);
    expect(second.response?.headers.get(CACHED_AT_HEADER)).toBe('1000000');
    await second.background();
    // ...the fresh one stored for next time, and the page told to refetch.
    expect(h.windows[0]?.postMessage).toHaveBeenCalledWith({ type: 'guild:api-updated', path: LESSON, queryRoot: 'learning' });
    const third = await h.dispatch(LESSON);
    expect((await third.response?.json()).data.version).toBe(2);
  });

  it('says nothing when the refreshed copy is identical', async () => {
    const h = harness();
    h.routes.set('/api/catalog', () => json({ tracks: 48 }));
    await (await h.dispatch('/api/catalog')).background();
    await (await h.dispatch('/api/catalog')).background();
    expect(h.requests).toEqual(['/api/catalog', '/api/catalog']);
    expect(h.windows[0]?.postMessage).not.toHaveBeenCalled();
  });

  it('cannot be driven into a refetch loop by a response that changes every time', async () => {
    const h = harness();
    let counter = 0;
    h.routes.set('/api/learning/stats', () => json({ generated: counter++ }));
    await (await h.dispatch('/api/learning/stats')).background();
    for (let i = 0; i < 5; i++) await (await h.dispatch('/api/learning/stats')).background();
    expect(h.windows[0]?.postMessage).toHaveBeenCalledTimes(1);
    h.clock.now += NOTICE_INTERVAL_MS + 1;
    await (await h.dispatch('/api/learning/stats')).background();
    expect(h.windows[0]?.postMessage).toHaveBeenCalledTimes(2);
  });

  it('keeps separate copies per query string', async () => {
    const h = harness();
    h.routes.set('/api/search/lessons?q=offer', () => json(['offer']));
    h.routes.set('/api/search/lessons?q=email', () => json(['email']));
    await (await h.dispatch('/api/search/lessons?q=offer')).background();
    await (await h.dispatch('/api/search/lessons?q=email')).background();
    h.routes.clear();
    expect((await (await h.dispatch('/api/search/lessons?q=email')).response?.json()).data).toEqual(['email']);
    expect((await (await h.dispatch('/api/search/lessons?q=offer')).response?.json()).data).toEqual(['offer']);
  });

  it('keeps an opened lesson readable offline and marks the answer as stored', async () => {
    const h = harness();
    h.routes.set(LESSON, () => json({ title: 'The Grand Slam Offer' }));
    await (await h.dispatch(LESSON)).background();
    h.routes.clear(); // offline

    // Within the stale-while-revalidate window...
    const fresh = await h.dispatch(LESSON);
    expect((await fresh.response?.json()).data.title).toBe('The Grand Slam Offer');
    await fresh.background();

    // ...and after a write made the copy "unconfirmed": the network is tried first, then the copy is used.
    await (await h.dispatch('/api/learning/lessons/a/b/bookmark', { method: 'PUT' })).background();
    const afterWrite = await h.dispatch(LESSON);
    expect((await afterWrite.response?.json()).data.title).toBe('The Grand Slam Offer');
    expect(afterWrite.response?.headers.get(OFFLINE_HEADER)).toBe('1');
  });

  it('fails like the network does when nothing is stored', async () => {
    const h = harness();
    const { response, error } = await h.dispatch(LESSON);
    expect(response).toBeUndefined();
    expect(error).toBeInstanceOf(TypeError);
  });

  it('always shows the result of a write: reads go to the network first after one', async () => {
    const h = harness();
    let completed = false;
    h.routes.set(LESSON, () => json({ completed }));
    await (await h.dispatch(LESSON)).background();

    // The member completes the lesson; the app refetches it.
    completed = true;
    h.clock.now += 5_000;
    await (await h.dispatch(`${LESSON}/complete`, { method: 'POST' })).background();
    h.clock.now += 200;
    const afterWrite = await h.dispatch(LESSON);
    expect((await afterWrite.response?.json()).data.completed).toBe(true);
    await afterWrite.background();

    // A copy fetched while the write may still have been in flight is not trusted either.
    h.clock.now += 1_000;
    completed = false;
    expect((await (await h.dispatch(LESSON)).response?.json()).data.completed).toBe(false);

    // Once things have settled, stored copies are used again.
    h.clock.now += WRITE_SETTLE_MS;
    await (await h.dispatch(LESSON)).background();
    h.clock.now += 1_000;
    completed = true;
    expect((await (await h.dispatch(LESSON)).response?.json()).data.completed).toBe(false);
  });

  it('remembers a write across a restart of the worker', async () => {
    const first = harness();
    let completed = false;
    first.routes.set(LESSON, () => json({ completed }));
    await (await first.dispatch(LESSON)).background();
    first.clock.now += 1_000;
    await (await first.dispatch(`${LESSON}/complete`, { method: 'POST' })).background();

    // A new worker instance over the same caches.
    const second = harness();
    second.caches.stores = first.caches.stores;
    second.clock.now = first.clock.now + 100;
    completed = true;
    second.routes.set(LESSON, () => json({ completed }));
    expect((await (await second.dispatch(LESSON)).response?.json()).data.completed).toBe(true);
  });

  it('uses the stored copy when the server is failing or too slow', async () => {
    const h = harness({ networkTimeoutMs: 20 });
    h.routes.set(LESSON, () => json({ title: 'stored' }));
    await (await h.dispatch(LESSON)).background();
    await (await h.dispatch('/api/learning/x', { method: 'POST' })).background(); // forces network-first

    h.routes.set(LESSON, () => json(null, 503));
    const failing = await h.dispatch(LESSON);
    expect((await failing.response?.json()).data.title).toBe('stored');
    expect(failing.response?.headers.get(OFFLINE_HEADER)).toBe('1');

    h.routes.set(LESSON, () => new Promise((resolve) => setTimeout(() => resolve(json({ title: 'slow but new' })), 80)));
    const slow = await h.dispatch(LESSON);
    expect((await slow.response?.json()).data.title).toBe('stored');
    await slow.background();
    // The late answer still replaced the stored copy.
    h.routes.clear();
    expect((await (await h.dispatch(LESSON)).response?.json()).data.title).toBe('slow but new');
  });

  it('does not store errors, and forgets a lesson the member can no longer read', async () => {
    const h = harness();
    h.routes.set(LESSON, () => json({ title: 'pro lesson' }));
    await (await h.dispatch(LESSON)).background();

    h.routes.set(LESSON, () => json(null, 402));
    h.clock.now += 1_000;
    const stale = await h.dispatch(LESSON);
    expect((await stale.response?.json()).data.title).toBe('pro lesson');
    await stale.background();
    expect(h.caches.urls(API_CACHE)).toEqual([]);
    expect(h.windows[0]?.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'guild:api-updated', path: LESSON }));

    const refused = await h.dispatch(LESSON);
    expect(refused.response?.status).toBe(402);
    await refused.background();
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });

  it('does not store a response that is not JSON', async () => {
    const h = harness();
    h.routes.set('/api/learning/library', () => new Response('<html>captive portal</html>', { headers: { 'content-type': 'text/html' } }));
    await (await h.dispatch('/api/learning/library')).background();
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });

  it('bounds the number of stored reads, dropping the oldest', async () => {
    const h = harness({ maxApiEntries: 3 });
    for (let i = 1; i <= 5; i++) {
      h.routes.set(`/api/learning/tracks/t${i}`, () => json({ i }));
      await (await h.dispatch(`/api/learning/tracks/t${i}`)).background();
    }
    expect(h.caches.urls(API_CACHE)).toEqual(['/api/learning/tracks/t3', '/api/learning/tracks/t4', '/api/learning/tracks/t5']);
  });
});

describe('member data never outlives the session', () => {
  async function withStoredLesson() {
    const h = harness();
    h.routes.set(LESSON, () => json({ notes: 'private' }));
    await (await h.dispatch(LESSON)).background();
    expect(h.caches.urls(API_CACHE)).toEqual([LESSON]);
    return h;
  }

  it('is removed when the member signs out, and when someone signs in', async () => {
    for (const path of ['/api/auth/logout', '/api/auth/login', '/api/auth/register']) {
      const h = await withStoredLesson();
      await (await h.dispatch(path, { method: 'POST' })).background();
      expect(h.caches.urls(API_CACHE), path).toEqual([]);
    }
  });

  it('is removed when the server says the session has ended', async () => {
    const h = await withStoredLesson();
    h.routes.set('/api/learning/library', () => json(null, 401));
    const { response, background } = await h.dispatch('/api/learning/library');
    await background();
    expect(response?.status).toBe(401);
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });

  it('is removed when the page reports a different member', async () => {
    const h = await withStoredLesson();
    await h.message({ type: 'guild:user', userId: 'ada' });
    expect(h.caches.urls(API_CACHE)).toEqual([LESSON]); // first report: nothing to compare with
    await h.message({ type: 'guild:user', userId: 'ada' });
    expect(h.caches.urls(API_CACHE)).toEqual([LESSON]);
    await h.message({ type: 'guild:user', userId: 'grace' });
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });

  it('is removed when the page reports that nobody is signed in', async () => {
    const h = await withStoredLesson();
    await h.message({ type: 'guild:user', userId: 'ada' });
    await h.message({ type: 'guild:user', userId: null });
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });

  it('does not store an answer that arrives after the member signed out', async () => {
    const h = harness();
    let release: (response: Response) => void = () => undefined;
    h.routes.set(LESSON, () => new Promise<Response>((resolve) => (release = resolve)));
    const pending = h.dispatch(LESSON);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await (await h.dispatch('/api/auth/logout', { method: 'POST' })).background();
    release(json({ notes: 'private' }));
    const { response, background } = await pending;
    await background();
    expect(response?.status).toBe(200);
    expect(h.caches.urls(API_CACHE)).toEqual([]);
  });
});

describe('commands from the page', () => {
  it('takes over when the member accepts the update', async () => {
    const h = harness();
    await h.message({ type: 'guild:skip-waiting' });
    expect(h.scope.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('takes over at start-up only when no other tab is open', async () => {
    const h = harness();
    h.windows.push(h.newWindow());
    await h.message({ type: 'guild:activate-if-only-client' });
    expect(h.scope.skipWaiting).not.toHaveBeenCalled();
    h.windows.pop();
    await h.message({ type: 'guild:activate-if-only-client' });
    expect(h.scope.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('ignores anything else', async () => {
    const h = harness();
    await h.message({ type: 'SKIP_WAITING' });
    await h.message('guild:skip-waiting');
    await h.message(null);
    expect(h.scope.skipWaiting).not.toHaveBeenCalled();
  });
});
