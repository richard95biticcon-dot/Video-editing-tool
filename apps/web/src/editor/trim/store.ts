/** The cut that is open for trimming, and what is trimmed with the mouse or a key without opening it. */
import { findClip, framesToSeconds, type Clip } from '@cutroom/core';
import { create } from 'zustand';
import { toast } from '../../state/app';
import { onOtherPlace } from '../../state/perProject';
import { getProject, getSequence, run, select, useProjectStore } from '../../state/project';
import { currentFrame, getPlayer, pause, seek, useTransport } from '../../state/transport';
import { useView } from '../../state/view';
import { pickedWith } from '../pairs';
import { playCut } from '../panels/transitions/apply';
import type { Cut } from '../panels/transitions/cuts';
import { sinceChosen } from '../panels/transitions/store';
import { courseOf, cutAt, cutMeant, leadAt, neighbour, pairsOf, sidesOf, trimEdit, type Course, type Place, type Side, type Subject } from './cut';

/** What is trimmed, with its clips as they were when that began. */
export interface Session<S extends Subject = Subject> {
  subject: S;
  then: ReadonlyMap<string, Clip>;
}
export type OfCut = Extract<Subject, { kind: 'cut' }>;

interface TrimState {
  open: Session<OfCut> | null;
  /** Dragged on the timeline, or slipped with a key a moment ago. */
  passing: Session | null;
  /** The full picture around the cut, or a clip that runs on until somebody stops it. */
  playing: 'around' | 'before' | 'after' | null;
  /** How far the cut would move if it were put where that clip is now. */
  by: number;
}

const CLOSED: TrimState = { open: null, passing: null, playing: null, by: 0 };
export const useTrim = create<TrimState>(() => CLOSED);
const get = useTrim.getState;
const set = useTrim.setState;

export const trimming = (): boolean => get().open !== null;

/** Whether later clips follow at an open end, as when it is dragged. */
const following = (): boolean => useView.getState().rippleTrim;

const begin = <S extends Subject>(subject: S): Session<S> => ({ subject, then: new Map(pairsOf(getSequence(), subject).flat().flatMap(({ clip }) => (clip ? [[clip.id, clip] as const] : []))) });

const openCut = (): Cut | null => {
  const { open } = get();
  return open && useProjectStore.getState().project ? cutAt(getSequence(), open.subject) : null;
};
const isAbout = (cut: Cut, selection: readonly string[]): boolean => selection.some((id) => id === cut.before?.id || id === cut.after?.id);

/** Shows both pictures of a cut in the preview, and the keys work on it from now on. */
export function openTrim(place: Place, side?: Side): void {
  const cut = cutAt(getSequence(), place);
  if (!cut) return;
  leave();
  pause();
  const sides = sidesOf(getProject(), cut);
  const { selection } = useProjectStore.getState();
  select(isAbout(cut, selection) ? selection : pickedWith(getProject(), findClip(getSequence(), cut.clipId)!.clip).ids);
  seek(cut.at);
  set({ ...CLOSED, open: begin({ kind: 'cut', clipId: cut.clipId, where: cut.where, side: side && sides.includes(side) ? side : sides[0]! }) });
}

/** The cut at hand: of what is selected, else the one nearest to the playhead. */
export function openNearest(): void {
  const { focus, selection } = useProjectStore.getState();
  const cut = cutMeant(getSequence(), focus, selection, currentFrame(), sinceChosen());
  if (cut) openTrim(cut);
  else toast('There is no cut to trim yet.', { detail: 'Put a clip on the timeline first.' });
}

export function closeTrim(): void {
  leave();
  if (get().open) set({ open: null });
}

export function setSide(side: Side): void {
  leave();
  const { open } = get();
  if (open) set({ open: { ...open, subject: { ...open.subject, side } } });
}

export function nextSide(): void {
  const cut = openCut();
  if (!cut) return;
  const sides = sidesOf(getProject(), cut);
  setSide(sides[(sides.indexOf(get().open!.subject.side) + 1) % sides.length]!);
}

export function stepCut(step: 1 | -1): void {
  const { open } = get();
  const next = open && neighbour(getSequence(), open.subject, step);
  if (next) openTrim(next, open.subject.side);
  else toast(step > 0 ? 'This is the last cut on this track.' : 'This is the first cut on this track.');
}

/** Moves the cut. What is pressed one after the other is one step to undo. */
export function trimBy(frames: number): void {
  if (course) putHere();
  const cut = openCut();
  if (!cut) return;
  const { side } = get().open!.subject;
  const { name, input } = trimEdit(cut, side, frames, getSequence().fps, following());
  run(name, input as never, { coalesce: `trim ${cut.clipId} ${cut.where} ${side}` });
}

