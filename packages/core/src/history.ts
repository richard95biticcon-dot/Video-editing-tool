/**
 * Undo and redo. Entries are immer patches, so an hour of editing costs kilobytes, and an AI turn that made forty
 * edits is one entry: one keystroke takes all of it back.
 */
import { applyPatches, type Patch } from 'immer';
import type { Actor, CommandResult } from './commands';
import { logOf } from './log';
import { allClips, timelinesOf } from './timeline';
import type { LogLine, Project, Sequence } from './types';

/** One edit as it was made: with what it was given, what it answered, and the project it was made on. */
export interface Made {
  name: string;
  input: unknown;
  output: unknown;
  before: Project;
}

export interface HistoryEntry {
  id: number;
  title: string;
  actor: Actor;
  /** Which AI: the copilot, or the name of another assistant. */
  by?: string;
  at: number;
  /** Set for AI turns; entries sharing one were made by the same request. */
  group?: string;
  /** How many edits were folded into this entry. */
  count: number;
  patches: Patch[];
  inverse: Patch[];
  coalesce?: string;
  /** The edits themselves, so that they can be done again elsewhere: see again.ts. */
  made?: Made[];
}

export interface History {
  past: HistoryEntry[];
  future: HistoryEntry[];
  nextId: number;
  /** What was done and cannot be undone any more: before the project was opened, or too many steps ago. */
  before?: LogLine[];
}

export const emptyHistory = (before: LogLine[] = []): History => ({ past: [], future: [], nextId: 1, ...(before.length ? { before } : {}) });

export interface RecordOptions {
  actor: Actor;
  by?: string;
  now: number;
  /** Folds everything with the same group into one entry, as long as nothing else was edited in between. */
  group?: string;
  groupTitle?: string;
  /** Folds rapid repeats of the same gesture, such as dragging one slider, into one entry. */
  coalesce?: string;
  made?: readonly Made[];
}

/** Going to another step of a studio is navigation: undo takes back edits, it does not walk through pages. */
const isEdit = ({ path }: Patch): boolean => path[0] !== 'updatedAt' && !((path[0] === 'clip' || path[0] === 'ad') && path[1] === 'step');

/** One gesture is one edit: setting the same thing again makes the time before pointless, and small moves add up. */
function together(before: readonly Made[] = [], next: readonly Made[] = []): Made[] {
  const [last, one] = [before.at(-1), next[0]];
  if (!last || !one || next.length > 1 || last.name !== one.name) return [...before, ...next];
  const [was, is] = [last, one].map((m) => (m.input ?? {}) as Record<string, unknown>) as [Record<string, unknown>, Record<string, unknown>];
  const alike = Object.keys({ ...was, ...is }).every((key) => (key in was && key in is) && (!/^clipIds?$/.test(key) || JSON.stringify(was[key]) === JSON.stringify(is[key])));
  if (!alike || !(last.name.startsWith('set_') || 'by' in is)) return [...before, ...next];
  const input = typeof is.by === 'number' && typeof was.by === 'number' ? { ...is, by: was.by + is.by } : is;
  return [...before.slice(0, -1), { ...one, input, before: last.before }];
}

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
      ...(last.made || options.made ? { made: sameGesture ? together(last.made, options.made) : [...(last.made ?? []), ...(options.made ?? [])] } : {}),
    };
    return { ...history, past: [...history.past.slice(0, -1), merged], future: [] };
  }
  const entry: HistoryEntry = {
    id: history.nextId, title: options.groupTitle ?? result.title, actor: options.actor, at: options.now, count: 1, patches: result.patches, inverse: result.inverse,
    ...(options.by ? { by: options.by } : {}), ...(options.group ? { group: options.group } : {}), ...(options.coalesce ? { coalesce: options.coalesce } : {}), ...(options.made ? { made: [...options.made] } : {}),
  };
  const past = [...history.past, entry];
  const gone = past.slice(0, -LIMIT);
  return { ...history, past: past.slice(-LIMIT), future: [], nextId: history.nextId + 1, ...(gone.length ? { before: logOf({ ...history, past: gone }) } : {}) };
}

/** Ends the current gesture, so the next edit starts a new entry even if it follows at once. */
export function seal(history: History): History {
  const last = history.past[history.past.length - 1];
  if (!last?.coalesce) return history;
  const { coalesce: _done, ...rest } = last;
  return { ...history, past: [...history.past.slice(0, -1), rest] };
}

/**
 * The project with a timeline open. Taking back the step that made the open one takes that one away: then the one it lay on is opened,
 * or the one it was made from.
 */
export function withOpen(project: Project, before = project): Project {
  const { activeSequenceId: gone, sequences } = project;
  if (sequences[gone]) return project;
  const under = Object.values(before.sequences).find((s) => s.tracks.some((t) => t.clips.some((c) => c.sequenceId === gone)));
  const newest = Object.values(sequences).filter((s) => !s.scene).sort((a, b) => b.createdAt - a.createdAt);
  const next = [sequences[under?.id ?? ''], sequences[before.sequences[gone]?.madeFrom ?? ''], ...newest].find(Boolean);
  return next ? { ...project, activeSequenceId: next.id } : project;
}

/** A scene stays when its clip is deleted, for undo and for pasting. Neither is there any more when the project is opened the next time. */
export function withoutLeftovers(project: Project): Project {
  const { sequences, activeSequenceId } = project;
  const used = new Set<string>();
  const visit = (seq: Sequence | undefined): void => {
    if (!seq || used.has(seq.id)) return;
    used.add(seq.id);
    for (const { clip } of allClips(seq)) visit(sequences[clip.sequenceId ?? '']);
  };
  timelinesOf(project, activeSequenceId).forEach(visit);
  const all = Object.values(sequences);
  return used.size === all.length ? project : { ...project, sequences: Object.fromEntries(all.filter((s) => used.has(s.id)).map((s) => [s.id, s])) };
}

export function undo(project: Project, history: History): { project: Project; history: History; entry: HistoryEntry } | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  return { project: withOpen(applyPatches(project, entry.inverse), project), history: { ...history, past: history.past.slice(0, -1), future: [entry, ...history.future] }, entry };
}

export function redo(project: Project, history: History): { project: Project; history: History; entry: HistoryEntry } | null {
  const entry = history.future[0];
  if (!entry) return null;
  return { project: withOpen(applyPatches(project, entry.patches), project), history: { ...history, past: [...history.past, entry], future: history.future.slice(1) }, entry };
}
