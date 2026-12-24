import {
  CommandError,
  EDITABLE_ASSET_FIELDS,
  LockedError,
  allClips,
  emptyHistory,
  findClip,
  logOf,
  newNumbers,
  nextOn,
  ownSounds,
  ownTimes,
  reactionsIn,
  readLog,
  record,
  redo as redoHistory,
  rejoin,
  renumberedSteps,
  reunite,
  runCommand,
  seal,
  undo as undoHistory,
  withOpen,
  withoutLeftovers,
  type Actor,
  wasHeard,
  type Asset,
  type Bin,
  type Client,
  type CommandInput,
  type CommandName,
  type CommandOutput,
  type CommandResult,
  type History,
  type HistoryEntry,
  type Job,
  type Made,
  type Project,
  type Rehearsal,
  type Sequence,
  type Track,
  type Transcript,
} from '@cutroom/core';
import { create } from 'zustand';
import { api, ApiFailure } from '../lib/api';
import { onServerEvent } from '../lib/events';
import { loadPeaks } from '../lib/media';
import { setJobs, showError, toast, useApp, type Toast } from './app';
import { keepSteps, takeSteps } from './steps';

export type SaveState = 'saved' | 'dirty' | 'saving' | 'retrying' | 'conflict';

/** A single thing in the timeline, other than clips, whose settings are open. */
export type Focus =
  | { type: 'transition'; clipId: string; where: 'start' | 'end' }
  | { type: 'marker'; id: string }
  /** One point of an animation of a clip. The clip stays selected beside it. */
  | { type: 'key'; clipId: string; path: string; t: number }
  | null;

interface ProjectState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: ApiFailure | null;
  project: Project | null;
  /** For whom the open project is. Null: for nobody in particular. */
  client: Client | null;
  history: History;
  save: SaveState;
  transcripts: Record<string, Transcript>;
  selection: string[];
  /** They were picked with Alt: only these are meant, and not the sound or the picture they are linked to. */
  apart: boolean;
  focus: Focus;
  /** Whether the editor is open, with one timeline in it. The studios go through them by themselves. */
  inEditor: boolean;
}

export const useProjectStore = create<ProjectState>(() => ({
  status: 'idle', error: null, project: null, client: null, history: emptyHistory(), save: 'saved', transcripts: {}, selection: [], apart: false, focus: null, inEditor: false,
}));

const get = useProjectStore.getState;
const set = useProjectStore.setState;

// ---------------------------------------------------------------------------------------------------------------------
// Reading

/** For components inside an open project. */
export function useProject<T>(select: (project: Project) => T): T {
  return useProjectStore((s) => select(s.project!));
}

export const activeSequence = (project: Project): Sequence => project.sequences[project.activeSequenceId]!;

export function useSequence<T>(select: (seq: Sequence) => T): T {
  return useProjectStore((s) => select(activeSequence(s.project!)));
}

export const getProject = (): Project => {
  const { project } = get();
  if (!project) throw new Error('No project is open');
  return project;
};
export const getSequence = (): Sequence => activeSequence(getProject());

// ---------------------------------------------------------------------------------------------------------------------
// Editing

export interface RunOptions {
  actor?: Actor;
  /** Which AI it is: the copilot, or the name of another assistant. */
  by?: string;
  /** Folds rapid repeats of one gesture (a slider being dragged) into one undo step. */
  coalesce?: string;
  /** Folds a whole AI turn or a multi-step action into one undo step. */
  group?: string;
  groupTitle?: string;
  /** Throw instead of showing a message. */
  strict?: boolean;
  /** The timeline it was asked for, when something had to be listened to or looked at first. Another one may be open by now, and stays open. */
  on?: string;
}

export type RunResult<N extends CommandName> = { output: CommandOutput<N>; notes: string[] };

/** The newest step at the moment of an edit that has changed nothing. Until there is another one, a message has nothing to take back. */
let idle: HistoryEntry | null | undefined;
const newestStep = (): HistoryEntry | null => get().history.past.at(-1) ?? null;

