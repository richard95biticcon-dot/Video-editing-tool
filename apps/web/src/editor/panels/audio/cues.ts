/** Where a sound belongs when it is put on the cuts of a video. */
import { exactFps, type Clip, type Sequence } from '@cutroom/core';

const FOOTAGE: ReadonlySet<Clip['kind']> = new Set(['video', 'image', 'solid', 'sequence']);

/** Every frame at which a new picture comes, except the first one of the video. */
export const cutMoments = (seq: Sequence): number[] => [...new Set(seq.tracks.filter((t) => t.kind === 'video' && t.role !== 'captions' && !t.hidden).flatMap((t) => t.clips.filter((c) => c.enabled && FOOTAGE.has(c.kind) && c.start > 0).map((c) => c.start)))].sort((a, b) => a - b);

/** How much of a sound comes before the cut: a whoosh passes over it, a riser leads up to it. The others start on it. */
const LEAD: Record<string, number> = { whoosh: 0.5, riser: 1 };

export interface Cue {
  /** Seconds on the timeline. */
  at: number;
  /** Seconds of the sound left out, when the video begins too late for all of it. */
  from: number;
}

/** Where a sound of this length starts, so that it falls on each cut. Cuts that have it already are left out. */
export function cues(seq: Sequence, asset: { id: string; duration: number }, sound = ''): Cue[] {
  const rate = exactFps(seq.fps);
  const lead = (LEAD[sound] ?? 0) * asset.duration;
  const there = seq.tracks.flatMap((t) => t.clips.filter((c) => c.assetId === asset.id).map((c) => c.start));
  return cutMoments(seq).flatMap((frame) => {
    const at = frame / rate - lead;
    const cue = { at: Math.max(0, at), from: Math.max(0, -at) };
    return there.some((start) => Math.abs(start - cue.at * rate) <= 2) ? [] : [cue];
  });
}
