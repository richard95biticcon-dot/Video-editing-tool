import { useCallback, useSyncExternalStore } from 'react';

/**
 * Namespaced, JSON-encoded, failure-tolerant access to localStorage.
 * Storage can be unavailable (private mode, blocked by policy, quota): a value that cannot be
 * written is kept in memory for this page load instead of throwing, so callers never need a try/catch.
 *
 * Keys are prefixed with "guild." — features should namespace their own: `storage.get('learning.lastTrack', null)`.
 */

const PREFIX = 'guild.';
/** Values that could not be written to localStorage (unavailable, blocked, over quota). They last for this page load. */
const memory = new Map<string, string>();
const listeners = new Map<string, Set<() => void>>();

function backend(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  const full = PREFIX + key;
  const kept = memory.get(full);
  if (kept !== undefined) return kept;
  try {
    return backend()?.getItem(full) ?? null;
  } catch {
    return null;
  }
}

function notify(key: string): void {
  listeners.get(key)?.forEach((listener) => listener());
}

export const storage = {
  get<T>(key: string, fallback: T): T {
    const raw = readRaw(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  set<T>(key: string, value: T): void {
    const full = PREFIX + key;
    const raw = JSON.stringify(value);
    try {
      const store = backend();
      if (!store) throw new Error('localStorage is unavailable');
      store.setItem(full, raw);
      memory.delete(full);
    } catch {
      memory.set(full, raw);
    }
    notify(key);
  },

  remove(key: string): void {
    const full = PREFIX + key;
    memory.delete(full);
    try {
      backend()?.removeItem(full);
    } catch {
      /* nothing to remove */
    }
    notify(key);
  },

  /** Subscribe to changes of one key, from this tab or another. Returns an unsubscribe function. */
  subscribe(key: string, listener: () => void): () => void {
    const set = listeners.get(key) ?? new Set<() => void>();
    listeners.set(key, set);
    set.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === PREFIX + key) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      set.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  },
};

/** Well-known keys owned by the foundation. */
export const STORAGE_KEYS = {
  theme: 'theme',
  authToken: 'auth.token',
  apiUrl: 'apiUrl',
} as const;

/**
 * React state persisted in storage and shared across tabs.
 * `const [dismissed, setDismissed] = useStoredState('billing.bannerDismissed', false);`
 */
export function useStoredState<T>(key: string, initial: T): [T, (value: T | ((previous: T) => T)) => void] {
  const subscribe = useCallback((listener: () => void) => storage.subscribe(key, listener), [key]);
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null,
  );

  let value = initial;
  if (raw !== null) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = initial;
    }
  }

  const set = useCallback(
    (next: T | ((previous: T) => T)) => {
      const resolved = typeof next === 'function' ? (next as (previous: T) => T)(storage.get(key, initial)) : next;
      storage.set(key, resolved);
    },
    // `initial` is only a fallback; callers pass literals, so it is deliberately not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  return [value, set];
}