function apply(result: Pick<CommandResult, 'project' | 'patches' | 'inverse' | 'title' | 'undoable'>, options: RunOptions, made: Made[]): void {
  const before = newestStep();
  set((s) => ({
    project: result.project,
    history: record(s.history, result, {
      actor: options.actor ?? 'human', now: Date.now(), made, around: [made[0]?.before ?? s.project!, result.project], inEditor: s.inEditor, ...(options.by ? { by: options.by } : {}),
      ...(options.coalesce ? { coalesce: options.coalesce } : {}), ...(options.group ? { group: options.group } : {}), ...(options.groupTitle ? { groupTitle: options.groupTitle } : {}),
    }),
  }));
  if (result.undoable && newestStep() === before && !(options.group && before?.group === options.group)) idle = before;
  tidySelection();
  scheduleSave();
}

/** The project the way an edit has to see it that is for this timeline. */
export function openedOn(on: string | undefined): Project {
  const project = getProject();
  if (!on || on === project.activeSequenceId) return project;
  if (!project.sequences[on]) throw new CommandError('The timeline this was for has been deleted, so nothing was changed.');
  return { ...project, activeSequenceId: on };
}

/** The timeline a clip is on. What was made for the clip belongs there, whichever is open by then. */
export const timelineWith = (clipId: string): Sequence | undefined => [getSequence(), ...Object.values(getProject().sequences)].find((seq) => findClip(seq, clipId));

const unlock = (trackId: string, on: string): NonNullable<Toast['action']> => ({ label: 'Unlock it', run: () => void run('set_track', { trackId, locked: false }, { on }) });

/** Says why an edit was refused. What is locked can be unlocked right there. */
export const showRefusal = (error: CommandError): void => showError(error, undefined, error instanceof LockedError ? unlock(error.trackId, error.sequenceId) : undefined);

export function refuseLocked(track: Track): boolean {
  if (track.locked) toast(`"${track.name}" is locked.`, { detail: 'Click the padlock on the track, or unlock it here.', action: unlock(track.id, getSequence().id) });
  return track.locked;
}

/** Makes an edit. Returns null, after telling the user why, when it could not be done. */
export function run<N extends CommandName>(name: N, input: CommandInput<N>, options: RunOptions & { strict: true }): RunResult<N>;
export function run<N extends CommandName>(name: N, input: CommandInput<N>, options?: RunOptions): RunResult<N> | null;
export function run<N extends CommandName>(name: N, input: CommandInput<N>, options: RunOptions = {}): RunResult<N> | null {
  try {
    const elsewhere = openedOn(options.on) === getProject() ? null : getProject().sequences[options.on!]!;
    const { output, notes } = runByName(name, input, options);
    if (!options.strict && notes.length) toast(`${elsewhere ? `In "${elsewhere.name}": ` : ''}${notes[0]!}`, notes[1] ? { detail: notes.slice(1, 3).join(' ') } : {});
    return { output: output as CommandOutput<N>, notes };
  } catch (error) {
    if (options.strict || !(error instanceof CommandError)) throw error;
    showRefusal(error);
    return null;
  }
}

/** The same, for callers that only have a name and data, such as the AI. Always throws on failure. */
export function runByName(name: string, input: unknown, options: RunOptions = {}): { output: unknown; notes: string[]; title: string } {
  finishGesture();
  const { activeSequenceId } = getProject();
  const before = openedOn(options.on);
  const result = runCommand(before, name, input, { actor: options.actor ?? 'human', transcripts: get().transcripts });
  // Whatever was open stays open.
  apply(before.activeSequenceId === activeSequenceId ? result : { ...result, project: { ...result.project, activeSequenceId } }, options, [{ name, input, output: result.output, before }]);
  return { output: result.output, notes: result.notes, title: result.title };
}

