/**
 * Undo and redo. Entries are patches, so an hour of editing costs kilobytes, and an AI turn that made forty
 * edits is one entry: one keystroke takes all of it back.
 */
import type { Actor, CommandResult } from './commands';
import { logOf } from './log';
import { withPatches, type Patch } from './patch';
import { allClips, timelinesOf } from './timeline';
import type { LogLine, Project, Sequence } from './types';
import { once } from './util';

/** One edit as it was made: with what it was given, what it answered, and the project it was made on. */
export interface Made {
  name: string;
  input: unknown;
  output: unknown;
  before: Project;
}

/** What a step changed, and where somebody was who made it. */
interface Reach {
  /** The parts of the project that changed, each file and each timeline for itself: "sequences/seq_1", "ad/hooks". */
  parts: string[];
  /** Timelines that came or went as a whole. */
  whole: string[];
  /** The timelines that were open in the editor, before it and after it. None for a studio, which goes through them by itself. */
  on: string[];
}

export interface HistoryEntry extends Reach {
  id: number;
  title: string;
  actor: Actor;
  /** Which AI: the copilot, or the name of another assistant. */
  by?: string;
  /** The timeline that changed, in a project with several of them. */
  where?: string;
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
  /** It was made before the project was opened this time. It can be undone, but nothing is folded into it any more, and its edits are not known. */
  kept?: true;
}

