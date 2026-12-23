/** Music that the app has laid under a whole video by itself. `bed` says which file it is, so that other music can take its place. */
import type { Clip, Sequence } from './types';

const musicOn = ({ tracks }: Sequence): Clip[] => tracks.filter((t) => t.role === 'music').flatMap((t) => t.clips);

/** The pieces of it that are still there. */
export const bedOf = (seq: Sequence): Clip[] => (seq.bed ? musicOn(seq).filter((c) => c.assetId === seq.bed) : []);

/** Whether somebody has put music of their own under it. */
export const ownMusic = (seq: Sequence): boolean => musicOn(seq).some((c) => c.assetId !== seq.bed);
