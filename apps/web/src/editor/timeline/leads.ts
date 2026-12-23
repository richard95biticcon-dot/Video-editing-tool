/** Picture and sound that do not change at the same moment: J and L cuts from the menu of a clip, and a sound that has come out of step with its picture. */
import { findClip, framesToSeconds, outOfStep, secondsToFrames, type Clip, type Sequence, type Track } from '@cutroom/core';
import { plural } from '../../lib/format';
import { getProject, getSequence, run, runTogether } from '../../state/project';
import type { MenuEntry } from '../../ui';
import { edgeOf, joined } from '../panels/transitions/cuts';
import { canPart, leadAt } from '../trim/cut';

/** Seconds. Long enough to notice who speaks next, and most shots have that much to spare. */
const LEAD = 0.5;

/** At both ends of a clip. What it was clicked on moves, the picture or the sound, and the other one stays. */
export function leadEntries(clip: Clip, track: Track): MenuEntry[] {
  const [project, seq] = [getProject(), getSequence()];
  const { index } = findClip(seq, clip.id)!;
  const usual = secondsToFrames(LEAD, seq.fps);
  const ends = [
    { where: 'start', label: 'J cut (heard before it is seen)', wanted: usual, why: 'No clip touches the start of this one.' },
    { where: 'end', label: 'L cut (still heard over the next shot)', wanted: -usual, why: 'No clip touches the end of this one.' },
  ] as const;
  return ends.flatMap(({ where, label, wanted, why }): MenuEntry[] => {
    const cut = edgeOf(track, index, where);
    if (!canPart(project, cut)) return [];
    const lead = leadAt(project, cut);
    const on = lead * wanted > 0;
    const by = ((on ? 0 : wanted) - lead) * (track.kind === 'audio' ? -1 : 1);
    return [{ label, checked: on, disabled: !joined(cut), why, run: () => void run('roll_edit', { clipId: cut.after!.id, by: framesToSeconds(by, seq.fps), alone: true }) }];
  });
}

const known = new WeakMap<Sequence, ReadonlyMap<string, number>>();
/** How far sounds are from their pictures. Worked out once for every state of the timeline, because each sound on it asks. */
export function stepsOf(seq: Sequence): ReadonlyMap<string, number> {
  const steps = known.get(seq) ?? outOfStep(seq);
  known.set(seq, steps);
  return steps;
}

export const sayStep = (frames: number): string => `Heard ${plural(Math.abs(frames), 'frame')} ${frames > 0 ? 'later' : 'sooner'} than its picture. Click to bring it back into step.`;

/** For sounds that somebody moved without their picture. */
export function bringIntoStep(sounds: readonly Clip[]): void {
  const seq = getSequence();
  runTogether('Back into step', (options) => {
    for (const { id } of sounds) run('move_clips', { clipIds: [id], by: framesToSeconds(-stepsOf(seq).get(id)!, seq.fps), alone: true }, options);
  });
}

export function stepEntries(sounds: readonly Clip[]): MenuEntry[] {
  const steps = stepsOf(getSequence());
  const moved = sounds.filter((c) => steps.has(c.id));
  return moved.length ? [{ label: 'Bring the sound back into step', run: () => bringIntoStep(moved) }] : [];
}
