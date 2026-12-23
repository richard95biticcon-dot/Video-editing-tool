/** One thing the command search can find and do. */
import type { LucideIcon } from 'lucide-react';
import { go, projectPath, type Mode } from '../lib/router';
import { getProject } from '../state/project';
import type { Findable } from './rank';

export interface Entry extends Findable {
  icon: LucideIcon;
  /** An action of keys/catalog.ts, whose key is shown. */
  shortcut?: string;
  /** Done by the AI. */
  ai?: boolean;
  run: () => void;
}

export type Row = Omit<Entry, 'group' | 'icon' | 'blocked'> & { icon?: LucideIcon; blocked?: string | false | undefined };

/** Things under one heading. */
export const under = (group: string, icon: LucideIcon, rows: readonly Row[]): Entry[] => rows.map(({ blocked, ...row }) => ({ group, icon, ...row, ...(blocked ? { blocked } : {}) }));

/** Two timelines may have the same name, and so may what is done with them. Each row needs an id of its own, or the list mixes them up. */
export function apart<T extends { id: string }>(entries: readonly T[]): T[] {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    const times = (seen.get(entry.id) ?? 0) + 1;
    seen.set(entry.id, times);
    return times === 1 ? entry : { ...entry, id: `${entry.id} ${times}` };
  });
}

/** For what changes the open timeline: the studios have none on screen. */
export const inEditor = (mode: Mode, entries: Entry[]): Entry[] => (mode === 'edit' ? entries : entries.map((entry) => ({ ...entry, blocked: 'Open the editor first.' })));

/** Goes to a page of this project, then does the rest, once the page is there. */
export function on(mode: Mode, run: () => void): void {
  go(projectPath(getProject().id, mode));
  setTimeout(run);
}