/** Takes over edits that were tried on a copy of the open project, as one undo step. */
export function takeOver(title: string, tried: Rehearsal, options: RunOptions = {}): void {
  apply({ ...tried, title, undoable: true }, options, tried.made);
}

let groupId = 0;
/** Runs several edits as one undo step. If one fails, everything before it is taken back. */
export function runTogether(title: string, work: (options: RunOptions & { strict: true }) => void): boolean {
  const before = get();
  try {
    work({ group: `h${++groupId}`, groupTitle: title, strict: true });
    return true;
  } catch (error) {
    set({ project: before.project, history: before.history, selection: before.selection, apart: before.apart });
    if (!(error instanceof CommandError)) throw error;
    showRefusal(error);
    return false;
  }
}

/**
 * Live feedback while the mouse is down: each update replays one command on the project as it was when the drag began,
 * so what you see mid-drag is exactly what letting go will do, and it becomes a single undo step.
 */
interface Gesture {
  base: Project;
  history: History;
  last: CommandResult | null;
  made: Made[];
}
let gesture: Gesture | null = null;
const waiting: (() => void)[] = [];

export function beginGesture(): void {
  finishGesture();
  gesture = { base: getProject(), history: get().history, last: null, made: [] };
}

/** Returns false when the edit is not possible from here; the picture stays at the last possible state. */
export function updateGesture<N extends CommandName>(name: N, input: CommandInput<N>): RunResult<N> | null {
  if (!gesture) return null;
  try {
    const result = runCommand(gesture.base, name, input, { transcripts: get().transcripts });
    gesture.last = result;
    gesture.made = [{ name, input, output: result.output, before: gesture.base }];
    set({ project: result.project });
    return { output: result.output as CommandOutput<N>, notes: result.notes };
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    return null;
  }
}

/** One command with its data, for edits that are worked out first and run together. */
export type Edit = { [N in CommandName]: { name: N; input: CommandInput<N> } }[CommandName];

/** The same for several commands at once, e.g. two animated axes of one drag. */
export function updateGestureMany(edits: Edit[]): boolean {
  if (!gesture || !edits.length) return false;
  try {
    let { base: project } = gesture;
    let last: CommandResult | null = null;
    const patches: CommandResult['patches'] = [];
    const inverse: CommandResult['inverse'] = [];
    const made: Made[] = [];
    for (const { name, input } of edits) {
      last = runCommand(project, name, input, { transcripts: get().transcripts });
      made.push({ name, input, output: last.output, before: project });
      ({ project } = last);
      patches.push(...last.patches);
      inverse.unshift(...last.inverse);
    }
    gesture.last = { ...last!, project, patches, inverse };
    gesture.made = made;
    set({ project });
    return true;
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    return false;
  }
}

let liveKey = '';
let liveTimer: ReturnType<typeof setTimeout> | undefined;

/** For sliders and number fields: every change with the same key belongs to one undo step, until it rests or `endLive` is called. */
export function liveEdit(key: string, edits: Edit[]): void {
  if (!gesture || liveKey !== key) {
    beginGesture();
    liveKey = key;
  }
  updateGestureMany(edits);
  clearTimeout(liveTimer);
  liveTimer = setTimeout(rest, 900);
}

/** Holding a slider still is not the end of the drag: it only rests once the mouse button is up. */
function rest(): void {
  if (document.querySelector(':active')) liveTimer = setTimeout(rest, 300);
  else endLive();
}

/** The project as it was before a live edit that has not come to rest yet, or as it is. What is worked out from that stays the same all along the drag. */
export const beforeLive = (key: string): Project => (gesture && liveKey === key ? gesture.base : getProject());

export function endLive(): void {
  if (liveKey) finishGesture();
}

/** Runs edits that were worked out beforehand as one undo step. */
export function runEdits(title: string, edits: Edit[]): boolean {
  return runTogether(title, (options) => {
    for (const { name, input } of edits) run(name, input as never, options);
  });
}

/** Puts the project back as it was when the drag began, without ending the drag. */
export function resetGesture(): void {
  if (!gesture) return;
  gesture.last = null;
  set({ project: gesture.base });
}

