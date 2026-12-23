import { onlineManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import type { Me } from '@guild/shared';
import { ApiError } from '@/lib/api.ts';
import { createQueryClient, queryKeys } from '@/lib/query.ts';
import { storage } from '@/lib/storage.ts';
import { makeUser } from '@/test/utils.tsx';
import { startOfflineSession } from './offline-session.ts';

const KEY = 'platform.offlineSession';
const stored = () => storage.get<{ user: Me; savedAt: number } | null>(KEY, null);

function fetchMe(client: ReturnType<typeof createQueryClient>, queryFn: () => Promise<Me | null>): Promise<unknown> {
  return client.fetchQuery({ queryKey: queryKeys.me, queryFn, retry: false }).catch((error: unknown) => error);
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('opening the app without a connection', () => {
  it('remembers the member the server last confirmed', async () => {
    const client = createQueryClient();
    startOfflineSession(client);
    expect(stored()).toBeNull();

    const ada = makeUser({ id: 'ada', name: 'Ada Lovelace' });
    await fetchMe(client, async () => ada);
    expect(stored()?.user).toEqual(ada);
  });

  it('forgets the member on sign-out or when the server ends the session', async () => {
    const client = createQueryClient();
    startOfflineSession(client);
    await fetchMe(client, async () => makeUser({ id: 'ada' }));
    expect(stored()).not.toBeNull();

    client.setQueryData(queryKeys.me, null);
    expect(stored()).toBeNull();
  });

  it('shows the remembered member when the server cannot be reached', async () => {
    const ada = makeUser({ id: 'ada', name: 'Ada Lovelace' });
    storage.set(KEY, { user: ada, savedAt: Date.now() - 60_000 });
    const client = createQueryClient();
    startOfflineSession(client);

    await fetchMe(client, async () => {
      throw new ApiError('network', 'You are offline.');
    });
    expect(client.getQueryData(queryKeys.me)).toEqual(ada);
    // Stale on purpose: the real request runs as soon as it can.
    expect(client.getQueryState(queryKeys.me)?.dataUpdatedAt).toBeLessThan(Date.now() - 30_000);
  });

  it('shows the remembered member at once when the browser knows it is offline, then the real one when it reconnects', async () => {
    const ada = makeUser({ id: 'ada', tier: 'free' });
    storage.set(KEY, { user: ada, savedAt: Date.now() - 60_000 });
    const client = createQueryClient();
    client.mount(); // what QueryClientProvider does: resume paused requests when the connection returns
    startOfflineSession(client);

    onlineManager.setOnline(false);
    const upgraded = makeUser({ id: 'ada', tier: 'pro' });
    const pending = client.fetchQuery({ queryKey: queryKeys.me, queryFn: async () => upgraded });
    // The request is paused, yet the member is already there.
    expect(client.getQueryData(queryKeys.me)).toEqual(ada);

    onlineManager.setOnline(true);
    await pending;
    expect(client.getQueryData(queryKeys.me)).toEqual(upgraded);
    expect(stored()?.user).toEqual(upgraded);
    client.unmount();
  });

  it('signs the member out for real when the server says so after reconnecting', async () => {
    storage.set(KEY, { user: makeUser({ id: 'ada' }), savedAt: Date.now() });
    const client = createQueryClient();
    client.mount();
    startOfflineSession(client);

    onlineManager.setOnline(false);
    const pending = client.fetchQuery<Me | null>({ queryKey: queryKeys.me, queryFn: async () => null });
    expect(client.getQueryData(queryKeys.me)).not.toBeNull();
    onlineManager.setOnline(true);
    await pending;
    expect(client.getQueryData(queryKeys.me)).toBeNull();
    expect(stored()).toBeNull();
    client.unmount();
  });

  it('does not fill in for a server that answered with an error', async () => {
    storage.set(KEY, { user: makeUser({ id: 'ada' }), savedAt: Date.now() });
    const client = createQueryClient();
    startOfflineSession(client);
    await fetchMe(client, async () => {
      throw new ApiError('internal', 'Something went wrong', { status: 500 });
    });
    expect(client.getQueryData(queryKeys.me)).toBeUndefined();
  });

  it('ignores a snapshot older than a session can live, and malformed ones', async () => {
    const client = createQueryClient();
    startOfflineSession(client);
    const offline = async () => {
      throw new ApiError('network', 'You are offline.');
    };

    storage.set(KEY, { user: makeUser({ id: 'ada' }), savedAt: Date.now() - 31 * 24 * 60 * 60_000 });
    await fetchMe(client, offline);
    expect(client.getQueryData(queryKeys.me)).toBeUndefined();

    storage.set(KEY, { user: 'ada', savedAt: 'yesterday' });
    await fetchMe(client, offline);
    expect(client.getQueryData(queryKeys.me)).toBeUndefined();
  });

  it('stops when asked', async () => {
    const client = createQueryClient();
    const stop = startOfflineSession(client);
    stop();
    await fetchMe(client, async () => makeUser({ id: 'ada' }));
    expect(stored()).toBeNull();
  });
});
