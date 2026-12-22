/** Joins the faces that were found in single frames into somebody who is there for a while. */
import { mergeRanges, type Range } from './transcripts';
import type { FaceBox, FaceTrack } from './types';

/**
 * One person for as long as the film shows them without a cut. Nobody is recognised: after a cut, or after a longer time out
 * of sight, the same person is somebody new.
 */
export interface Appearance {
  /** Every moment the face was found, in seconds of the file. */
  seen: { t: number; box: FaceBox }[];
}

/** Looking away or a passing hand hides a face for this many seconds without making it another one. */
const AWAY = 1;
/** How far a face goes between two looks, in widths of the face. */
const STEP = 1.1;

/** How badly a face fits to somebody seen before, or Infinity when it cannot be them. */
function mismatch(person: Appearance, box: FaceBox, missed: number): number {
  const { box: last } = person.seen[person.seen.length - 1]!;
  const before = person.seen[person.seen.length - 2]?.box ?? last;
  const size = Math.sqrt((last.w * last.h + box.w * box.h) / 2);
  // Either still there, or gone on the way it was going.
  const away = Math.min(Math.hypot(box.x - last.x, box.y - last.y), Math.hypot(box.x - 2 * last.x + before.x, box.y - 2 * last.y + before.y)) / size;
  const grew = Math.abs(Math.log2(Math.sqrt((box.w * box.h) / (last.w * last.h))));
  return away > STEP * (1 + missed * 0.3) || grew > 1 ? Infinity : away + grew;
}

/** Everybody who is seen in these parts of a file, the largest faces first. `cuts` are the moments at which another shot begins. */
export function appearances({ interval, samples }: FaceTrack, parts: readonly Range[], cuts: readonly number[] = []): Appearance[] {
  const out: Appearance[] = [];
  for (const { start, end } of mergeRanges(parts.map((r) => ({ ...r })))) {
    let here: Appearance[] = [];
    // One look earlier and later, because a face that comes in between two looks is only found by the second.
    for (let i = Math.max(0, Math.floor(start / interval)); i <= Math.min(samples.length - 1, Math.ceil(end / interval)); i++) {
      const t = i * interval;
      if (cuts.some((cut) => cut > t - interval && cut <= t)) here = [];
      here = here.filter((p) => t - p.seen[p.seen.length - 1]!.t <= AWAY + interval / 2);
      const pairs = here.flatMap((person) => {
        const missed = Math.round((t - person.seen[person.seen.length - 1]!.t) / interval) - 1;
        return samples[i]!.map((box) => ({ person, box, cost: mismatch(person, box, missed) }));
      });
      const taken = new Set<unknown>();
      for (const { person, box, cost } of pairs.sort((a, b) => a.cost - b.cost)) {
        if (cost === Infinity || taken.has(person) || taken.has(box)) continue;
        taken.add(person).add(box);
        person.seen.push({ t, box });
      }
      for (const box of samples[i]!) {
        if (taken.has(box)) continue;
        const person = { seen: [{ t, box }] };
        here.push(person);
        out.push(person);
      }
    }
  }
  return out.sort((a, b) => presence(b) - presence(a));
}

/** How much of the picture somebody takes up over time. */
const presence = ({ seen }: Appearance): number => seen.reduce((sum, { box }) => sum + box.w * box.h, 0);

/** The moment at which a face is seen best, for showing who is meant. */
export const bestLook = ({ seen }: Appearance): { t: number; box: FaceBox } => seen.reduce((best, now) => (now.box.w * now.box.h > best.box.w * best.box.h * 1.1 ? now : best));

/**
 * Groups people who are never there at the same time, so that one blur can hide one after the other: as few groups as there
 * are faces at once. `room` seconds stay free between two of a group. Gives places in the list.
 */
export function takingTurns(people: readonly Appearance[], room: number): number[][] {
  const groups: { free: number; members: number[] }[] = [];
  const order = people.map(({ seen }, i) => ({ i, start: seen[0]!.t, end: seen[seen.length - 1]!.t })).sort((a, b) => a.start - b.start);
  for (const { i, start, end } of order) {
    const group = groups.find((g) => g.free <= start) ?? groups[groups.push({ free: 0, members: [] }) - 1]!;
    group.members.push(i);
    group.free = end + room;
  }
  return groups.map((g) => g.members);
}
