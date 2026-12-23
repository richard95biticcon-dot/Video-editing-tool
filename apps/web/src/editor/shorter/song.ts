/**
 * Which part of its song a shorter version of a reel plays. Every shot that stays was cut to a quiet or to a full stretch of the music, and should
 * get such a one again. From its beginning on, a short version would often be over before the drums come.
 */
import { exactFps, musicOn, type Project, type Range, type Sequence } from '@cutroom/core';
import { lengthOf } from './parts';

/** Of a hundred: so much better the music has to go with the shots before it begins anywhere else. */
const WORTH = 8;

export interface OtherPart {
  assetId: string;
  /** Seconds of the song that are left out at its beginning. */
  by: number;
}

const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);

/** `left`: the stretches of the video that stay, in seconds. Null when the song had better begin where it did. */
export function songFor(project: Pick<Project, 'assets'>, seq: Sequence, left: readonly Range[]): OtherPart | null {
  const songs = musicOn(project, seq).filter(({ asset }) => asset.beats?.length);
  const [song] = songs;
  // Where somebody has already cut the music, it stays the way it was laid.
  if (!song || songs.length > 1) return null;
  const { clip, asset } = song;
  const { beats = [], drive = [] } = asset;
  if (clip.start > 0 || clip.speed !== 1 || clip.reversed || clip.ramp?.length || beats.length < 8 || drive.length < beats.length) return null;

  const beat = (beats.at(-1)! - beats[0]!) / (beats.length - 1);
  const full = (second: number): number => drive[Math.max(0, beats.findLastIndex((at) => at <= second + 0.05))]!;
  /** The second of the video as it was that is now seen after `n` seconds. */
  const seen = (n: number): number => {
    let rest = n;
    for (const { start, end } of left) {
      if (rest < end - start) return start + rest;
      rest -= end - start;
    }
    return left.at(-1)?.end ?? 0;
  };
  const length = lengthOf([...left]);
  const moments = Array.from({ length: Math.floor(length / beat) }, (_, i) => (i + 0.5) * beat);
  const heard = moments.map((n) => full(clip.sourceIn + seen(n)));
  const off = (by: number): number => mean(moments.map((n, i) => Math.abs(full(clip.sourceIn + by + n) - heard[i]!)));

  const first = Math.max(0, beats.findIndex((at) => at >= clip.sourceIn - 1 / exactFps(seq.fps)));
  const bar = asset.repeats?.bar ?? 4;
  const starts = beats.flatMap((at, i) => (i > first && (i - first) % bar === 0 && clip.sourceIn + at - beats[first]! + length <= asset.duration ? [at - beats[first]!] : []));
  const now = off(0);
  const best = starts.map((by) => ({ by, off: off(by) })).reduce((a, b) => (b.off < a.off - 0.5 ? b : a), { by: 0, off: now });
  return now - best.off >= WORTH ? { assetId: asset.id, by: best.by } : null;
}
