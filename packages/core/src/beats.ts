/** Where the music has its beats on the timeline. */
import { secondsToFrames } from './time';
import { clipEnd, everyRound, roundOf } from './timeline';
import type { Asset, Clip, Project, Sequence, Track } from './types';

export interface Beat {
  /** Second of the file, counted on in a song that goes round. */
  at: number;
  /** Which of the beats of the file it is. */
  index: number;
  /** Counted from the first beat of a bar, or from the first one of all where nobody has looked for bars. */
  nth: number;
}

/** Which beat of a song begins its first bar. */
export const firstOne = ({ beats = [], repeats }: Pick<Asset, 'beats' | 'repeats'>): number => (repeats ? Math.max(0, beats.findIndex((at) => at >= repeats.one - 0.05)) : 0);

/** The beats of a song as a clip comes past them. */
export function beatsOn(clip: Clip, asset: Asset, fps: number): Beat[] {
  const { beats = [] } = asset;
  const first = firstOne(asset);
  const { round = Infinity } = roundOf(asset, clip) ?? {};
  const count = beats.filter((at) => at < round).length;
  return everyRound(clip, asset, beats, fps).map((at, i) => ({ at, index: i % count, nth: (i % count) - first }));
}

export interface Music {
  clip: Clip;
  track: Track;
  asset: Asset;
}

/** Sound that can carry the rhythm: everything on a music track, and anything else whose beats are known. */
export const musicOn = (project: Pick<Project, 'assets'>, seq: Sequence): Music[] => seq.tracks.filter((t) => t.kind === 'audio').flatMap((track) => track.clips.flatMap((clip) => {
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  return asset && (track.role === 'music' || asset.beats?.length) ? [{ clip, track, asset }] : [];
}));

/** Frames with a beat, sorted. Every second or fourth one begins where the bars do. */
export function beatFrames(project: Pick<Project, 'assets'>, seq: Sequence, every = 1): number[] {
  const frames = musicOn(project, seq).flatMap(({ clip, asset }) => (clip.speed <= 0 ? [] : beatsOn(clip, asset, seq.fps).flatMap((beat) => {
    const at = clip.start + secondsToFrames((beat.at - clip.sourceIn) / clip.speed, seq.fps);
    return beat.nth % every === 0 && at >= clip.start && at < clipEnd(clip) ? [at] : [];
  })));
  return [...new Set(frames)].sort((a, b) => a - b);
}

/** Frames from each of these moments to the closest beat, or null without any. */
export const offBeat = (moments: number[], beats: number[]): (number | null)[] => moments.map((at) => (beats.length ? Math.min(...beats.map((beat) => Math.abs(beat - at))) : null));
