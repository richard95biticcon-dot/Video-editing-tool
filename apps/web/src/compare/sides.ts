/** The two timelines of a comparison: which belong together, where a moment of one is in the other, and what sets them apart in words. */
import { atRate, clockTime, compareTimelines, footprintOf, placesIn, sequenceDuration, type Compared, type Comparison, type Difference, type DifferenceKind, type Place, type Project, type Sequence } from '@cutroom/core';
import { plural } from '../lib/format';

/** `now` is the open timeline. `then` is what it is compared with. */
export type Side = 'then' | 'now';
export const otherSide = (side: Side): Side => (side === 'then' ? 'now' : 'then');

const originOf = (seq: Sequence | undefined): string | undefined => seq?.madeFrom ?? seq?.variant?.parentId;

/** The open timeline in an earlier version. When it did not exist yet: the one it was copied from, or else the one that was open. */
export function timelineIn(then: Pick<Project, 'sequences' | 'activeSequenceId'>, now: Pick<Project, 'sequences'>, seq: Sequence): string {
  const seen = new Set<string>();
  for (let id: string | undefined = seq.id; id && !seen.has(id); id = originOf(now.sequences[id])) {
    if (then.sequences[id]) return id;
    seen.add(id);
  }
  return then.activeSequenceId;
}

/** The other timelines of the project, those that were made from one another first. */
export function othersOf({ sequences }: Pick<Project, 'sequences'>, seq: Sequence): Sequence[] {
  const from = originOf(seq);
  const distance = (s: Sequence) => (s.id === from ? 0 : originOf(s) === seq.id ? 1 : from && originOf(s) === from ? 2 : 3);
  return Object.values(sequences).filter((s) => s.id !== seq.id && !s.scene).sort((a, b) => distance(a) - distance(b));
}

export interface Pair {
  comparison: Comparison;
  /** What a difference is taken back from. */
  back: Compared['then'];
  /** One of them came from another program, and only what its file can hold was compared. */
  returned: boolean;
  /** The earlier timeline at the frame rate of the open one, so that a frame lasts as long on both sides. */
  then: Sequence;
  /** Where a frame of one side is on the other. */
  places: Record<Side, (frame: number) => Place>;
}

/** Behind the end there is nothing to see, so it rests on the last picture. */
const within = (place: (frame: number) => Place, seq: Sequence) => {
  const last = Math.max(0, sequenceDuration(seq) - 1);
  return (frame: number): Place => {
    const found = place(frame);
    return found.at <= last ? found : { at: last, gone: true };
  };
};

/** `from` is the project that `earlier` is in, when it is not the one of today. */
export function pairOf(earlier: Sequence, now: Sequence, project: Project, from: Project = project): Pair {
  const { comparison, then: back, now: { seq: is }, returned } = compareTimelines(earlier, now, project, from);
  const was = atRate(back.seq, now.fps);
  const before = new Map([...comparison.became].flatMap(([a, b]) => b.map((id): [string, string[]] => [id, [a]])));
  const places = { then: within(placesIn(footprintOf(was), is, comparison.became), is), now: within(placesIn(footprintOf(is), was, before), was) };
  return { comparison, back, returned, then: atRate(earlier, now.fps), places };
}

/** The side that has more of a difference, where it begins there, and a moment inside of it at which nothing is just coming in. */
export function spotOf({ then, now }: Difference, fps: number): { side: Side; from: number; rest: number } {
  const side = then.duration > now.duration ? 'then' : 'now';
  const { at, duration } = side === 'then' ? then : now;
  return { side, from: at, rest: at + Math.min(Math.floor(duration / 2), Math.round(fps)) };
}

export const KINDS = [
  { value: 'cut', label: 'Cut', kinds: ['new', 'gone', 'moved', 'trimmed', 'swapped'] },
  { value: 'words', label: 'Words', kinds: ['words'] },
  { value: 'look', label: 'Look', kinds: ['look', 'track', 'frame'] },
  { value: 'sound', label: 'Sound', kinds: ['sound'] },
] as const satisfies readonly { value: string; label: string; kinds: readonly DifferenceKind[] }[];
export type Kind = (typeof KINDS)[number]['value'];
export const kindOf = ({ kind }: Difference): Kind => KINDS.find(({ kinds }) => (kinds as readonly DifferenceKind[]).includes(kind))!.value;

/** `other` is the name of the other timeline when it is not an earlier state of this one. */
export function lengthsOf({ length: { then, now } }: Comparison, other?: string): string {
  if (clockTime(then) === clockTime(now)) return `Both are ${clockTime(now)} long.`;
  return `It is ${clockTime(now)} long${other ? `, "${other}" ${clockTime(then)}` : ` and was ${clockTime(then)}`}.`;
}
/** What a list leaves out when one of the two came from another program. */
export const leftOutOf = (cameIn: string, other: string): string => `"${cameIn}" came from another program. What its file cannot hold of "${other}" is not listed, because nobody changed it.`;
export const carriedIn = ({ carried }: Comparison): string => (carried ? `${plural(carried, 'more clip')} only moved along.` : '');
