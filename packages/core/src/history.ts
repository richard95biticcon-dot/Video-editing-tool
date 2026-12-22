/**
 * Undo and redo. Entries are immer patches, so an hour of editing costs kilobytes, and an AI turn that made forty
 * edits is one entry: one keystroke takes all of it back.
 */
import { applyPatches, type Patch } from 'immer';
import type { Actor, CommandResult } from './commands';
import type { Project } from './types';

export interface HistoryEntry {
  id: number;
  title: string;
  actor: Actor;
  at: number;
  /** Set for AI turns; entries sharing one were made by the same request. */
  group?: string;
  /** How many edits were folded into this entry. */
  count: number;
  patches: Patch[];
  inverse: Patch[];
  coalesce?: string;
}

export interface History {
  past: HistoryEntry[];
  future: HistoryEntry[];
  nextId: number;
}

export const emptyHistory = (): History => ({ past: [], future: [], nextId: 1 });

export interface RecordOptions {
  actor: Actor;
  now: number;
  /** Folds everything with the same group into one entry, as long as nothing else was edited in between. */
  group?: string;
  groupTitle?: string;
  /** Folds rapid repeats of the same gesture, such as dragging one slider, into one entry. */
  coalesce?: string;
}

/** Going to another step of a studio is navigation: undo takes back edits, it does not walk through pages. */
const isEdit = ({ path }: Patch): boolean => path[0] !== 'updatedAt' && !((path[0] === 'clip' || path[0] === 'ad') && path[1] === 'step');

const LIMIT = 300;
const COALESCE_MS = 900;

export function record(history: History, result: Pick<CommandResult, 'patches' | 'inverse' | 'title' | 'undoable'>, options: RecordOptions): History {
  if (!result.undoable || !result.patches.some(isEdit)) return history;
  const last = history.past[history.past.length - 1];
  const sameGroup = options.group !== undefined && last?.group === options.group;
  const sameGesture = options.coalesce !== undefined && last?.coalesce === options.coalesce && options.now - last.at < COALESCE_MS;
  if (last && (sameGroup || sameGesture)) {
    const merged: HistoryEntry = {
      ...last, at: options.now, count: last.count + 1,
      patches: [...last.patches, ...result.patches],
      // The newest change has to be undone first.
      inverse: [...result.inverse, ...last.inverse],
    };
    return { ...history, past: [...history.past.slice(0, -1), merged], future: [] };
  }
  const entry: HistoryEntry = {
    id: history.nextId, title: options.groupTitle ?? result.title, actor: options.actor, at: options.now, count: 1, patches: result.patches, inverse: result.inverse,
    ...(options.group ? { group: options.group } : {}), ...(options.coalesce ? { coalesce: options.coalesce } : {}),
  };
  return { past: [...history.past, entry].slice(-LIMIT), future: [], nextId: history.nextId + 1 };
}

/** Ends the current gesture, so the next edit starts a new entry even if it follows at once. */
export function seal(history: History): History {
  const last = history.past[history.past.length - 1];
  if (!last?.coalesce) return history;
  const { coalesce: _done, ...rest } = last;
  return { ...history, past: [...history.past.slice(0, -1), rest] };
}

export function undo(project: Project, history: History): { project: Project; history: History; entry: HistoryEntry } | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  return { project: applyPatches(project, entry.inverse), history: { ...history, past: history.past.slice(0, -1), future: [entry, ...history.future] }, entry };
}

export function redo(project: Project, history: History): { project: Project; history: History; entry: HistoryEntry } | null {
  const entry = history.future[0];
  if (!entry) return null;
  return { project: applyPatches(project, entry.patches), history: { ...history, past: [...history.past, entry], future: history.future.slice(1) }, entry };
}
