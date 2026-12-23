import {
  API_CACHE,
  ASSET_CACHE,
  CACHED_AT_HEADER,
  CACHE_NAMES,
  CACHE_PREFIX,
  META_CACHE,
  OFFLINE_HEADER,
  PRECACHE,
  type ApiCacheRule,
  type PrecacheEntry,
  type WorkerNotice,
  isWorkerCommand,
  precacheKey,
  routeRequest,
} from './rules.ts';

/**
 * The service worker's behaviour, written against a small interface instead of the worker globals so the
 * unit tests can run it with an in-memory cache and a scripted network (see worker.test.ts).
 * `sw.ts` is the entry that the build turns into /sw.js; the routing policy is documented in rules.ts.
 */

// The parts of ServiceWorkerGlobalScope this file uses. (The "webworker" type library cannot be loaded next
// to "dom" in one TypeScript project, so they are declared here.)
export interface WorkerClient {
  postMessage(message: unknown): void;
}
export interface WorkerClients {
  claim(): Promise<void>;
  matchAll(options?: { type?: 'window'; includeUncontrolled?: boolean }): Promise<readonly WorkerClient[]>;
}
export interface LifecycleEvent {
  waitUntil(promise: Promise<unknown>): void;
}
export interface WorkerFetchEvent extends LifecycleEvent {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}
export interface WorkerMessageEvent extends LifecycleEvent {
  readonly data: unknown;
}
export interface WorkerScope {
  readonly location: { readonly origin: string };
  readonly caches: CacheStorage;
  readonly clients: WorkerClients;
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: LifecycleEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: WorkerFetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: WorkerMessageEvent) => void): void;
}

export interface WorkerConfig {
  /** Identifies the build; a different value means a different /sw.js, which is what makes the browser update. */
  version: string;
  precache: readonly PrecacheEntry[];
  /** The precached document answered for every page navigation. */
  shellUrl: string;
  /** How long a lesson read waits for the network before a stored copy is shown instead. */
  networkTimeoutMs?: number;
  maxApiEntries?: number;
  maxAssetEntries?: number;
  now?: () => number;
}

/**
 * After a write, reads go to the network first for this long, and what they fetch is not trusted as "fresh":
 * the member must always see the result of what they just did (a completed lesson, a new bookmark).
 */
export const WRITE_SETTLE_MS = 15_000;
/** At most one "this changed" notice per URL in this window, so a response that differs every time cannot cause a refetch loop. */
export const NOTICE_INTERVAL_MS = 30_000;

const INSTALL_CONCURRENCY = 6;
const MATCH: CacheQueryOptions = { ignoreVary: true };

interface Meta {
  /** When the page last wrote to the API. */
  mutatedAt: number;
  /** The signed-in member, null when signed out; absent until the page has said so. */
  userId?: string | null;
}

const noop = (): void => undefined;