/** Takes a J or an L cut back: picture and sound change at the same moment again. */
export function bringTogether(): void {
  if (course) putHere();
  const cut = openCut();
  const lead = cut ? leadAt(getProject(), cut) : 0;
  if (cut && lead) run('roll_edit', { clipId: cut.after!.id, by: framesToSeconds(cut.track.kind === 'audio' ? lead : -lead, getSequence().fps), alone: true });
}

// ---------------------------------------------------------------------------------------------------------------------
// Playing

let course: Course | null = null;
let looped = false;

/** Ends the playing without changing anything. */
function leave(): void {
  if (!get().playing) return;
  const player = getPlayer();
  const looking = course !== null;
  course = null;
  set({ playing: null, by: 0 });
  pause();
  player?.setRate(1);
  if (looking) {
    player?.setLoop(looped);
    player?.load(getProject(), getSequence().id);
  }
  const cut = openCut();
  if (cut) seek(cut.at);
}

/** The full picture from a little before the cut to a little after it. Pressed again it ends. */
export function watchCut(): void {
  if (course) return putHere();
  if (get().playing) return leave();
  const cut = openCut();
  if (!cut) return;
  set({ playing: 'around' });
  playCut(cut, 1.5);
}

/** J and L: a clip runs on beyond the cut, faster with every press. */
export function runOn(direction: 1 | -1): void {
  const player = getPlayer();
  if (!player) return;
  if (course) {
    const { rate } = useTransport.getState();
    player.setRate(Math.sign(rate) === direction ? Math.min(8, Math.abs(rate) * 2) * direction : direction);
    return;
  }
  leave();
  const { open } = get();
  if (!open) return;
  course = courseOf(getProject(), open.subject, open.subject.side, direction, following());
  if (!course) {
    toast(direction > 0 ? 'The clip has nothing more after this cut.' : 'The clip has nothing more before this cut.', { detail: 'Its file ends here.' });
    return;
  }
  const { project, from, last, runs, by } = course;
  looped = useTransport.getState().loop;
  set({ playing: runs, by: by(from) });
  player.setLoop(false);
  player.load(project, getSequence().id);
  player.setRate(direction);
  player.play({ from, to: last + 1 });
}

/** K: puts the cut where the clip is now. */
export function putHere(): void {
  const { by } = get();
  const looking = course !== null;
  leave();
  if (looking && by) trimBy(by);
}

/** Somebody pressed pause, or there is nothing left to play. */
function stopped(): void {
  if (!course) return leave();
  const { frame } = useTransport.getState();
  if (frame > course.first && frame < course.last) return putHere();
  leave();
  toast('The clip ran out before you stopped it, so the cut stayed where it was.');
}

useTransport.subscribe((now, before) => {
  const { open, playing } = get();
  if (!open) return;
  if (!playing) {
    // Whoever plays the video or goes somewhere else in it wants to see the picture there.
    if (now.playing ? !before.playing : now.frame !== before.frame && now.frame !== openCut()?.at) closeTrim();
    return;
  }
  if (course && now.frame !== before.frame) set({ by: course.by(Math.min(course.last, Math.max(course.first, now.frame))) });
  // The player is in the middle of stopping here and would take up the old place again.
  if ((before.playing && !now.playing) || (course && now.rate < 0 && now.frame < course.first)) queueMicrotask(stopped);
});

// ---------------------------------------------------------------------------------------------------------------------
// Without opening a cut

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shows the pictures of a drag until `endPassing`. After a key they stay for a moment. */
export function showPassing(subject: Subject, briefly = false): void {
  clearTimeout(timer);
  const { passing } = get();
  const same = briefly && passing?.subject.kind === subject.kind && passing.subject.clipId === subject.clipId;
  if (!same) set({ passing: begin(subject) });
  if (briefly) timer = setTimeout(endPassing, 1600);
}

export function endPassing(): void {
  clearTimeout(timer);
  set({ passing: null });
  const cut = openCut();
  if (cut) seek(cut.at);
}

// ---------------------------------------------------------------------------------------------------------------------

useProjectStore.subscribe((now, before) => {
  if (!get().open || (now.project === before.project && now.selection === before.selection && now.focus === before.focus)) return;
  // What is played is made from the project as it was.
  if (course && now.project !== before.project) leave();
  const cut = now.project?.activeSequenceId === before.project?.activeSequenceId ? openCut() : null;
  if (!cut || now.focus || (now.selection !== before.selection && !isAbout(cut, now.selection))) closeTrim();
  // Undo moves the cut too.
  else if (!get().playing && !get().passing && cut.at !== currentFrame()) seek(cut.at);
});
onOtherPlace(() => {
  course = null;
  clearTimeout(timer);
  set(CLOSED);
});