export function finishGesture(): void {
  liveKey = '';
  clearTimeout(liveTimer);
  if (!gesture) return;
  const { base, last, history, made } = gesture;
  gesture = null;
  if (last) {
    set((s) => ({ history: record(history, last, { actor: 'human', now: Date.now(), made, around: [base, last.project], inEditor: s.inEditor }) }));
    tidySelection();
    scheduleSave();
    // What a drag does is plain to see, what it did to another clip may not be.
    if (last.aside.length) toast(last.aside[0]!);
  }
  for (const work of waiting.splice(0)) work();
}

export function cancelGesture(): void {
  liveKey = '';
  clearTimeout(liveTimer);
  if (!gesture) return;
  const { base } = gesture;
  gesture = null;
  set({ project: base });
  for (const work of waiting.splice(0)) work();
}

export const gestureActive = (): boolean => gesture !== null;

/** Facts that arrive from outside (an upload finished, a job ended). They never enter the undo history. */
function system<N extends CommandName>(name: N, input: CommandInput<N>): void {
  if (gesture) {
    waiting.push(() => system(name, input));
    return;
  }
  const { project, transcripts } = get();
  if (!project) return;
  try {
    const result = runCommand(project, name, input, { transcripts });
    set({ project: result.project });
    scheduleSave();
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
  }
}

type Way = 'undo' | 'redo';
const WAYS = {
  undo: { move: undoHistory, newest: ({ past }: History) => past.at(-1), did: 'undone', that: 'Undo that' },
  redo: { move: redoHistory, newest: ({ future }: History) => future[0], did: 'done again', that: 'Redo that' },
};
const called = ({ title }: HistoryEntry): string => `"${title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title}"`;
const placed = ({ where }: HistoryEntry): string => (where ? ` on ${where}` : '');

/** Takes back the newest step, wherever it was made. It is for messages that have just told of that step: the keys and the buttons use undoHere. */
export function undo(): void {
  finishGesture();
  step('undo');
}

export function redo(): void {
  finishGesture();
  step('redo');
}

/** What the keys and the buttons take back, or do again. In the editor it is the newest step on the open timeline, in a studio the newest of all. */
export const nextStep = (way: Way, project: Project, history: History, inEditor: boolean): HistoryEntry | undefined =>
  inEditor ? nextOn(way, project, history).entry : WAYS[way].newest(history);

export const undoHere = (): void => here('undo');
export const redoHere = (): void => here('redo');

function here(way: Way): void {
  finishGesture();
  const { project, history, inEditor } = get();
  const { newest, did, that } = WAYS[way];
  const last = newest(history);
  if (!project || !last) return void step(way);
  const { entry, held } = inEditor ? nextOn(way, project, history) : { entry: last };
  // What happens on another timeline cannot be seen here, and in a studio none of them can.
  const say = (done: HistoryEntry | null) => {
    if (done?.where && !(inEditor && done.parts.includes(`sequences/${project.activeSequenceId}`))) toast(`${called(done)} is ${did}${placed(done)}.`);
  };
  if (entry) return say(step(way, entry));
  const told = `The last step was ${called(last)}${placed(last)}.`;
  toast(held ? `${called(held)} cannot be ${did} yet.` : `Nothing to ${way} on this timeline.`, {
    detail: held ? `Something that was done elsewhere since builds on it. ${told}` : told, life: 8000, action: { label: that, run: () => say(step(way)) },
  });
}

function step(way: Way, entry?: HistoryEntry): HistoryEntry | null {
  const { project, history } = get();
  const result = project && WAYS[way].move(project, history, entry);
  if (!result) {
    toast(`Nothing to ${way}.`);
    return null;
  }
  set({ project: result.project, history: result.history });
  // The step may have brought back a clip that was still waiting for media that has since arrived.
  for (const job of Object.values(useApp.getState().jobs)) settleJob(job);
  tidySelection();
  scheduleSave();
  return result.entry;
}

