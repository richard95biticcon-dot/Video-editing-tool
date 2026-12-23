/** Where translations are kept: in this browser, which has room for a few million letters in all. */
import type { PersistStorage, StorageValue } from 'zustand/middleware';

/**
 * Keeps the drafts of a store. When there is no room left, the oldest are given up first. One that does not fit at all is there until the page is closed,
 * which is better than an error at every letter somebody types.
 */
export function keepDrafts<S extends { drafts: Record<string, unknown> }>(): PersistStorage<S> {
  let written: S['drafts'] | undefined;
  return {
    getItem: (name) => JSON.parse(localStorage.getItem(name) ?? 'null') as StorageValue<S> | null,
    removeItem: (name) => localStorage.removeItem(name),
    setItem(name, { state, version }) {
      // Most changes are about the work that goes on, and leave the drafts alone.
      if (state.drafts === written) return;
      written = state.drafts;
      for (let drafts = Object.entries(state.drafts); ; drafts = drafts.slice(1)) {
        try {
          return localStorage.setItem(name, JSON.stringify({ state: { ...state, drafts: Object.fromEntries(drafts) }, version }));
        } catch {
          if (!drafts.length) return;
        }
      }
    },
  };
}
