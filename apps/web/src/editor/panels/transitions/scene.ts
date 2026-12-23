/** A transition on a card: two pictures with one cut between them. */
import { defaultTransform, makeClip, makeTrack, makeTransition, type TransitionDef } from '@cutroom/core';
import type { Shown } from '../effects/scenes';
import { RATE, sceneOf, type Still } from '../stage';

/** Seconds each picture stands still around the change. */
const HOLD = 0.55;
/** Slower than in a video, so that the eye can follow. */
const SLOWER = 1.7;
/** How far along the change shows its character best. Halfway for the rest, where a flash is all white and a dip all black. */
const BEST: Record<string, number> = { dip: 0.4, flash: 0.32, blur: 0.42, luma: 0.4, iris: 0.45, clock: 0.4, doors: 0.42, zoom: 0.47, spin: 0.42, whip: 0.4, burn: 0.36, pixel: 0.36 };

export function transitionScene({ id, seconds }: TransitionDef, before: Still, after: Still): Shown {
  const hold = Math.round(HOLD * RATE);
  const change = Math.round(seconds * SLOWER * RATE);
  const half = hold + Math.ceil(change / 2);
  const still = (assetId: string, start: number) => makeClip('image', { id: assetId, assetId, start, duration: half, fit: 'cover' });
  // A smooth cut is one for a single shot: the same picture, a little further along.
  const aside = (x: number) => ({ transform: { ...defaultTransform(), scale: 1.2, x } });
  const clips = id === 'smooth'
    ? [{ ...still('before', 0), ...aside(-0.08) }, { ...still('before', half), ...aside(0.08), transitionIn: makeTransition(id, change) }]
    : [still('before', 0), { ...still('after', half), transitionIn: makeTransition(id, change) }];
  const from = half - Math.floor(change / 2);
  return { scene: sceneOf([makeTrack('video', { id: 'track', clips })], { before, after }), rest: (from + change * (BEST[id] ?? 0.5)) / RATE, length: (half * 2) / RATE };
}
