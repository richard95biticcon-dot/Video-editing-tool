import { QueryObserver, onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient, queryKeys } from '@/lib/query.ts';
import { makeUser } from '@/test/utils.tsx';

/** A stand-in for a ServiceWorker: records what the page posts to it and lets the test move it through its states. */
class FakeWorker extends EventTarget {
  state: ServiceWorkerState;
  postMessage = vi.fn();
  constructor(state: ServiceWorkerState) {
    super();
    this.state = state;
  }
  become(state: ServiceWorkerState): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  update = vi.fn(async () => undefined);
  unregister = vi.fn(async () => true);
}

class FakeContainer extends EventTarget {
  controller: FakeWorker | null = null;
  registration = new FakeRegistration();
  register = vi.fn(async () => this.registration);
  getRegistrations = vi.fn(async () => [this.registration]);
  takeOver(worker: FakeWorker): void {
    this.controller = worker;
    this.dispatchEvent(new Event('controllerchange'));
  }
}

type Module = typeof import('./service-worker.ts');
let sw: Module;
let container: FakeContainer;
const reload = vi.fn();

const asContainer = (fake: FakeContainer): ServiceWorkerContainer => fake as unknown as ServiceWorkerContainer;

beforeEach(async () => {
  vi.resetModules();
  sessionStorage.clear();
  reload.mockReset();
  sw = await import('./service-worker.ts');
  container = new FakeContainer();
});

afterEach(() => {
  document.querySelectorAll('#platform-update').forEach((node) => node.remove());
});

