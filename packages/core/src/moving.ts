/**
 * Keeps in the frame what moves in a film: a tram, a boat, a dog, somebody seen from behind. It is for frames that show only a part of the picture, and
 * for films in which no face says what matters. Where it is was measured on the server (`worth.along`).
 */
import { centreOn, coverOverflow } from './reframe';
import { sourceSpan, sourceTimeAt } from './timeline';
import type { Asset, Clip, Sequence } from './types';

/** It has to be seen for this share of a clip. Something that only flits through is not what the shot is about. */
const OFTEN = 0.5;
/** Shares of the picture: how far it may be from a straight way. What jumps to and fro was several things. */
const ASTRAY = 0.08;
/** Shares of the frame that it has to cover before the camera goes along. Less, and it simply crosses the frame. */
const FAR = 0.5;

export interface Way {
  axis: 'x' | 'y';
  /** Where the picture lies at the beginning and at the end of the clip, as `transform` has it. The same when the camera stands still. */
  from: number;
  to: number;
}

const middle = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1]!;

/** How the picture has to lie, or null when nothing is cut off, or nobody knows what matters. One straight move at the most, as somebody would film it. */
export function wayOfWhatMoves(clip: Clip, asset: Pick<Asset, 'width' | 'height' | 'worth'>, seq: Pick<Sequence, 'width' | 'height' | 'fps'>, zoom = 1): Way | null {
  const { worth, width, height } = asset;
  const axis = width >= height ? 'x' : 'y';
  const overflow = coverOverflow(asset, seq, zoom)[axis];
  if (!worth?.along?.length || overflow < 1.02) return null;
  const count = Math.max(2, Math.ceil(sourceSpan(clip, seq.fps) / worth.step));
  const seen = Array.from({ length: count }, (_, i) => (i + 0.5) / count).flatMap((p) => {
    const at = worth.along![Math.floor(sourceTimeAt(clip, p * (clip.duration - 1), seq.fps) / worth.step)];
    return at === null || at === undefined ? [] : [{ p, at: at / 100 }];
  });
  if (seen.length < Math.max(2, OFTEN * count)) return null;
  // The middle one of all ways from one sighting to another: a few that were wrong do not turn it.
  const pace = middle(seen.flatMap((a, i) => seen.slice(i + 1).map((b) => (b.at - a.at) / (b.p - a.p))));
  const start = middle(seen.map(({ p, at }) => at - pace * p));
  if (middle(seen.map(({ p, at }) => Math.abs(at - start - pace * p))) > ASTRAY) return null;
  const lies = (p: number) => Math.round(centreOn(start + pace * p, overflow) * 10_000) / 10_000;
  const goes = Math.abs(pace) * overflow > FAR;
  return { axis, from: lies(goes ? 0 : 0.5), to: lies(goes ? 1 : 0.5) };
}

/** Lays the picture of a clip that way. */
export function goWithIt(clip: Clip, { axis, from, to }: Way): void {
  clip.transform[axis] = from;
  delete clip.keyframes[`transform.${axis}`];
  if (from !== to) clip.keyframes[`transform.${axis}`] = [{ t: 0, v: from, ease: 'linear' }, { t: Math.max(1, clip.duration - 1), v: to, ease: 'linear' }];
}
