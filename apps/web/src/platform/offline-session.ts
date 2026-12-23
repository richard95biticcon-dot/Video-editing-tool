import type { QueryClient } from '@tanstack/react-query';
import type { Me } from '@guild/shared';
import { isApiError } from '@/lib/api.ts';
import { queryClient as appQueryClient, queryKeys } from '@/lib/query.ts';
import { storage } from '@/lib/storage.ts';

/**
 * Lets a signed-in member open the app without a connection.
 *
 * The session itself is never cached: `GET /api/auth/me` always goes to the server. But when the server cannot
 * be reached at all (the device is offline, so the request is paused or fails), the app would otherwise wait
 * on "Opening your account" forever, and the lessons kept for offline reading would be out of reach. So the
 * member's profile, as the server last sent it, is remembered on this device and shown until the server answers
 * again. It holds no credentials and unlocks nothing: every request still needs the real session, and a sign-out,
 * an expired session (401) or another member signing in replaces or removes it.
 */

const STORAGE_KEY = 'platform.offlineSession';
/** Sessions last 30 days on the server; a snapshot older than that is certainly not valid any more. */
const MAX_AGE_MS = 30 * 24 * 60 * 60_000;

interface Snapshot {
  user: Me;
  savedAt: number;
}

function readSnapshot(): Snapshot | null {
  const stored = storage.get<Partial<Snapshot> | null>(STORAGE_KEY, null);
  if (!stored || typeof stored.savedAt !== 'number' || typeof stored.user !== 'object' || stored.user === null) return null;
  if (typeof stored.user.id !== 'string' || Date.now() - stored.savedAt > MAX_AGE_MS) return null;
  return { user: stored.user, savedAt: stored.savedAt };
}

/** Starts keeping the snapshot in step with the session, and fills in for the server while it is unreachable. Returns a stop function. */
export function startOfflineSession(client: QueryClient = appQueryClient): () => void {
  /** The object this module put into the query cache itself, so it is not mistaken for an answer from the server. */
  let restored: Me | null = null;

  const restore = (): void => {
    const snapshot = readSnapshot();
    if (!snapshot) return;
    restored = snapshot.user;
    // The old timestamp keeps the data stale: the real request runs as soon as the connection is back.
    client.setQueryData<Me | null>(queryKeys.me, snapshot.user, { updatedAt: snapshot.savedAt });
  };

  const sync = (): void => {
    const query = client.getQueryState<Me | null>(queryKeys.me);
    if (!query) return;

    if (query.data === undefined) {
      const unreachable =
        (query.status === 'pending' && query.fetchStatus === 'paused') || (query.status === 'error' && isApiError(query.error, 'network'));
      if (unreachable) restore();
      return;
    }
    if (query.data === null) {
      // Signed out, or the server ended the session.
      restored = null;
      storage.remove(STORAGE_KEY);
      return;
    }
    if (query.data !== restored && query.status === 'success') {
      restored = null;
      storage.set<Snapshot>(STORAGE_KEY, { user: query.data, savedAt: query.dataUpdatedAt || Date.now() });
    }
  };

  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.query.queryKey[0] === queryKeys.me[0] && event.query.queryKey[1] === queryKeys.me[1]) sync();
  });
  sync();
  return unsubscribe;
}
