import { describe, expect, it } from 'vitest';
import {
  type RequestInfo,
  apiCacheRule,
  isAppRoute,
  isWorkerCommand,
  isWorkerNotice,
  precacheKey,
  routeRequest,
} from './rules.ts';

const ORIGIN = 'https://guild.test';
const precached = new Set(['/index.html', '/assets/index-abc.js', '/theme-init.js']);

function route(path: string, overrides: Partial<RequestInfo> = {}) {
  const url = path.startsWith('http') ? path : ORIGIN + path;
  return routeRequest({ method: 'GET', url, mode: 'cors', accept: 'application/json', hasRange: false, ...overrides }, ORIGIN, (p) => precached.has(p));
}

describe('which API responses may be stored', () => {
  it('keeps lesson and library reads', () => {
    for (const path of [
      '/api/catalog',
      '/api/config',
      '/api/learning/library',
      '/api/learning/tracks/offers',
      '/api/learning/lessons/offers/the-grand-slam-offer',
      '/api/learning/bookmarks',
      '/api/search/lessons',
    ]) {
      expect(apiCacheRule(path), path).not.toBeNull();
    }
  });

  it('never keeps sessions, the member record, streams, AI, billing, messages or admin data', () => {
    for (const path of [
      '/api/auth/me',
      '/api/auth/login',
      '/api/me',
      '/api/me/password',
      '/api/stream',
      '/api/ai/conversations',
      '/api/ai/chat',
      '/api/billing/subscription',
      '/api/messaging/conversations',
      '/api/admin/overview',
      '/api/community/posts',
      '/api/users/ada',
      '/api/health',
      // A prefix must match a whole path segment.
      '/api/learningx',
      '/api/catalogue',
    ]) {
      expect(apiCacheRule(path), path).toBeNull();
    }
  });

  it('names the query keys to refresh', () => {
    expect(apiCacheRule('/api/learning/lessons/a/b')?.queryRoot).toBe('learning');
    expect(apiCacheRule('/api/catalog')?.queryRoot).toBe('catalog');
  });
});

describe('routing', () => {
  it('answers page navigations with the app shell, like the server does', () => {
    expect(route('/', { mode: 'navigate', accept: 'text/html' })).toEqual({ kind: 'shell' });
    expect(route('/learn/offers/the-grand-slam-offer?tab=quiz', { mode: 'navigate', accept: 'text/html' })).toEqual({ kind: 'shell' });
    expect(route('/u/ada.lovelace.html', { mode: 'navigate' })).toEqual({ kind: 'shell' });
  });

  it('leaves navigations to files and to the API alone', () => {
    expect(route('/api/health', { mode: 'navigate', accept: 'text/html' }).kind).toBe('ignore');
    expect(route('/export.csv', { mode: 'navigate' }).kind).toBe('ignore');
    expect(isAppRoute('/sw.js')).toBe(false);
    expect(isAppRoute('/learn')).toBe(true);
  });

  it('serves the files of this build from the precache and other hashed assets cache-first', () => {
    expect(route('/assets/index-abc.js')).toEqual({ kind: 'precache', path: '/assets/index-abc.js' });
    expect(route('/theme-init.js')).toEqual({ kind: 'precache', path: '/theme-init.js' });
    expect(route('/assets/fraunces-latin.woff2')).toEqual({ kind: 'asset' });
    expect(route('/icon-512.png').kind).toBe('ignore');
  });

  it('uses stale-while-revalidate only for the allowed reads', () => {
    expect(route('/api/learning/library?category=offers')).toMatchObject({ kind: 'api', path: '/api/learning/library' });
    expect(route('/api/auth/me').kind).toBe('ignore');
    expect(route('/api/stream', { accept: 'text/event-stream' }).kind).toBe('ignore');
    expect(route('/api/community/posts').kind).toBe('ignore');
  });

  it('never answers an event stream or a range request from a cache', () => {
    expect(route('/api/learning/library', { accept: 'text/event-stream' }).kind).toBe('ignore');
    expect(route('/assets/intro.mp4', { hasRange: true }).kind).toBe('ignore');
  });

  it('only observes writes, and recognises the ones that change who is signed in', () => {
    expect(route('/api/learning/lessons/a/b/complete', { method: 'POST' })).toEqual({ kind: 'mutation', sessionBoundary: false });
    expect(route('/api/auth/login', { method: 'POST' })).toEqual({ kind: 'mutation', sessionBoundary: true });
    expect(route('/api/auth/logout', { method: 'post' })).toEqual({ kind: 'mutation', sessionBoundary: true });
    expect(route('/api/auth/register', { method: 'POST' })).toEqual({ kind: 'mutation', sessionBoundary: true });
    expect(route('/upload', { method: 'POST' }).kind).toBe('ignore');
    expect(route('/api/learning/library', { method: 'HEAD' }).kind).toBe('ignore');
  });

  it('ignores other origins and unparseable URLs', () => {
    expect(route('https://cdn.example.com/assets/x.js').kind).toBe('ignore');
    expect(route('https://api.example.com/api/learning/library').kind).toBe('ignore');
    expect(routeRequest({ method: 'GET', url: 'not a url', mode: 'cors', accept: '', hasRange: false }, ORIGIN, () => false).kind).toBe('ignore');
  });
});

describe('messages', () => {
  it('accepts only well-formed commands', () => {
    expect(isWorkerCommand({ type: 'guild:skip-waiting' })).toBe(true);
    expect(isWorkerCommand({ type: 'guild:activate-if-only-client' })).toBe(true);
    expect(isWorkerCommand({ type: 'guild:user', userId: null })).toBe(true);
    expect(isWorkerCommand({ type: 'guild:user', userId: 'u1' })).toBe(true);
    expect(isWorkerCommand({ type: 'guild:user' })).toBe(false);
    expect(isWorkerCommand({ type: 'guild:user', userId: 7 })).toBe(false);
    expect(isWorkerCommand({ type: 'SKIP_WAITING' })).toBe(false);
    expect(isWorkerCommand('guild:skip-waiting')).toBe(false);
    expect(isWorkerCommand(null)).toBe(false);
  });

  it('accepts only well-formed notices', () => {
    expect(isWorkerNotice({ type: 'guild:api-updated', path: '/api/catalog', queryRoot: 'catalog' })).toBe(true);
    expect(isWorkerNotice({ type: 'guild:api-updated', path: '/api/catalog' })).toBe(false);
    expect(isWorkerNotice({ type: 'other' })).toBe(false);
  });
});

describe('precache keys', () => {
  it('uses the name for hashed files and adds the revision for the others', () => {
    expect(precacheKey({ url: '/assets/index-abc.js', revision: null }, ORIGIN)).toBe('https://guild.test/assets/index-abc.js');
    expect(precacheKey({ url: '/index.html', revision: 'r1' }, ORIGIN)).toBe('https://guild.test/index.html?__rev=r1');
  });
});
