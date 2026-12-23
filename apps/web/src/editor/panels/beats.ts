/** Where the music has its beats on the timeline. */
import { clipEnd, everyRound, secondsToFrames, type Asset, type Clip, type Project, type Sequence, type Track } from '@cutroom/core';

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

/** Frames with a beat, sorted. The same reckoning as the command that moves the cuts. */
export function beatFrames(project: Pick<Project, 'assets'>, seq: Sequence, every = 1): number[] {
  const frames = musicOn(project, seq).flatMap(({ clip, asset }) => (clip.speed <= 0 ? [] : everyRound(clip, asset, asset.beats ?? [], seq.fps).flatMap((beat, i) => {
    const at = clip.start + secondsToFrames((beat - clip.sourceIn) / clip.speed, seq.fps);
    return i % every === 0 && at >= clip.start && at < clipEnd(clip) ? [at] : [];
  })));
  return [...new Set(frames)].sort((a, b) => a - b);
}

/** Frames from each of these moments to the closest beat, or null without any. */
export const offBeat = (moments: number[], beats: number[]): (number | null)[] => moments.map((at) => (beats.length ? Math.min(...beats.map((beat) => Math.abs(beat - at))) : null));