// The button in a message takes back the newest step. When that is another one than the message tells of, the offer ends.
useProjectStore.subscribe((now, before) => {
  if (now.history.past.at(-1)?.id === before.history.past.at(-1)?.id) return;
  if (useApp.getState().toasts.some((t) => t.action?.run === undo)) useApp.setState((s) => ({ toasts: s.toasts.filter((t) => t.action?.run !== undo) }));
});
// After an edit that has changed nothing, the newest step is an earlier one, and the message is not about that.
useApp.subscribe(({ toasts }) => {
  if (idle === newestStep() && toasts.some((t) => t.action?.run === undo)) useApp.setState({ toasts: toasts.map(({ action, ...rest }) => (action && action.run !== undo ? { ...rest, action } : rest)) });
});

/** Undoes steps, on whatever timeline they were made, until this entry is the newest one left. Without one, all of them. */
export function undoTo(entryId: number): void {
  finishGesture();
  const { past } = get().history;
  const at = past.findIndex((entry) => entry.id === entryId);
  if (at < 0 && entryId) return;
  for (let i = past.length - 1; i > at; i--) step('undo');
}

/** Takes back everything that was done under this name. False when something else was edited since. */
export function undoGroup(group: string): boolean {
  finishGesture();
  const newest = () => get().history.past.at(-1)?.group === group;
  if (!newest()) return false;
  while (newest()) step('undo');
  return true;
}

export const endCoalescing = (): void => set((s) => ({ history: seal(s.history) }));

// ---------------------------------------------------------------------------------------------------------------------
// Selection

export function select(ids: string[], mode: 'replace' | 'toggle' | 'add' = 'replace', apart = false): void {
  set((s) => {
    if (mode === 'replace') return { selection: ids, apart, focus: null };
    const next = new Set(s.selection);
    for (const id of ids) {
      if (mode === 'toggle' && next.has(id)) next.delete(id);
      else next.add(id);
    }
    return { selection: [...next], apart: apart || s.apart, focus: null };
  });
}

export const setFocus = (focus: Focus): void => set(focus?.type === 'key' ? { focus } : { focus, selection: [], apart: false });

/** Whether what is in focus is still there. */
function isThere(focus: NonNullable<Focus>, seq: Sequence): boolean {
  if (focus.type === 'marker') return seq.markers.some((m) => m.id === focus.id);
  const clip = findClip(seq, focus.clipId)?.clip;
  return focus.type === 'key' ? !!clip?.keyframes[focus.path]?.some((k) => k.t === focus.t) : !!clip?.[focus.where === 'start' ? 'transitionIn' : 'transitionOut'];
}