export interface History {
  past: HistoryEntry[];
  future: HistoryEntry[];
  nextId: number;
  /** What was done and cannot be undone any more: before the project was opened, or too many steps ago. */
  before?: LogLine[];
  /** Steps were forgotten because there were too many, so undo no longer reaches back to how the project was opened. */
  forgot?: boolean;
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
  /** The project before it and after it, to remember which timeline it was for. */
  around?: readonly [Project, Project];
  /** Whether it was made in the editor, where somebody has a timeline open. */
  inEditor?: boolean;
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

const TIMELINE = 'sequences/';
const partOf = ({ path: [first, second] }: Patch): string => (typeof second === 'string' ? `${first}/${second}` : String(first));
const timelinesIn = ({ parts }: Pick<Reach, 'parts'>): string[] => parts.filter((part) => part.startsWith(TIMELINE)).map((part) => part.slice(TIMELINE.length));

function reachOf(patches: readonly Patch[], { around, inEditor }: Pick<RecordOptions, 'around' | 'inEditor'>): Reach {
  // Which timeline is open is no part of the project that somebody works on.
  const changes = patches.filter((p) => isEdit(p) && p.path[0] !== 'activeSequenceId');
  return {
    parts: [...new Set(changes.map(partOf))],
    whole: [...new Set(changes.filter(({ path }) => path[0] === 'sequences' && path.length === 2).map(({ path }) => String(path[1])))],
    on: around && inEditor ? [...new Set(around.map((p) => p.activeSequenceId))] : [],
  };
}

const union = (a: Reach, b: Reach): Reach => ({ parts: [...new Set([...a.parts, ...b.parts])], whole: [...new Set([...a.whole, ...b.whole])], on: [...new Set([...a.on, ...b.on])] });

/** The timeline that a step changed, for the list: its name, or how many it were. Not where there is only one. */
function placeOf(reach: Reach, around: RecordOptions['around']): { where?: string } {
  const all = { ...around?.[0].sequences, ...around?.[1].sequences };
  const changed = timelinesIn(reach).flatMap((id) => all[id] ?? []);
  const own = changed.filter((s) => !s.scene);
  if (own.length && Object.values(all).filter((s) => !s.scene).length < 2) return {};
  const names = (own.length ? own : changed).map((s) => s.name);
  return names.length ? { where: names.length > 1 ? `${names.length} timelines` : `"${names[0]!}"` } : {};
}

const clash = (a: string, b: string): boolean => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
export const sharesPart = (parts: readonly string[], others: Iterable<string>): boolean => [...others].some((other) => parts.some((part) => clash(part, other)));

/** Clips whose file or inner timeline is not there. */
export const orphans = ({ sequences, assets }: Project): number =>
  Object.values(sequences).flatMap(allClips).filter(({ clip }) => (clip.assetId && !assets[clip.assetId]) || (clip.sequenceId && !sequences[clip.sequenceId])).length;

export interface NextStep {
  entry?: HistoryEntry;
  /** The step that belongs here, when it cannot go by itself: something that was done elsewhere since builds on it. */
  held?: HistoryEntry;
}

/** What undo takes back on the timeline that is open, or redo does again: the next step that belongs there. What was done elsewhere since stays. */
export function nextOn(way: 'undo' | 'redo', project: Project, { past, future }: History): NextStep {
  const here = withInner(project, [project.activeSequenceId]);
  const stays = new Set<string>();
  const free = ({ parts, inverse, patches }: HistoryEntry): boolean =>
    !stays.size || (!sharesPart(parts, stays) && orphans(withPatches(project, way === 'undo' ? inverse : patches)) <= orphans(project));
  for (const step of way === 'undo' ? [...past].reverse() : future) {
    const changed = timelinesIn(step);
    // What a studio has made as a whole is not taken away again by somebody who has just opened it.
    const own = changed.some((id) => here.has(id) && !step.whole.includes(id));
    const near = own || step.on.some((id) => here.has(id)) || (!changed.length && step.parts.some((part) => !/^(ad|clip)(\/|$)/.test(part)));
    if (near && free(step)) return { entry: step };
    // What came before it on this timeline has to wait for it. A step that changed something else does not stand in the way.
    if (own) return { held: step };
    for (const part of step.parts) stays.add(part);
  }
  return {};
}

const LIMIT = 300;
const COALESCE_MS = 900;

export function record(history: History, result: Pick<CommandResult, 'patches' | 'inverse' | 'title' | 'undoable'>, options: RecordOptions): History {
  if (!result.undoable || !result.patches.some(isEdit)) return history;
  const newest = history.past.at(-1);
  // What was done before is over, even when something new happens to have the same name.
  const last = newest?.kept ? undefined : newest;
  const sameGroup = options.group !== undefined && last?.group === options.group;
  const sameGesture = options.coalesce !== undefined && last?.coalesce === options.coalesce && options.now - last.at < COALESCE_MS;
  const reach = reachOf(result.patches, options);
  if (last && (sameGroup || sameGesture)) {
    const all = union(last, reach);
    const merged: HistoryEntry = {
      ...last, ...all, ...placeOf(all, options.around), at: options.now, count: last.count + 1,
      patches: [...last.patches, ...result.patches],
      // The newest change has to be undone first.
      inverse: [...result.inverse, ...last.inverse],
      ...(last.made || options.made ? { made: sameGesture ? together(last.made, options.made) : [...(last.made ?? []), ...(options.made ?? [])] } : {}),
    };
    return { ...history, past: [...history.past.slice(0, -1), merged], future: [] };
  }
  const entry: HistoryEntry = {
    ...reach, ...placeOf(reach, options.around), id: history.nextId, title: options.groupTitle ?? result.title, actor: options.actor, at: options.now, count: 1, patches: result.patches, inverse: result.inverse,
    ...(options.by ? { by: options.by } : {}), ...(options.group ? { group: options.group } : {}), ...(options.coalesce ? { coalesce: options.coalesce } : {}), ...(options.made ? { made: [...options.made] } : {}),
  };
  const past = [...history.past, entry];
  const gone = past.slice(0, -LIMIT);
  return { ...history, past: past.slice(-LIMIT), future: [], nextId: history.nextId + 1, ...(gone.length ? { before: logOf({ ...history, past: gone }), forgot: true } : {}) };
}

/** How long steps are kept for the next time: a day less than the server keeps the files that were removed, so that a step can still bring one back. */
export const STEPS_LAST_MS = 6 * 24 * 60 * 60_000;
/** Captions for an hour of talk are a quarter of a million values. More than these take too long to read again. */
const MOST_VALUES = 1_000_000;
const valuesIn = (value: unknown): number => (typeof value === 'object' && value !== null ? Object.values(value).reduce<number>((sum, one) => sum + valuesIn(one), 1) : 1);
const weightOf = once(({ patches, inverse }: HistoryEntry): number => valuesIn(patches) + valuesIn(inverse));

/** What stays of the steps when the project is closed: the newest of them, without the edits they were made of. The others are lines in the log from then on. */
export function lasting({ past, future, nextId, before = [] }: History, now: number): History {
  let room = MOST_VALUES;
  const goes = (step: HistoryEntry): boolean => now - step.at >= STEPS_LAST_MS || (room -= weightOf(step)) < 0;
  // Whoever has just taken something back is nearer to it than to what they did hours ago.
  const [to, from] = [future.findIndex(goes), past.findLastIndex(goes) + 1];
  const lines = logOf({ before, past: past.slice(0, from) });
  return { past: past.slice(from), future: to < 0 ? future : future.slice(0, to), nextId, ...(lines.length ? { before: lines } : {}), forgot: true };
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

/** These timelines with everything that lies in them. */
function withInner({ sequences }: Project, ids: readonly string[]): Set<string> {
  const found = new Set<string>();
  const visit = (seq: Sequence | undefined): void => {
    if (!seq || found.has(seq.id)) return;
    found.add(seq.id);
    for (const { clip } of allClips(seq)) if (clip.sequenceId) visit(sequences[clip.sequenceId]);
  };
  for (const id of ids) visit(sequences[id]);
  return found;
}

/** A scene stays when its clip is deleted, for undo and for pasting. When the project is opened without any steps, nobody can get back to it. */
export function withoutLeftovers(project: Project): Project {
  const { sequences, activeSequenceId } = project;
  const used = withInner(project, timelinesOf(project, activeSequenceId).map((s) => s.id));
  const all = Object.values(sequences);
  return used.size === all.length ? project : { ...project, sequences: Object.fromEntries(all.filter((s) => used.has(s.id)).map((s) => [s.id, s])) };
}

/** Nobody is carried to another timeline, unless the open one is gone, or one has come back that was open when it went. */
function arrived(after: Project, before: Project): Project {
  const [open, next] = [before.activeSequenceId, after.activeSequenceId];
  const back = after.sequences[next] && !before.sequences[next];
  return withOpen(back || !after.sequences[open] || next === open ? after : { ...after, activeSequenceId: open }, before);
}

/** Takes back the newest step, or the one that `nextOn` found. */
export function undo(project: Project, history: History, entry = history.past.at(-1)): { project: Project; history: History; entry: HistoryEntry } | null {
  if (!entry) return null;
  return { project: arrived(withPatches(project, entry.inverse), project), history: { ...history, past: history.past.filter((step) => step !== entry), future: [entry, ...history.future] }, entry };
}

export function redo(project: Project, history: History, entry = history.future[0]): { project: Project; history: History; entry: HistoryEntry } | null {
  if (!entry) return null;
  return { project: arrived(withPatches(project, entry.patches), project), history: { ...history, past: [...history.past, entry], future: history.future.filter((step) => step !== entry) }, entry };
}
