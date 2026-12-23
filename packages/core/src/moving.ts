/**
 * Keeps in the frame what moves in a film: a tram, a boat, a dog, somebody seen from behind. It is for frames that show only a part of the picture, and
 * for films in which no face says what matters. Where it is was measured on the server (`worth.along`).
 */
import { centreOn, coverOverflow } from './reframe';
import { sourceTimeAt } from './timeline';
import type { Asset, Clip, Sequence } from './types';

/** It has to be seen for this share of a shot. Something that only flits through is not what the shot is about. */
const OFTEN = 0.5;
/** Shares of the picture: how far it may be from a straight way. What jumps to and fro was several things. */
const ASTRAY = 0.08;
/** Shares of the frame that it has to cover before the camera goes along. Less, and it simply crosses the frame. */
const FAR = 0.5;
/** Seconds before and after a clip that count as well when it stands still in the clip itself. */
const NEAR = 3;
/** Sightings that are compared with each other. More would only take longer. */
const ENOUGH = 60;

export interface Way {
  axis: 'x' | 'y';
  /** Where the picture lies at the beginning and at the end of the clip, as `transform` has it. The same when the camera stands still. */
  from: number;
  to: number;
}

const middle = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1]!;

/** Where it is at a second of the film, as a share of the picture, if it goes one straight way between these two. */
function straight({ step, along = [] }: NonNullable<Asset['worth']>, start: number, end: number): ((seconds: number) => number) | null {
  const first = Math.max(0, Math.floor(start / step));
  const steps = along.slice(first, Math.max(first + 2, Math.ceil(end / step)));
  const seen = steps.flatMap((at, i) => (at === null ? [] : [{ t: (first + i + 0.5) * step, at: at / 100 }]));
  if (seen.length < Math.max(2, OFTEN * steps.length)) return null;
  const some = seen.filter((_, i) => i % Math.ceil(seen.length / ENOUGH) === 0);
  // The middle one of all ways from one sighting to another: a few that were wrong do not turn it.
  const pace = middle(some.flatMap((a, i) => some.slice(i + 1).map((b) => (b.at - a.at) / (b.t - a.t))));
  const begin = middle(some.map(({ t, at }) => at - pace * t));
  return middle(some.map(({ t, at }) => Math.abs(at - begin - pace * t))) > ASTRAY ? null : (t) => begin + pace * t;
}

/** How the picture has to lie, or null when nothing is cut off, or nobody knows what matters. One straight move at the most, as somebody would film it. */
export function wayOfWhatMoves(clip: Clip, asset: Pick<Asset, 'width' | 'height' | 'worth' | 'scenes'>, seq: Pick<Sequence, 'width' | 'height' | 'fps'>, zoom = 1): Way | null {
  const { worth, width, height, scenes = [] } = asset;
  const axis = width >= height ? 'x' : 'y';
  const overflow = coverOverflow(asset, seq, zoom)[axis];
  if (!worth?.along?.length || overflow < 1.02) return null;
  const [first, last] = [sourceTimeAt(clip, 0, seq.fps), sourceTimeAt(clip, clip.duration - 1, seq.fps)];
  const [start, end] = [Math.min(first, last), Math.max(first, last)];
  // On the other side of a cut in the film it is another picture.
  const [before, after] = [scenes.findLast((cut) => cut <= start) ?? 0, scenes.find((cut) => cut >= end) ?? Infinity];
  const place = straight(worth, start, end) ?? straight(worth, Math.max(before, start - NEAR), Math.min(after, end + NEAR));
  if (!place) return null;
  const lies = (seconds: number) => Math.round(centreOn(place(seconds), overflow) * 10_000) / 10_000;
  if (Math.abs(place(end) - place(start)) * overflow > FAR) return { axis, from: lies(first), to: lies(last) };
  const still = lies((start + end) / 2);
  return { axis, from: still, to: still };
}

/** Lays the picture of a clip that way. */
export function goWithIt(clip: Clip, { axis, from, to }: Way): void {
  clip.transform[axis] = from;
  delete clip.keyframes[`transform.${axis}`];
  if (from !== to) clip.keyframes[`transform.${axis}`] = [{ t: 0, v: from, ease: 'linear' }, { t: Math.max(1, clip.duration - 1), v: to, ease: 'linear' }];
}
