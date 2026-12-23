/**
 * What the service worker does with a request. Pure functions and constants, shared by the worker
 * (src/platform/sw/worker.ts) and the page (src/platform/service-worker.ts), and unit-tested on their own.
 *
 * The policy, in one place:
 *
 *   page navigations          the precached app shell (index.html), so the app opens offline
 *   precached build files     cache first (index.html, every script and stylesheet, the icons the shell needs)
 *   other /assets/* files     cache first, filled as they are used (fonts, images: content-hashed, immutable)
 *   lesson + library GETs     stale-while-revalidate, kept for offline reading (API_CACHE_RULES below)
 *   everything else           untouched: the browser talks to the network as if there were no worker.
 *                             That covers sign-in and every other /api/auth call, every mutation, the realtime
 *                             stream, AI answers, billing, messages, admin, and anything on another origin.
 */

export const PRECACHE = 'guild-precache-v1';
export const ASSET_CACHE = 'guild-assets-v1';
export const API_CACHE = 'guild-api-v1';
export const META_CACHE = 'guild-meta-v1';
/** Every cache this version of the worker owns; any other cache named "guild-*" is left over and removed. */
export const CACHE_NAMES: readonly string[] = [PRECACHE, ASSET_CACHE, API_CACHE, META_CACHE];
export const CACHE_PREFIX = 'guild-';

/** Header the worker adds to a stored API response: when it was fetched (milliseconds since the epoch). */
export const CACHED_AT_HEADER = 'x-guild-cached-at';
/** Header on a response the worker answered from its cache because the network could not be reached. */
export const OFFLINE_HEADER = 'x-guild-offline';

export interface ApiCacheRule {
  /** Matches the path itself and everything below it. */
  prefix: string;
  /** First element of the TanStack Query keys that hold this data; the page invalidates them when the data changed. */
  queryRoot: string;
}

/**
 * The only API responses the worker ever stores: what a member needs to keep reading offline.
 * `GET /api/learning/...` is the learning module (library, tracks, lessons, bookmarks, notes, progress),
 * `/api/catalog` and `/api/config` are the public descriptions of the library and the server.
 */
export const API_CACHE_RULES: readonly ApiCacheRule[] = [
  { prefix: '/api/catalog', queryRoot: 'catalog' },
  { prefix: '/api/config', queryRoot: 'config' },
  { prefix: '/api/learning', queryRoot: 'learning' },
  { prefix: '/api/search/lessons', queryRoot: 'learning' },
];

/**
 * Never stored, whatever the rules above say: a second lock on the door. Credentials and sessions, the
 * realtime stream, AI answers, money, private messages and staff tools must always come from the server.
 */
export const API_NEVER_CACHE: readonly string[] = [
  '/api/auth',
  '/api/me',
  '/api/stream',
  '/api/ai',
  '/api/billing',
  '/api/messaging',
  '/api/admin',
];

/** Calls that sign a member in or out: stored member data must not survive them. */
const SESSION_BOUNDARIES: readonly string[] = ['/api/auth/login', '/api/auth/logout', '/api/auth/register'];

const under = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

export function apiCacheRule(path: string): ApiCacheRule | null {
  if (API_NEVER_CACHE.some((prefix) => under(path, prefix))) return null;
  return API_CACHE_RULES.find((rule) => under(path, rule.prefix)) ?? null;
}

export const isApiPath = (path: string): boolean => under(path, '/api');

/**
 * True for URLs the server answers with index.html (see apps/server/src/core/static.ts): any page URL,
 * i.e. not the API and not a file name.
 */
export function isAppRoute(path: string): boolean {
  if (isApiPath(path)) return false;
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  const dot = lastSegment.lastIndexOf('.');
  return dot === -1 || lastSegment.endsWith('.html');
}

/** The parts of a Request the routing decision depends on. */
export interface RequestInfo {
  method: string;
  url: string;
  /** Request.mode; "navigate" for a page load. */
  mode: string;
  accept: string;
  /** True when the request carries a Range header (media seeking): never answered from a cache. */
  hasRange: boolean;
}

