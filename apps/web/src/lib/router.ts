import type { ProjectKind } from '@cutroom/core';
import { useSyncExternalStore } from 'react';

export type Mode = 'edit' | 'ads' | 'clips';
/** Where a project of each kind opens. */
export const FIRST_MODE: Record<ProjectKind, Mode> = { ad: 'ads', clip: 'clips', edit: 'edit' };
export type Route = { page: 'home' } | { page: 'project'; id: string; mode: Mode };

function parse(path: string): Route {
  const [, first, id, mode] = path.split('/');
  if (first === 'p' && id) return { page: 'project', id, mode: mode === 'ads' || mode === 'clips' ? mode : 'edit' };
  return { page: 'home' };
}

let current = parse(location.pathname);
const listeners = new Set<() => void>();
const changed = () => {
  current = parse(location.pathname);
  for (const listener of listeners) listener();
};
window.addEventListener('popstate', changed);

export function go(path: string, replace = false): void {
  if (path === location.pathname) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  changed();
}

export const projectPath = (id: string, mode: Mode): string => `/p/${id}/${mode}`;

/** Where the person is now, for code outside of components. */
export const currentRoute = (): Route => current;

export function useRoute(): Route {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => current);
}