describe('registration', () => {
  it('registers /sw.js for the whole origin and never from the HTTP cache', async () => {
    await sw.startServiceWorker({ container: asContainer(container), queryClient: createQueryClient(), reload });
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
    expect(sw.getServiceWorkerState()).toEqual({ supported: true, offlineReady: false, update: 'none' });
  });

  it('reports offline readiness once the first worker takes control, without reloading', async () => {
    await sw.startServiceWorker({ container: asContainer(container), queryClient: createQueryClient(), reload });
    container.takeOver(new FakeWorker('activated'));
    expect(sw.getServiceWorkerState().offlineReady).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('keeps the app working when registration is refused', async () => {
    container.register.mockRejectedValueOnce(new Error('blocked'));
    await sw.startServiceWorker({ container: asContainer(container), queryClient: createQueryClient(), reload });
    expect(sw.getServiceWorkerState()).toEqual({ supported: false, offlineReady: false, update: 'none' });
  });
});

describe('updates', () => {
  async function startControlled(): Promise<void> {
    container.controller = new FakeWorker('activated');
    await sw.startServiceWorker({ container: asContainer(container), queryClient: createQueryClient(), reload });
  }

  it('announces a downloaded update, applies it on request and reloads under the new worker', async () => {
    await startControlled();
    const next = new FakeWorker('installing');
    container.registration.installing = next;
    container.registration.dispatchEvent(new Event('updatefound'));
    expect(sw.getServiceWorkerState().update).toBe('none');

    container.registration.installing = null;
    container.registration.waiting = next;
    act(() => next.become('installed'));
    expect(sw.getServiceWorkerState().update).toBe('ready');

    // The prompt is rendered next to the app.
    const user = userEvent.setup();
    expect(await screen.findByText(/A new version of .* is ready/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update now' }));
    expect(next.postMessage).toHaveBeenCalledWith({ type: 'guild:skip-waiting' });
    expect(sw.getServiceWorkerState().update).toBe('applying');
    expect(reload).not.toHaveBeenCalled();

    container.takeOver(next);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('lets the member put the update off', async () => {
    await startControlled();
    const next = new FakeWorker('installed');
    container.registration.waiting = next;
    container.registration.installing = next;
    container.registration.dispatchEvent(new Event('updatefound'));

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Later' }));
    await waitFor(() => expect(screen.queryByText(/A new version/)).not.toBeInTheDocument());
    expect(next.postMessage).not.toHaveBeenCalled();
    // Still offered in settings.
    expect(sw.getServiceWorkerState().update).toBe('ready');
  });

  it('does not treat the very first install as an update', async () => {
    await sw.startServiceWorker({ container: asContainer(container), queryClient: createQueryClient(), reload });
    const first = new FakeWorker('installing');
    container.registration.installing = first;
    container.registration.dispatchEvent(new Event('updatefound'));
    first.become('installed');
    expect(sw.getServiceWorkerState().update).toBe('none');
  });

  it('applies an update left waiting by an earlier visit when this is the only tab, otherwise asks', async () => {
    vi.useFakeTimers();
    const waiting = new FakeWorker('installed');
    container.registration.waiting = waiting;
    await startControlled();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'guild:activate-if-only-client' });
    expect(sw.getServiceWorkerState().update).toBe('none');

    // The worker did not take over (another tab is open): after a moment the member is asked.
    await vi.advanceTimersByTimeAsync(3_100);
    expect(sw.getServiceWorkerState().update).toBe('ready');
  });

  it('reloads when another tab accepted the update', async () => {
    await startControlled();
    container.takeOver(new FakeWorker('activated'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads in a loop', async () => {
    await startControlled();
    container.takeOver(new FakeWorker('activated'));
    container.takeOver(new FakeWorker('activated'));
    container.takeOver(new FakeWorker('activated'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads anyway when there is nothing waiting any more', async () => {
    await startControlled();
    sw.applyUpdate();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('checks for a new version on request, every hour and when the app returns to the foreground', async () => {
    vi.useFakeTimers();
    await startControlled();
    expect(await sw.checkForUpdate()).toBe('current');
    expect(container.registration.update).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(container.registration.update).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(20 * 60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(container.registration.update).toHaveBeenCalledTimes(3);
    // Not again a moment later.
    document.dispatchEvent(new Event('visibilitychange'));
    expect(container.registration.update).toHaveBeenCalledTimes(3);
  });

  it('reports what a manual check found', async () => {
    await startControlled();
    container.registration.update.mockImplementationOnce(async () => {
      container.registration.waiting = new FakeWorker('installed');
    });
    expect(await sw.checkForUpdate()).toBe('ready');
    expect(sw.getServiceWorkerState().update).toBe('ready');

    container.registration.update.mockRejectedValueOnce(new Error('offline'));
    expect(await sw.checkForUpdate()).toBe('unavailable');
  });

  it('cannot check before a worker is registered', async () => {
    expect(await sw.checkForUpdate()).toBe('unavailable');
  });
});

describe('talking to the worker', () => {
  it('tells the worker who is signed in, and again when that changes', async () => {
    const client = createQueryClient();
    const worker = new FakeWorker('activated');
    container.controller = worker;
    client.setQueryData(queryKeys.me, makeUser({ id: 'ada' }));
    await sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'guild:user', userId: 'ada' });

    client.setQueryData(queryKeys.me, makeUser({ id: 'ada', xp: 50 }));
    expect(worker.postMessage).toHaveBeenCalledTimes(1);

    client.setQueryData(queryKeys.me, null);
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'guild:user', userId: null });
  });

  it('says nothing while the session is unknown, and catches up when the first worker takes control', async () => {
    const client = createQueryClient();
    await sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });
    client.setQueryData(queryKeys.me, makeUser({ id: 'grace' }));
    const worker = new FakeWorker('activated');
    expect(worker.postMessage).not.toHaveBeenCalled();
    container.takeOver(worker);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'guild:user', userId: 'grace' });
  });

  it('tells the active worker about a sign-out and the next sign-in on a page it does not control (after a hard reload)', async () => {
    const client = createQueryClient();
    // A hard reload: the registration and its active worker exist, but nothing controls the page, ever.
    const worker = new FakeWorker('activated');
    container.registration.active = worker;
    client.setQueryData(queryKeys.me, makeUser({ id: 'ada' }));
    await sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });
    expect(container.controller).toBeNull();
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'guild:user', userId: 'ada' });

    // Ada signs out here; the request went past the worker, so this message is the only way it learns of it.
    client.setQueryData(queryKeys.me, null);
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'guild:user', userId: null });

    client.setQueryData(queryKeys.me, makeUser({ id: 'grace' }));
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'guild:user', userId: 'grace' });
    expect(worker.postMessage).toHaveBeenCalledTimes(3);
  });

  it('catches up with an uncontrolled page whose session became known while registration was in flight', async () => {
    const client = createQueryClient();
    const worker = new FakeWorker('activated');
    container.registration.active = worker;
    let finish: (registration: FakeRegistration) => void = () => undefined;
    container.register.mockImplementationOnce(() => new Promise<FakeRegistration>((resolve) => (finish = resolve)));
    const started = sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });
    client.setQueryData(queryKeys.me, null);
    expect(worker.postMessage).not.toHaveBeenCalled();

    finish(container.registration);
    await started;
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'guild:user', userId: null });
  });

  it('prefers the controlling worker and does not repeat itself once registered', async () => {
    const client = createQueryClient();
    const controller = new FakeWorker('activated');
    container.controller = controller;
    container.registration.active = controller;
    client.setQueryData(queryKeys.me, makeUser({ id: 'ada' }));
    await sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });
    expect(controller.postMessage).toHaveBeenCalledTimes(1);
  });

  it('lets lesson and library queries run while the browser reports offline, so they reach the worker', async () => {
    const client = createQueryClient();
    await sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });
    client.mount();
    try {
      window.dispatchEvent(new Event('offline'));
      expect(onlineManager.isOnline()).toBe(false);

      const lesson = vi.fn(async () => ({ title: 'kept for offline reading' }));
      const feed = vi.fn(async () => []);
      const kept = new QueryObserver(client, { queryKey: ['learning', 'lesson', 'offers/the-grand-slam-offer'], queryFn: lesson });
      const live = new QueryObserver(client, { queryKey: ['community', 'feed'], queryFn: feed });
      kept.subscribe(() => undefined);
      live.subscribe(() => undefined);

      await waitFor(() => expect(kept.getCurrentResult().data).toEqual({ title: 'kept for offline reading' }));
      // What the worker never stores still waits for the connection.
      expect(live.getCurrentResult()).toMatchObject({ status: 'pending', fetchStatus: 'paused' });
      expect(feed).not.toHaveBeenCalled();
    } finally {
      client.clear();
      client.unmount();
      onlineManager.setOnline(true);
    }
  });

  it('refetches the queries whose stored answer turned out to be out of date', async () => {
    const client = createQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await sw.startServiceWorker({ container: asContainer(container), queryClient: client, reload });

    container.dispatchEvent(new MessageEvent('message', { data: { type: 'guild:api-updated', path: '/api/learning/library', queryRoot: 'learning' } }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['learning'] });

    container.dispatchEvent(new MessageEvent('message', { data: { type: 'something-else' } }));
    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});

describe('where the worker must not run', () => {
  it('unregisters workers left over on this origin', async () => {
    await sw.retireServiceWorkers(asContainer(container));
    expect(container.registration.unregister).toHaveBeenCalledTimes(1);
  });
});