export type Route =
  | { kind: 'ignore' }
  /** A page load: answer with the app shell. */
  | { kind: 'shell' }
  /** A file of this build that was stored at install time. */
  | { kind: 'precache'; path: string }
  /** Another content-hashed build file: cache first, stored on first use. */
  | { kind: 'asset' }
  /** A lesson or library read: stale-while-revalidate. */
  | { kind: 'api'; path: string; rule: ApiCacheRule }
  /** A write to the API. It is never intercepted; the worker only notes that cached reads may now be out of date. */
  | { kind: 'mutation'; sessionBoundary: boolean };

const IGNORE: Route = { kind: 'ignore' };

export function routeRequest(request: RequestInfo, origin: string, isPrecached: (path: string) => boolean): Route {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return IGNORE;
  }
  if (url.origin !== origin) return IGNORE;
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method !== 'GET') {
    if (method === 'HEAD' || method === 'OPTIONS' || !isApiPath(path)) return IGNORE;
    return { kind: 'mutation', sessionBoundary: SESSION_BOUNDARIES.includes(path) };
  }
  if (request.hasRange) return IGNORE;

  if (isApiPath(path)) {
    // A stream is a conversation, not a document: never touch it.
    if (request.accept.includes('text/event-stream')) return IGNORE;
    const rule = apiCacheRule(path);
    return rule ? { kind: 'api', path, rule } : IGNORE;
  }

  if (request.mode === 'navigate') return isAppRoute(path) ? { kind: 'shell' } : IGNORE;
  if (isPrecached(path)) return { kind: 'precache', path };
  if (path.startsWith('/assets/')) return { kind: 'asset' };
  return IGNORE;
}

// ---------------------------------------------------------------------------
// Messages between the page and the worker
// ---------------------------------------------------------------------------

/** Page -> worker. */
export type WorkerCommand =
  /** The member chose "Update now": take over from the previous worker. */
  | { type: 'guild:skip-waiting' }
  /** Sent at start-up when an update is already waiting: take over only if no other tab would be interrupted. */
  | { type: 'guild:activate-if-only-client' }
  /** Who is signed in (null: nobody). A change of member empties the stored API responses. */
  | { type: 'guild:user'; userId: string | null };

/** Worker -> page. */
export type WorkerNotice =
  /** A stored response was served and the server has since sent something different: refetch. */
  { type: 'guild:api-updated'; path: string; queryRoot: string };

export function isWorkerCommand(value: unknown): value is WorkerCommand {
  if (typeof value !== 'object' || value === null) return false;
  const type = (value as { type?: unknown }).type;
  if (type === 'guild:skip-waiting' || type === 'guild:activate-if-only-client') return true;
  if (type !== 'guild:user') return false;
  const userId = (value as { userId?: unknown }).userId;
  return userId === null || typeof userId === 'string';
}

export function isWorkerNotice(value: unknown): value is WorkerNotice {
  if (typeof value !== 'object' || value === null) return false;
  const notice = value as { type?: unknown; path?: unknown; queryRoot?: unknown };
  return notice.type === 'guild:api-updated' && typeof notice.path === 'string' && typeof notice.queryRoot === 'string';
}

// ---------------------------------------------------------------------------
// The precache manifest
// ---------------------------------------------------------------------------

export interface PrecacheEntry {
  /** Absolute path, e.g. "/assets/index-Cbm9tbXD.js". */
  url: string;
  /** Content hash for files whose name does not change between builds (index.html); null for content-hashed names. */
  revision: string | null;
}

/** The cache key of a precached file: the revision is part of it, so two builds never overwrite each other's files. */
export function precacheKey(entry: PrecacheEntry, origin: string): string {
  return entry.revision === null ? `${origin}${entry.url}` : `${origin}${entry.url}?__rev=${entry.revision}`;
}
