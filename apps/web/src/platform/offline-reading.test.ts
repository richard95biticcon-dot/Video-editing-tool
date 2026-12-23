import { QueryObserver, onlineManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, isApiError } from '@/lib/api.ts';
import { createQueryClient } from '@/lib/query.ts';
import { allowOfflineReads } from './service-worker.ts';
import { MemoryCacheStorage } from './sw/memory-cache.ts';
import { API_CACHE, API_CACHE_RULES } from './sw/rules.ts';
import { type WorkerFetchEvent, type WorkerScope, installWorker } from './sw/worker.ts';

/**
 * Offline reading from the page's point of view, with every real part in place: the app's query client and its
 * defaults, TanStack Query's online manager listening to the window, `api` (the only way the app calls the
 * server), and the service worker's own code answering the page's requests from an in-memory Cache Storage.
 * Only the network is scripted.
 */

const ORIGIN = window.location.origin;
const OPENED = '/learning/lessons/offers/the-grand-slam-offer';
const NEVER_OPENED = '/learning/lessons/offers/naming-the-offer';

interface Lesson {
  lesson: { id: string; title: string };
}
const lessonOf = (path: string): Lesson => ({ lesson: { id: path.slice('/learning/lessons/'.length), title: `Lesson at ${path}` } });

let connected: boolean;
let serverRequests: string[];
let clients: ReturnType<typeof createQueryClient>[];

/** The community's server: answers lesson reads while the device is connected. */
async function server(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (!connected) throw new TypeError('Failed to fetch');
  serverRequests.push(url.pathname);
  return new Response(JSON.stringify({ ok: true, data: lessonOf(url.pathname.slice('/api'.length)) }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

/** Installs the worker and makes it control the page: every `fetch` of the page passes through its fetch handler. */
function controlPageWithWorker(): MemoryCacheStorage {
  const caches = new MemoryCacheStorage();
  let onFetch: ((event: WorkerFetchEvent) => void) | undefined;
  const scope: WorkerScope = {
    location: { origin: ORIGIN },
    caches: caches as unknown as CacheStorage,
    clients: { claim: async () => undefined, matchAll: async () => [] },
    fetch: (input) => server(typeof input === 'string' ? new Request(input) : input),
    skipWaiting: async () => undefined,
    addEventListener: (type: string, listener: never) => {
      if (type === 'fetch') onFetch = listener;
    },
  };
  installWorker(scope, { version: 'test', precache: [], shellUrl: '/index.html' });

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const request = new Request(new URL(String(input), ORIGIN), { method: init.method, headers: init.headers });
    let answer: Promise<Response> | undefined;
    onFetch?.({
      request,
      waitUntil: (promise) => void promise.catch(() => undefined),
      respondWith: (response) => {
        answer = Promise.resolve(response);
      },
    });
    // Not intercepted: the browser talks to the network itself.
    return answer ?? server(request);
  });
  return caches;
}

/** A page: its own query client, mounted like QueryClientProvider mounts it. `offlineReads` is what the platform switches on. */
function openPage(offlineReads: boolean): ReturnType<typeof createQueryClient> {
  const client = createQueryClient();
  if (offlineReads) allowOfflineReads(client);
  client.mount();
  clients.push(client);
  return client;
}

/** What the lesson page does: one observed query through `api`. */
function readLesson(client: ReturnType<typeof createQueryClient>, path: string): QueryObserver<Lesson> {
  const observer = new QueryObserver<Lesson>(client, {
    queryKey: ['learning', 'lesson', path],
    queryFn: ({ signal }) => api.get<Lesson>(path, { signal }),
  });
  observer.subscribe(() => undefined);
  return observer;
}

function goOffline(): void {
  connected = false;
  window.dispatchEvent(new Event('offline'));
}

function goOnline(): void {
  connected = true;
  window.dispatchEvent(new Event('online'));
}

beforeEach(() => {
  connected = true;
  serverRequests = [];
  clients = [];
});

afterEach(() => {
  for (const client of clients) {
    client.clear();
    client.unmount();
  }
  onlineManager.setOnline(true);
});

describe('reading a lesson without a connection', () => {
  it('marks every kind of query the worker can answer as readable offline, and no other', () => {
    const client = createQueryClient();
    allowOfflineReads(client);
    for (const rule of API_CACHE_RULES) {
      expect(client.getQueryDefaults([rule.queryRoot, 'anything']).networkMode, rule.queryRoot).toBe('offlineFirst');
    }
    for (const root of ['auth', 'community', 'messaging', 'ai', 'billing', 'admin']) {
      expect(client.getQueryDefaults([root, 'anything']).networkMode, root).toBeUndefined();
    }
  });

  it('shows a lesson opened earlier after the browser has gone offline, in a page that never loaded it', async () => {
    const caches = controlPageWithWorker();

    // Yesterday, connected: the member opens the lesson and the worker keeps the answer.
    const yesterday = openPage(true);
    const first = readLesson(yesterday, OPENED);
    await vi.waitFor(() => expect(first.getCurrentResult().status).toBe('success'));
    expect(caches.urls(API_CACHE)).toEqual([`/api${OPENED}`]);

    // Today the connection drops while the app is open; the browser tells the page.
    const today = openPage(true);
    goOffline();
    expect(onlineManager.isOnline()).toBe(false);
    serverRequests = [];

    const lesson = readLesson(today, OPENED);
    await vi.waitFor(() => expect(lesson.getCurrentResult().status).toBe('success'));
    expect(lesson.getCurrentResult().data).toEqual(lessonOf(OPENED));
    expect(serverRequests).toEqual([]);
  });

  it('would leave that lesson behind a loading state for good with the default network mode', async () => {
    controlPageWithWorker();
    const yesterday = openPage(true);
    const first = readLesson(yesterday, OPENED);
    await vi.waitFor(() => expect(first.getCurrentResult().status).toBe('success'));

    const today = openPage(false);
    goOffline();
    const pageFetch = vi.spyOn(globalThis, 'fetch');
    const lesson = readLesson(today, OPENED);
    await new Promise((done) => setTimeout(done, 50));
    // The query function is never called: the request never reaches the worker that holds the lesson.
    expect(lesson.getCurrentResult()).toMatchObject({ status: 'pending', fetchStatus: 'paused' });
    expect(pageFetch).not.toHaveBeenCalled();
  });

  it('waits for the connection with a lesson that was never opened, then loads it', { timeout: 15_000 }, async () => {
    controlPageWithWorker();
    const page = openPage(true);
    goOffline();

    const lesson = readLesson(page, NEVER_OPENED);
    // Asked once (the worker has nothing and the network is down); after the retry delay it waits instead of failing.
    await vi.waitFor(() => expect(lesson.getCurrentResult()).toMatchObject({ status: 'pending', fetchStatus: 'paused', failureCount: 1 }), {
      timeout: 6000,
    });
    expect(isApiError(lesson.getCurrentResult().failureReason, 'network')).toBe(true);

    goOnline();
    await vi.waitFor(() => expect(lesson.getCurrentResult().status).toBe('success'), { timeout: 5000 });
    expect(lesson.getCurrentResult().data).toEqual(lessonOf(NEVER_OPENED));
  });
});
