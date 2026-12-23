import { useSyncExternalStore } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { queryClient as appQueryClient, queryKeys } from '@/lib/query.ts';
import { API_CACHE_RULES, CACHE_PREFIX, type WorkerCommand, isWorkerNotice } from './sw/rules.ts';

/**
 * The page's side of the service worker (/sw.js, built from src/platform/sw).
 *
 * - Registers the worker and keeps track of two facts the UI shows: "this device can open the app offline"
 *   and "a new version has been downloaded".
 * - Updates safely. A new worker waits; the member is asked to update (UpdatePrompt), and the page reloads
 *   once the new worker is in charge, so a page never runs with files from two different builds. A waiting
 *   update that nobody accepted is applied at the next start, and the server is asked for a new version every
 *   hour and whenever the app comes back to the foreground, so no installation stays on an old build.
 * - Tells the worker who is signed in, so lessons kept for offline reading never outlive the member's session.
 *   The worker is told even when it does not control this page (after a hard reload the page talks to the
 *   network directly, so the worker would otherwise miss a sign-out made there).
 * - Lets the reads the worker can answer run while the browser reports "offline" (allowOfflineReads).
 * - Refetches a query when the worker reports that the copy it answered with has changed on the server.
 */

export interface ServiceWorkerState {
  /** False in browsers without service workers, in development and inside the native shells. */
  supported: boolean;
  /** A worker controls this page: the app shell and opened lessons are available offline. */
  offlineReady: boolean;
  /** `ready`: a new version is downloaded and waiting. `applying`: switching to it; the page is about to reload. */
  update: 'none' | 'ready' | 'applying';
}

const SCRIPT_URL = '/sw.js';
const UPDATE_INTERVAL_MS = 60 * 60_000;
const FOREGROUND_CHECK_AFTER_MS = 15 * 60_000;
/** Give "take over if no other tab is open" a moment before asking the member instead. */
const STARTUP_GRACE_MS = 3_000;
const APPLY_FALLBACK_MS = 8_000;
/** Guards against a reload loop if a worker keeps replacing itself. */
const RELOAD_GUARD_KEY = 'guild.sw.reloadedAt';
const RELOAD_GUARD_MS = 10_000;

let state: ServiceWorkerState = { supported: false, offlineReady: false, update: 'none' };
const listeners = new Set<() => void>();
let registration: ServiceWorkerRegistration | null = null;
let promptMounted = false;
let reloadPage = (): void => window.location.reload();

function setState(patch: Partial<ServiceWorkerState>): void {
  const next = { ...state, ...patch };
  if (next.supported === state.supported && next.offlineReady === state.offlineReady && next.update === state.update) return;
  state = next;
  listeners.forEach((listener) => listener());
  if (state.update === 'ready' && !promptMounted) {
    promptMounted = true;
    // The prompt (and the UI kit it uses) is only loaded when there is something to say.
    void import('./UpdatePrompt.tsx').then((module) => module.mountUpdatePrompt()).catch(() => undefined);
  }
}

export function getServiceWorkerState(): ServiceWorkerState {
  return state;
}

export function subscribeServiceWorker(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useServiceWorker(): ServiceWorkerState {
  return useSyncExternalStore(subscribeServiceWorker, getServiceWorkerState, getServiceWorkerState);
}

function send(worker: ServiceWorker | null | undefined, command: WorkerCommand): void {
  try {
    worker?.postMessage(command);
  } catch {
    // The worker was replaced between the check and the call; the next state change sorts it out.
  }
}

function reloadOnce(): void {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? 0);
  } catch {
    // sessionStorage blocked: reload anyway, the worker lifecycle prevents a loop in practice.
  }
  if (Date.now() - last < RELOAD_GUARD_MS) {
    setState({ update: 'none' });
    return;
  }
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // see above
  }
  reloadPage();
}

/** Switches to the downloaded version: the waiting worker takes over and the page reloads under it. */
export function applyUpdate(): void {
  if (state.update === 'applying') return;
  setState({ update: 'applying' });
  const waiting = registration?.waiting;
  if (!waiting) {
    // Another tab already accepted the update.
    reloadOnce();
    return;
  }
  send(waiting, { type: 'guild:skip-waiting' });
  // "controllerchange" reloads the page. If it never comes (the worker was discarded), reload regardless.
  setTimeout(reloadOnce, APPLY_FALLBACK_MS);
}

/** Asks the server for a newer build now. Resolves with what was found. */
export async function checkForUpdate(): Promise<'ready' | 'current' | 'unavailable'> {
  if (!registration) return 'unavailable';
  try {
    await registration.update();
  } catch {
    return 'unavailable';
  }
  if (registration.waiting) {
    setState({ update: state.update === 'applying' ? 'applying' : 'ready' });
    return 'ready';
  }
  const installing = registration.installing;
  if (!installing) return 'current';
  // A new build was found and is being downloaded: wait for it to finish (or fail).
  return new Promise((resolve) => {
    const settle = (): void => {
      if (installing.state === 'installed') resolve('ready');
      else if (installing.state === 'redundant') resolve('unavailable');
      else if (installing.state === 'activated') resolve('current');
      else return;
      installing.removeEventListener('statechange', settle);
    };
    installing.addEventListener('statechange', settle);
    settle();
  });
}

