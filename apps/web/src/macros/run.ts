/**
 * Doing it again on what is selected now: the last edit, or a macro. It is tried on a copy of the project first. When something does not suit a
 * clip, a window says so before anything changes; otherwise the copy takes the place of the project, as one step to undo.
 */
import { allClips, findClip, needsClips, rehearse, repeatable, REPEATS, type Rehearsal, type SavedStep, type ShelfItem } from '@cutroom/core';
import { create } from 'zustand';
import { targets } from '../editor/actions';
import { oneOfEach } from '../editor/pairs';
import { shownKey } from '../keys/store';
import { plural } from '../lib/format';
import { printCombo } from '../lib/shortcuts';
import { fetchContent } from '../shelf/actions';
import { readShelf, useShelfStore } from '../shelf/store';
import { showError, toast } from '../state/app';
import { perProject } from '../state/perProject';
import { finishGesture, getProject, getSequence, select, takeOver, useProjectStore } from '../state/project';
import { currentSeconds } from '../state/transport';
import { actionFor, onNumber, type Macro } from './keys';

export interface Plan {
  /** What it is called in messages and in the history. */
  title: string;
  steps: SavedStep[];
  clipIds: string[];
  /** Where something new goes, in seconds. Not given: as long after the start of each clip as it was then. */
  playhead?: number;
}
export type Window = { type: 'problems'; plan: Plan; tried: Rehearsal } | { type: 'make' } | { type: 'all' };
export const useMacroWindow = create<{ open: Window | null }>(() => ({ open: null }));
export const openMacroWindow = (open: Window): void => useMacroWindow.setState({ open });
export const closeMacroWindow = (): void => useMacroWindow.setState({ open: null });
perProject(useMacroWindow);

/** How many clips somebody sees in these: a picture and its linked sound are one. */
export function countClips(clipIds: readonly string[]): number {
  const seq = getSequence();
  return oneOfEach(getProject(), clipIds.flatMap((id) => findClip(seq, id)?.clip ?? [])).length;
}

/** `anyway`: the person has read what does not work, and wants the rest. */
export function carryOut(plan: Plan, anyway = false): void {
  finishGesture();
  const { title, steps, clipIds, playhead } = plan;
  const tried = rehearse(getProject(), steps, clipIds, { transcripts: useProjectStore.getState().transcripts }, playhead);
  const { problems, made, notes } = tried;
  if (problems.length && !made.length && new Set(problems.map((p) => p.why)).size === 1) return void toast(`Cannot be done here: ${title}.`, { detail: problems[0]!.why });
  if (problems.length && !anyway) return openMacroWindow({ type: 'problems', plan, tried });
  if (!tried.patches.length) return void toast('Nothing has changed.', { detail: `It is there already: ${title}.` });
  const known = new Set(allClips(getSequence()).map(({ clip }) => clip.id));
  const count = needsClips(steps, playhead) ? countClips(clipIds) : 0;
  takeOver(title, tried);
  toast(`Done${problems.length ? ' as far as possible' : count ? ` on ${plural(count, 'clip')}` : ''}: ${title}.`, { tone: 'ok', life: 3000, ...(notes[0] ? { detail: notes[0] } : {}) });
  // What was only added is what somebody wants to go on with.
  const added = allClips(getSequence()).flatMap(({ clip }) => (known.has(clip.id) ? [] : [clip.id]));
  if (added.length && steps.every((step) => REPEATS.get(step.name) === 'moment' && step.name !== 'split_clip')) select(added);
}

const NOTHING = 'Nothing has been changed yet.';
const sayNowhere = (title: string): void => void toast('Select the clips it should be done on first.', { detail: `Or put the playhead on one. This would do: ${title}.` });

/** The last edit with its steps, or why it only belongs where it was made. */
function lastEdit(): { title: string; steps: SavedStep[] } | { title?: string; why: string } {
  const last = useProjectStore.getState().history.past.at(-1);
  return last ? { title: last.title, ...repeatable(last) } : { why: NOTHING };
}

/** Undefined when the last edit can be done again now. */
export function whyNotAgain(): string | undefined {
  const last = lastEdit();
  if ('why' in last) return last.title ? `The last edit was: ${last.title}. ${last.why}` : last.why;
  return needsClips(last.steps, 0) && !targets().length ? 'Select a clip first, or put the playhead on one.' : undefined;
}

export function doAgain(): void {
  finishGesture();
  const last = lastEdit();
  if ('why' in last) return void toast(last.title ? `Cannot be done again: ${last.title}.` : last.why, { detail: last.title ? last.why : 'Change a clip and select others. This does the same to them.' });
  const [clipIds, playhead] = [targets(), currentSeconds()];
  if (needsClips(last.steps, playhead) && !clipIds.length) return sayNowhere(last.title);
  carryOut({ ...last, clipIds, playhead });
}

/** On the selected clips, or on the one under the playhead. */
export async function runMacro(macro: Macro, clipIds = targets()): Promise<void> {
  try {
    const content = await fetchContent(macro);
    if (!content) return;
    const title = `Macro "${macro.name}"`;
    if (needsClips(content.steps, 0) && !clipIds.length) return sayNowhere(title);
    carryOut({ title, steps: content.steps, clipIds, ...(clipIds.length ? {} : { playhead: currentSeconds() }) });
  } catch (error) {
    showError(error);
  }
}

const isMacro = (item: ShelfItem): item is Macro => item.kind === 'macro';
/** What the shelf has for this project, as far as it has been read. */
export const macrosHere = (): Macro[] => (useShelfStore.getState().items ?? []).filter(isMacro);

export async function runNumber(number: number): Promise<void> {
  try {
    if (!useShelfStore.getState().items) await readShelf();
    const macro = onNumber(macrosHere(), number);
    if (macro) return await runMacro(macro);
    const key = shownKey(actionFor(number));
    toast(`There is no macro on ${key ? printCombo(key) : `key ${number}`} yet.`, { detail: 'Make one from your last steps, or give this key to one you have.', action: { label: 'Show macros', run: () => openMacroWindow({ type: 'all' }) } });
  } catch (error) {
    showError(error);
  }
}