export function installWorker(scope: WorkerScope, config: WorkerConfig): void {
  const origin = scope.location.origin;
  const now = config.now ?? Date.now;
  const networkTimeoutMs = config.networkTimeoutMs ?? 4000;
  const maxApiEntries = config.maxApiEntries ?? 250;
  const maxAssetEntries = config.maxAssetEntries ?? 120;
  const metaUrl = `${origin}/__guild/sw-meta`;

  /** path -> cache key, for every file of this build. */
  const precached = new Map<string, string>();
  for (const entry of config.precache) precached.set(entry.url, precacheKey(entry, origin));

  /** Bumped whenever member data is thrown away; a response that was requested before the bump is not stored. */
  let epoch = 0;
  /** The latest write seen by this worker instance (the stored copy survives a restart of the worker). */
  let mutatedAt = 0;
  let metaPromise: Promise<Meta> | null = null;
  const lastNotice = new Map<string, number>();

  // -------------------------------------------------------------------------
  // Install and activate
  // -------------------------------------------------------------------------

  async function precacheAll(): Promise<void> {
    const cache = await scope.caches.open(PRECACHE);
    const stored = new Set((await cache.keys()).map((request) => request.url));
    const missing = config.precache.filter((entry) => !stored.has(precacheKey(entry, origin)));

    let next = 0;
    const worker = async (): Promise<void> => {
      for (let entry = missing[next++]; entry !== undefined; entry = missing[next++]) {
        // "reload" skips the HTTP cache: a stale copy must never be stored under a new revision.
        const response = await scope.fetch(new Request(origin + entry.url, { cache: 'reload', credentials: 'same-origin' }));
        if (response.status !== 200) throw new Error(`Could not store ${entry.url} for offline use (HTTP ${response.status})`);
        await cache.put(precacheKey(entry, origin), await withoutRedirect(response));
      }
    };
    // Any failure rejects the install: the previous worker (and its complete set of files) stays in charge,
    // and the browser tries again on the next visit.
    await Promise.all(Array.from({ length: Math.min(INSTALL_CONCURRENCY, missing.length) }, worker));
  }

  async function cleanUp(): Promise<void> {
    const names = await scope.caches.keys();
    await Promise.all(
      names.filter((name) => name.startsWith(CACHE_PREFIX) && !CACHE_NAMES.includes(name)).map((name) => scope.caches.delete(name)),
    );
    const cache = await scope.caches.open(PRECACHE);
    const wanted = new Set(precached.values());
    await Promise.all((await cache.keys()).filter((request) => !wanted.has(request.url)).map((request) => cache.delete(request)));
    // Take control of the pages that are already open: on a first visit that makes the app work offline
    // straight away; after an update the page reloads itself (see src/platform/service-worker.ts).
    await scope.clients.claim();
  }

  scope.addEventListener('install', (event) => {
    // No skipWaiting here: an update waits until the member accepts it, or until every tab has closed.
    event.waitUntil(precacheAll());
  });
  scope.addEventListener('activate', (event) => {
    event.waitUntil(cleanUp());
  });

  // -------------------------------------------------------------------------
  // Small persistent state
  // -------------------------------------------------------------------------

  function loadMeta(): Promise<Meta> {
    metaPromise ??= (async (): Promise<Meta> => {
      try {
        const cache = await scope.caches.open(META_CACHE);
        const stored = await cache.match(metaUrl);
        const parsed: unknown = stored ? await stored.json() : null;
        if (typeof parsed === 'object' && parsed !== null && typeof (parsed as Meta).mutatedAt === 'number') return parsed as Meta;
      } catch {
        // Unreadable state is the same as no state.
      }
      return { mutatedAt: 0 };
    })();
    return metaPromise;
  }

  async function saveMeta(patch: Partial<Meta>): Promise<void> {
    const next: Meta = { ...(await loadMeta()), ...patch };
    metaPromise = Promise.resolve(next);
    const cache = await scope.caches.open(META_CACHE);
    await cache.put(metaUrl, new Response(JSON.stringify(next), { headers: { 'content-type': 'application/json' } }));
  }

  /** Stored API responses fetched before this moment are shown only when the network fails. */
  async function settledAfter(): Promise<number> {
    const latestWrite = Math.max(mutatedAt, (await loadMeta()).mutatedAt);
    return latestWrite === 0 ? 0 : latestWrite + WRITE_SETTLE_MS;
  }

  async function forgetMemberData(): Promise<void> {
    epoch += 1;
    lastNotice.clear();
    await scope.caches.delete(API_CACHE);
  }

  async function noteWrite(sessionBoundary: boolean): Promise<void> {
    mutatedAt = now();
    if (sessionBoundary) await forgetMemberData();
    await saveMeta({ mutatedAt });
  }

  // -------------------------------------------------------------------------
  // Responses
  // -------------------------------------------------------------------------

  async function fromPrecache(path: string, request: Request): Promise<Response> {
    const key = precached.get(path);
    if (key !== undefined) {
      const cache = await scope.caches.open(PRECACHE);
      const stored = await cache.match(key);
      if (stored) return stored;
    }
    // The browser evicted the cache, or the install is not complete yet: behave like no worker at all.
    return scope.fetch(request);
  }

  async function assetFirst(event: WorkerFetchEvent, request: Request): Promise<Response> {
    const cache = await scope.caches.open(ASSET_CACHE);
    const stored = await cache.match(request.url, MATCH);
    if (stored) return stored;
    const response = await scope.fetch(request);
    if (response.status === 200) {
      const copy = response.clone();
      event.waitUntil(
        cache
          .put(request.url, copy)
          .then(() => trim(cache, maxAssetEntries))
          .catch(noop),
      );
    }
    return response;
  }

  async function announce(path: string, rule: ApiCacheRule): Promise<void> {
    const at = now();
    if (at - (lastNotice.get(path) ?? -Infinity) < NOTICE_INTERVAL_MS) return;
    lastNotice.set(path, at);
    const notice: WorkerNotice = { type: 'guild:api-updated', path, queryRoot: rule.queryRoot };
    for (const client of await scope.clients.matchAll({ type: 'window' })) client.postMessage(notice);
  }

  /**
   * Asks the server and keeps the stored copy in step with the answer: a good answer replaces it, a refusal
   * (the lesson is gone, the plan no longer covers it) removes it, a 401 removes everything the member had.
   * `revalidating` is true when the page was already given the stored copy: the page is then told if it was out of date.
   */
  async function fetchAndStore(
    request: Request,
    route: { path: string; rule: ApiCacheRule },
    cache: Cache,
    revalidating: boolean,
  ): Promise<Response> {
    const requestedAt = now();
    const requestedInEpoch = epoch;
    const response = await scope.fetch(request);

    if (response.status === 401) {
      await forgetMemberData();
      return response;
    }
    if (response.status === 200 && (response.headers.get('content-type') ?? '').includes('application/json')) {
      const body = await response.clone().text();
      const previous = revalidating ? await cache.match(request.url, MATCH) : undefined;
      const before = previous ? await previous.text() : null;
      // Skip the write when the member signed out (or changed) while the request was in flight.
      if (epoch === requestedInEpoch) {
        await cache.put(
          request.url,
          new Response(body, {
            status: 200,
            headers: { 'content-type': 'application/json; charset=utf-8', [CACHED_AT_HEADER]: String(requestedAt) },
          }),
        );
        await trim(cache, maxApiEntries);
      }
      if (before !== null && before !== body) await announce(route.path, route.rule);
    } else if (response.status >= 400 && response.status < 500) {
      const removed = await cache.delete(request.url, MATCH);
      if (revalidating && removed) await announce(route.path, route.rule);
    }
    return response;
  }

  async function apiResponse(event: WorkerFetchEvent, request: Request, route: { path: string; rule: ApiCacheRule }): Promise<Response> {
    const cache = await scope.caches.open(API_CACHE);
    const stored = await cache.match(request.url, MATCH);

    // Stale-while-revalidate: show the stored copy at once and refresh it behind the scenes.
    if (stored && Number(stored.headers.get(CACHED_AT_HEADER)) > (await settledAfter())) {
      event.waitUntil(fetchAndStore(request, route, cache, true).catch(noop));
      return stored;
    }

    const network = fetchAndStore(request, route, cache, false);
    // Nothing stored: the page gets exactly what the network gives, failures included.
    if (!stored) return network;

    // Stored, but possibly older than the member's last write: the network decides, and the stored copy is
    // the fallback when the network is down, too slow, or the server is failing.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), networkTimeoutMs);
    });
    try {
      const response = await Promise.race([network, timeout]);
      if (response !== null && response.status < 500) return response;
    } catch {
      // Offline: fall through to the stored copy.
    } finally {
      clearTimeout(timer);
    }
    // A slow answer still updates the stored copy when it arrives.
    event.waitUntil(network.catch(noop));
    const headers = new Headers(stored.headers);
    headers.set(OFFLINE_HEADER, '1');
    return new Response(stored.body, { status: stored.status, statusText: stored.statusText, headers });
  }

  scope.addEventListener('fetch', (event) => {
    const request = event.request;
    const route = routeRequest(
      {
        method: request.method,
        url: request.url,
        mode: request.mode,
        accept: request.headers.get('accept') ?? '',
        hasRange: request.headers.has('range'),
      },
      origin,
      (path) => precached.has(path),
    );
    switch (route.kind) {
      case 'ignore':
        return;
      case 'mutation':
        // Not intercepted: the request goes straight to the network. The worker only remembers that it happened.
        event.waitUntil(noteWrite(route.sessionBoundary).catch(noop));
        return;
      case 'shell':
        event.respondWith(fromPrecache(config.shellUrl, request));
        return;
      case 'precache':
        event.respondWith(fromPrecache(route.path, request));
        return;
      case 'asset':
        event.respondWith(assetFirst(event, request));
        return;
      case 'api':
        event.respondWith(apiResponse(event, request, route));
        return;
    }
  });

  // -------------------------------------------------------------------------
  // Commands from the page
  // -------------------------------------------------------------------------

  async function activateIfOnlyClient(): Promise<void> {
    const windows = await scope.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length <= 1) await scope.skipWaiting();
  }

  async function setUser(userId: string | null): Promise<void> {
    const meta = await loadMeta();
    if (meta.userId === userId) return;
    // Another member's lessons, notes and progress must never be shown to this one.
    if (typeof meta.userId === 'string') await forgetMemberData();
    await saveMeta({ userId });
  }

  scope.addEventListener('message', (event) => {
    const command = event.data;
    if (!isWorkerCommand(command)) return;
    switch (command.type) {
      case 'guild:skip-waiting':
        event.waitUntil(scope.skipWaiting());
        return;
      case 'guild:activate-if-only-client':
        event.waitUntil(activateIfOnlyClient().catch(noop));
        return;
      case 'guild:user':
        event.waitUntil(setUser(command.userId).catch(noop));
        return;
    }
  });
}

/** A redirected response cannot answer a navigation: store a plain copy of its body instead. */
async function withoutRedirect(response: Response): Promise<Response> {
  if (!response.redirected) return response;
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers });
}

/** Keeps a cache bounded: the entries stored first are dropped first. */
async function trim(cache: Cache, max: number): Promise<void> {
  const keys = await cache.keys();
  for (const request of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(request);
}