/**
 * Lets lesson and library queries run without a connection.
 *
 * TanStack Query's default network mode pauses a query while the browser reports "offline" and never calls its
 * query function, so the request would not reach the worker and a lesson kept for offline reading would sit
 * behind a loading skeleton for as long as the device is offline. The queries the worker can answer
 * (API_CACHE_RULES) are therefore "offlineFirst": the request is made once, the worker answers it from what it
 * has stored, and only the retries of a request it could not answer wait for the connection.
 * Everything else keeps the default and waits, as before.
 */
export function allowOfflineReads(client: QueryClient = appQueryClient): void {
  for (const root of new Set(API_CACHE_RULES.map((rule) => rule.queryRoot))) {
    client.setQueryDefaults([root], { networkMode: 'offlineFirst' });
  }
}

export function serviceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && window.isSecureContext !== false;
}

export interface StartOptions {
  container?: ServiceWorkerContainer;
  queryClient?: QueryClient;
  /** Replaces `location.reload()` (tests). */
  reload?: () => void;
}

/** Registers /sw.js and wires everything described at the top of this file. Safe to call once per page load. */
export async function startServiceWorker(options: StartOptions = {}): Promise<void> {
  const container = options.container ?? navigator.serviceWorker;
  const client = options.queryClient ?? appQueryClient;
  if (options.reload) reloadPage = options.reload;
  allowOfflineReads(client);
  let controlled = container.controller !== null;
  setState({ supported: true, offlineReady: controlled });

  // --- who is signed in -----------------------------------------------------------------------------
  let knownUser: string | null | undefined;
  /** Set once registration has answered: the way to the worker from a page it does not control. */
  let registered: ServiceWorkerRegistration | null = null;
  const tellUser = (): void => {
    if (knownUser === undefined) return;
    // After a hard reload nothing controls the page for the rest of its life, and its requests (a sign-out
    // included) go past the worker. The active worker still owns what was stored for the previous member, so
    // it is told directly.
    send(container.controller ?? registered?.active, { type: 'guild:user', userId: knownUser });
  };
  const readUser = (): void => {
    const me = client.getQueryState<{ id: string } | null>(queryKeys.me);
    // Only a definite answer counts: while the session is unknown (loading, offline) nothing is sent.
    if (me?.status !== 'success' || me.data === undefined) return;
    const userId = me.data?.id ?? null;
    if (userId === knownUser) return;
    knownUser = userId;
    tellUser();
  };
  client.getQueryCache().subscribe((event) => {
    if (event.query.queryKey[0] === queryKeys.me[0] && event.query.queryKey[1] === queryKeys.me[1]) readUser();
  });
  readUser();

  // --- messages from the worker -----------------------------------------------------------------------
  container.addEventListener('message', (event) => {
    if (isWorkerNotice(event.data)) void client.invalidateQueries({ queryKey: [event.data.queryRoot] });
  });

  // --- taking over -------------------------------------------------------------------------------------
  container.addEventListener('controllerchange', () => {
    if (!controlled) {
      // The very first worker claimed this page: nothing changed underneath it, so no reload.
      controlled = true;
      setState({ offlineReady: true });
      tellUser();
      return;
    }
    // A new build is in charge; this page still runs the old one.
    reloadOnce();
  });

  let active: ServiceWorkerRegistration;
  try {
    active = await container.register(SCRIPT_URL, { scope: '/', updateViaCache: 'none' });
  } catch {
    // Blocked by the browser (private mode, policy) or the file is missing: the app works without it.
    setState({ supported: false, offlineReady: false });
    return;
  }
  registration = active;
  registered = active;
  // Whatever became known about the session while registration was in flight could not be sent from an
  // uncontrolled page until now.
  if (!container.controller) tellUser();

  const watch = (worker: ServiceWorker | null): void => {
    if (!worker) return;
    const onChange = (): void => {
      // "installed" with a controller present means: an update, waiting for its turn.
      if (worker.state === 'installed' && container.controller) setState({ update: state.update === 'applying' ? 'applying' : 'ready' });
    };
    worker.addEventListener('statechange', onChange);
    onChange();
  };

  if (active.waiting && container.controller) {
    // Downloaded during an earlier visit and never accepted. Nobody is in the middle of anything at start-up,
    // so let it take over now if this is the only open tab; otherwise ask.
    send(active.waiting, { type: 'guild:activate-if-only-client' });
    setTimeout(() => {
      if (active.waiting) setState({ update: state.update === 'applying' ? 'applying' : 'ready' });
    }, STARTUP_GRACE_MS);
  }
  watch(active.installing);
  active.addEventListener('updatefound', () => watch(active.installing));

  // --- looking for new versions ----------------------------------------------------------------------------
  let lastCheck = Date.now();
  const check = (): void => {
    if (navigator.onLine === false) return;
    lastCheck = Date.now();
    active.update().catch(() => undefined);
  };
  setInterval(check, UPDATE_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck > FOREGROUND_CHECK_AFTER_MS) check();
  });
}

/**
 * Removes workers registered for this origin. Used where the worker must not run: the dev server (a worker
 * left over from a production build on the same port would serve stale files) and the native shells.
 */
export async function retireServiceWorkers(container: ServiceWorkerContainer = navigator.serviceWorker): Promise<void> {
  try {
    const registrations = await container.getRegistrations();
    await Promise.all(registrations.map((item) => item.unregister()));
    if (registrations.length > 0 && typeof caches !== 'undefined') {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX)).map((name) => caches.delete(name)));
    }
  } catch {
    // Nothing registered, or the API is unavailable.
  }
}
