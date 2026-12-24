/** Looks through the open timeline for frames that would work as its cover. */
import { chooseCovers, coverMoments, COVERS, hasFootage, nearbyMoments, productsAt, quietStretches, type CoverLook, type CoverOffer, type Sequence } from '@cutroom/core';
import { ApiFailure } from '../../lib/api';
import { fastest, glances, once } from '../../local/run';
import { getProject, getSequence } from '../../state/project';
import type { Work } from '../../state/tasks';
import { coverPixels } from './picture';

/** Shorter side of the pictures that are measured, in pixels. */
const SIDE = 540;
/** Pictures that are in memory at once. */
const BATCH = 10;
/** Of so many good ones, the moments just before and after are looked at as well. */
const BEST = 8;
/** So many are found, for whoever likes none of the first few. */
const MOST = 3 * COVERS;

export interface Covers {
  /** The best first. */
  offers: CoverOffer[];
  /** Why nobody could look for faces, or null. */
  blind: string | null;
  width: number;
  height: number;
}

/** By the tracks they were found in, because every edit makes new ones. */
const known = new WeakMap<Sequence['tracks'], Covers>();

/** What was found before, as long as nothing on the timeline has changed. */
export function knownCovers({ tracks, width, height }: Sequence): Covers | null {
  const found = known.get(tracks);
  return found && found.width === width && found.height === height ? found : null;
}

export async function findCovers({ signal, progress }: Work): Promise<Covers> {
  const [project, seq] = [getProject(), getSequence()];
  const { fps, tracks, width, height } = seq;
  const words = !hasFootage(project, seq);
  const stretches = quietStretches(project, seq);
  const moments = coverMoments(stretches, fps);
  if (!moments.length) throw new ApiFailure('no_picture', 'Nothing on this timeline can be seen for long enough.', 'Put footage or a picture on it, or choose the moment yourself.', 0);
  return fastest('covers', { progress }, (onCard) => once(glances(), { signal, progress }, async ({ call }) => {
    const blind = await call('prepare', [onCard], progress);
    const looks: CoverLook[] = [];
    const lookAt = async (frames: number[], from: number, to: number) => {
      const inOrder = [...new Set(frames)].filter((frame) => looks.every((l) => l.frame !== frame)).sort((a, b) => a - b);
      for (let i = 0; i < inOrder.length; i += BATCH) {
        progress(from + ((to - from) * i) / inOrder.length, 'Looking through the video');
        const some = inOrder.slice(i, i + BATCH);
        const seen = await call('look', [await coverPixels(project, seq, some, { side: SIDE, words, signal })]);
        looks.push(...some.map((frame, k) => ({ frame, ...seen[k]!, products: productsAt(project, seq, frame) })));
      }
    };
    await lookAt(moments, 0, 0.5);
    await lookAt(chooseCovers(looks, seq, stretches, fps, BEST).flatMap(({ frame }) => nearbyMoments(stretches, frame, fps)), 0.5, 1);
    const offers = chooseCovers(looks, seq, stretches, fps, MOST);
    if (!offers.length) throw new ApiFailure('no_picture', 'Every frame of this video is black or has only one colour.', 'Choose the moment yourself if that is what the cover should show.', 0);
    const found = { offers, blind, width, height };
    known.set(tracks, found);
    return found;
  }));
}
