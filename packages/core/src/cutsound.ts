/** A short sound that goes with a cut, placed so that its loudest moment sits on it. */
import { positionOfSourceTime } from './timeline';
import type { Clip, Sequence, Track } from './types';

/** Seconds into each of these files at which it is loudest. */
export type Loudest = Readonly<Record<string, number>>;

/** Frames. A cut or a sound that was nudged a little since still belong together. */
const NEAR = 2;

/** The clips of these files that sit on the cut at a frame. */
export const soundsOnCut = (seq: Pick<Sequence, 'tracks' | 'fps'>, at: number, loudest: Loudest): { track: Track; clip: Clip }[] =>
  seq.tracks.filter((t) => t.kind === 'audio').flatMap((track) => track.clips.flatMap((clip) => {
    const moment = loudest[clip.assetId ?? ''];
    return moment !== undefined && Math.abs(positionOfSourceTime(clip, moment, seq.fps) - at) <= NEAR ? [{ track, clip }] : [];
  }));