function tidySelection(): void {
  const { project, selection, focus } = get();
  if (!project || (!selection.length && !focus)) return;
  const seq = activeSequence(project);
  const ids = new Set(allClips(seq).map((c) => c.clip.id));
  const kept = selection.filter((id) => ids.has(id));
  const focusGone = focus && !isThere(focus, seq);
  if (kept.length !== selection.length || focusGone) set({ selection: kept, ...(focusGone ? { focus: null } : {}) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Opening and saving

let rev = 0;
/** The last state of the project that this window and the server both had. */
let saved: Project | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> | null = null;
/** The newest state that any window has saved, as far as this one has heard. */
let newest = 0;
let following: ReturnType<typeof setTimeout> | undefined;

export async function openProject(id: string): Promise<void> {
  await closeProject();
  useApp.setState({ said: [] });
  set({ status: 'loading', error: null, project: null });
  try {
    const opened = await api.openProject(id);
    const steps = await takeSteps(opened.project, opened.rev);
    const project = withOpen(steps ? opened.project : withoutLeftovers(opened.project));
    rev = newest = opened.rev;
    saved = project;
    setJobs(opened.jobs);
    set({ status: 'ready', project, client: opened.client ?? null, history: steps ?? emptyHistory(readLog(opened.project.log)), save: 'saved', transcripts: {}, selection: [], focus: null });
    for (const job of opened.jobs) settleJob(job);
    void loadTranscripts(opened.project);
  } catch (error) {
    set({ status: 'error', error: error as ApiFailure });
  }
}

export async function closeProject(): Promise<void> {
  if (!get().project) return;
  finishGesture();
  clearTimeout(following);
  await saveNow();
  set({ status: 'idle', project: null, client: null, history: emptyHistory(), selection: [], focus: null, transcripts: {} });
}

function scheduleSave(): void {
  if (get().save === 'conflict') return;
  if (get().save !== 'saving') set({ save: 'dirty' });
  clearTimeout(timer);
  timer = setTimeout(() => void saveNow(), 700);
}

export async function saveNow(): Promise<void> {
  // Whatever another window has saved in the meantime is taken over first. One that goes on saving is not waited for.
  for (let tries = 0; tries < 3 && (await saveOnce()) === 'again'; tries++);
}

async function saveOnce(): Promise<'again' | 'done'> {
  clearTimeout(timer);
  await saving;
  const { project, history, save } = get();
  if (!project || project === saved || save === 'conflict') return 'done';
  let next: 'again' | 'done' = 'done';
  saving = (async () => {
    set({ save: 'saving' });
    try {
      ({ rev } = await api.saveProject({ ...project, log: logOf(history) }, rev));
      saved = project;
      // Without it, undo ends with the page, which is no reason to disturb anybody.
      void keepSteps(project, rev, history).catch(() => {});
      set({ save: get().project === project ? 'saved' : 'dirty' });
      if (get().project !== project) scheduleSave();
    } catch (error) {
      const failed = (error as ApiFailure).code === 'conflict' ? await catchUp().then((joined) => (joined ? null : 'conflict'), (e: unknown) => e) : error;
      if (failed === null) next = 'again';
      else if (failed === 'conflict') set({ save: 'conflict' });
      else {
        if ((failed as ApiFailure).code !== 'offline') showError(failed, 'Your project could not be saved.');
        set({ save: 'retrying' });
        timer = setTimeout(() => void saveNow(), 3000);
      }
    } finally {
      saving = null;
    }
  })();
  await saving;
  return next;
}

/** Takes over what another window has saved. False where both have changed the same thing: then a person has to say which of them stays. */
async function catchUp(): Promise<boolean> {
  const id = get().project?.id;
  if (!id) return true;
  const opened = await api.openProject(id);
  // Whoever is in the middle of a drag goes on with what they see.
  if (gesture) await new Promise<void>((resolve) => waiting.push(resolve));
  const { project, history } = get();
  if (project?.id !== id || !saved) return true;
  const both = reunite(saved, project, opened.project);
  if (!both) return false;
  rev = opened.rev;
  newest = Math.max(newest, rev);
  saved = both.own ? opened.project : both.project;
  set({ project: both.project, history: rejoin(history, both.taken, opened.project.log), save: both.own ? 'dirty' : 'saved' });
  tidySelection();
  if (both.own) scheduleSave();
  void loadTranscripts(both.project);
  return true;
}

/** What is done in another window shows up here while nobody works in this one. A window that nobody can see waits until somebody does. */
function follow(): void {
  clearTimeout(following);
  following = setTimeout(() => {
    if (newest <= rev || document.hidden || get().save === 'conflict') return;
    if (saving || gesture) return follow();
    void catchUp().catch(() => {});
  }, 400);
}

/** Settles a conflict: either keep what this window has, or load what the other window saved. */
export async function resolveConflict(keep: 'mine' | 'theirs'): Promise<void> {
  const mine = getProject();
  const opened = await api.openProject(mine.id);
  rev = newest = opened.rev;
  if (keep === 'mine') {
    saved = opened.project;
    set({ save: 'dirty' });
    await saveNow();
  } else {
    saved = opened.project;
    set({ project: opened.project, history: emptyHistory(readLog(opened.project.log)), save: 'saved', selection: [], focus: null });
    void loadTranscripts(opened.project);
  }
}

export const unsaved = (): boolean => get().project !== null && get().project !== saved;

window.addEventListener('beforeunload', (event) => {
  if (unsaved()) {
    void saveNow();
    event.preventDefault();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void saveNow();
  else follow();
});

// ---------------------------------------------------------------------------------------------------------------------
// News from the server

/** The answer to an upload or an order can be slower than the news of what has become of the file since. Then the news counts. */
function asHeard(asset: Asset): Asset {
  const known = get().project?.assets[asset.id];
  return known && asset.status === 'processing' && (known.status === 'ready' || known.status === 'error') ? { ...asset, ...known } : asset;
}

export const importAssets = (assets: Asset[], bins: Bin[]): void => {
  if (assets.length || bins.length) system('add_assets', { assets: assets.map(asHeard), bins });
};

/** For a file that was called off before there was anything of it. */
export const dropUnmade = (assetId: string): void => system('drop_unmade_asset', { assetId });

const MINE = new Set<string>(EDITABLE_ASSET_FIELDS);

/** What the server knows about a file wins. Names, tags and folders belong to this window. */
export function mergeAsset(asset: Asset, bins: Bin[] = []): void {
  const current = get().project?.assets[asset.id];
  if (!current) {
    if (!get().history.past.some((entry) => entry.inverse.some((p) => p.path[0] === 'assets' && p.path[1] === asset.id))) importAssets([asset], bins);
    return;
  }
  // A fact that is gone, such as an old error, is missing from the news instead of being empty.
  const news: Record<string, unknown> = { ...Object.fromEntries(Object.keys(current).map((key) => [key, undefined])), ...asset };
  const fields = Object.fromEntries(Object.entries(news).filter(([key, value]) => !MINE.has(key) && (current as unknown as Record<string, unknown>)[key] !== value));
  if (Object.keys(fields).length) system('patch_asset', { assetId: asset.id, fields });
  // Words from a file can be there before the waveform is.
  if (asset.files.peaks !== current.files.peaks && get().transcripts[asset.id]) void fetchTranscript(asset.id).catch(() => {});
}

/** Puts the result of a finished generation into the clips that were waiting for it. */
export function settleJob(job: Job): void {
  const { project } = get();
  if (!project || job.projectId !== project.id || job.kind !== 'generate' || job.status === 'queued' || job.status === 'running') return;
  const assetId = job.status === 'done' ? (job.assetId ?? null) : null;
  const clips = Object.values(project.sequences).some((seq) => seq.tracks.some((t) => t.clips.some((c) => c.pendingJobId === job.id)));
  const ideas = assetId !== null && [...project.ad.hooks, ...project.ad.scripts.flatMap((s) => s.beats)].some((idea) => idea.jobId === job.id);
  if (!clips && !ideas) return;
  if (gesture) return void waiting.push(() => settleJob(job));
  system('resolve_job', { jobId: job.id, assetId });
  // When one of several versions could not be made, its place waits for another one now, and that can be there already.
  if (assetId === null) for (const other of Object.values(useApp.getState().jobs)) if (other.id !== job.id) settleJob(other);
}

/** The transcript with what is heard between its words, and with words that begin where they are heard to. Without a waveform a laugh cannot be told from a pause. */
async function listened(transcript: Transcript, waveform: string | undefined): Promise<Transcript> {
  const peaks = waveform ? await loadPeaks(waveform).catch(() => null) : null;
  if (!peaks) return transcript;
  const words = ownTimes(transcript.words, peaks);
  return { ...transcript, ...ownSounds(words, reactionsIn(words, peaks)) };
}

const wordsOf = ({ words }: Transcript): string => words.map((w) => w.text).join(' ');

export async function fetchTranscript(assetId: string): Promise<Transcript> {
  const { id } = getProject();
  const transcript = await listened(await api.transcript(id, assetId), get().project?.assets[assetId]?.files.peaks);
  if (get().project?.id !== id) return transcript;
  const before = get().transcripts[assetId];
  set((s) => ({ transcripts: { ...s.transcripts, [assetId]: transcript } }));
  if (before && wordsOf(before) !== wordsOf(transcript)) {
    const numbers = newNumbers(getProject(), assetId, before.words, transcript.words);
    system('recount_words', { assetId, before: before.words });
    set((s) => ({ history: renumberedSteps(s.history, assetId, numbers) }));
  }
  const speaks = transcript.words.length > 0;
  if (get().project?.assets[assetId]?.hasTranscript !== speaks) system('patch_asset', { assetId, fields: { hasTranscript: speaks } });
  return transcript;
}

const FIXES_AT_ONCE = 200;

/** The way back to the words that these recordings had `then`, for a message that says they got others. That is no edit, so undo does not reach it. */
export function oldWords(assetIds: string[], { project, transcripts }: Pick<ProjectState, 'project' | 'transcripts'>): { label: string; run: () => void } | undefined {
  const old = assetIds.flatMap((id) => transcripts[id] ?? []);
  if (!project || !old.length) return undefined;
  const { id, fixes } = project;
  const putBack = async (transcript: Transcript) => {
    const { assetId } = transcript;
    await api.saveTranscript(id, assetId, transcript);
    if (get().project?.id !== id) return;
    await fetchTranscript(assetId);
    // Corrections that did not find their word among the others are missing now.
    const lost = Object.entries(fixes).filter(([ref, text]) => ref.startsWith(`${assetId}:`) && get().project?.fixes[ref] !== text);
    for (let i = 0; i < lost.length; i += FIXES_AT_ONCE) system('fix_words', { words: lost.slice(i, i + FIXES_AT_ONCE).map(([ref, text]) => ({ assetId, index: Number(ref.slice(assetId.length + 1)), text })) });
  };
  return { label: 'Put the old words back', run: () => void Promise.all(old.map(putBack)).then(() => toast('The old words are back.', { tone: 'ok' }), showError) };
}

async function loadTranscripts(project: Project): Promise<void> {
  for (const asset of Object.values(project.assets)) {
    if (wasHeard(asset) && get().project?.id === project.id && !get().transcripts[asset.id]) await fetchTranscript(asset.id).catch(() => null);
  }
}

/** With another client it may have another brand kit and product, and its undo steps lead back to those of the one before, so it is opened anew. */
async function belongsTo({ id }: Project, client: Client | null): Promise<void> {
  const same = client?.id === get().client?.id;
  set({ client });
  if (same) return;
  await saveNow();
  if (get().project?.id === id && !unsaved()) await openProject(id);
}

onServerEvent((event) => {
  const { project } = get();
  if (!project) return;
  if (event.type === 'clients' && (event.projectId ? event.projectId === project.id : event.client && event.client.id === get().client?.id)) void belongsTo(project, event.client ?? null);
  else if (event.type === 'asset' && event.projectId === project.id) mergeAsset(event.asset, event.bins);
  else if (event.type === 'job') settleJob(event.job);
  else if (event.type === 'saved' && event.projectId === project.id && event.rev > newest) {
    newest = event.rev;
    follow();
  }
  else if (event.type === 'transcript' && event.projectId === project.id) void fetchTranscript(event.assetId).catch(showError);
});

/** After the connection was lost, catch up on whatever was missed. */
export async function resync(): Promise<void> {
  const { project } = get();
  if (!project) return;
  const opened = await api.openProject(project.id);
  set({ client: opened.client ?? null });
  setJobs(opened.jobs);
  importAssets([], Object.values(opened.project.bins).filter((bin) => !project.bins[bin.id]));
  for (const asset of Object.values(opened.project.assets)) mergeAsset(asset);
  for (const job of opened.jobs) settleJob(job);
  newest = Math.max(newest, opened.rev);
  if (get().save === 'retrying') await saveNow();
  else follow();
}
