import { allClips, beatsOn, clipEnd, everyRound, exactFps, frameOfSourceTime, sequenceDuration, type Asset, type Clip, type Project, type Sequence, type Track } from '@cutroom/core';

export const HEADER = 188;
export const RULER = 26;
/** Pixels per second. Three hours fit into the window at the smallest. */
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 900;

export const pxPerFrame = (zoom: number, fps: number): number => zoom / exactFps(fps);

/** Picture tracks from the top layer down, then sound, the order they are drawn in. */
export function displayTracks(seq: Sequence): Track[] {
  return [...seq.tracks.filter((t) => t.kind === 'video').reverse(), ...seq.tracks.filter((t) => t.kind === 'audio')];
}

/** Places a dragged edge can stick to. Beats only count when music with known beats is on the timeline. */
export function snapPoints(project: Project, seq: Sequence, moving: ReadonlySet<string>, playhead: number | null): number[] {
  const points = new Set<number>([0, sequenceDuration(seq)]);
  if (playhead !== null) points.add(playhead);
  for (const marker of seq.markers) points.add(marker.at);
  if (seq.inPoint !== null) points.add(seq.inPoint);
  if (seq.outPoint !== null) points.add(seq.outPoint);
  for (const { clip } of allClips(seq)) {
    if (moving.has(clip.id)) continue;
    points.add(clip.start).add(clipEnd(clip));
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    for (const beat of asset?.beats ? everyRound(clip, asset, asset.beats, seq.fps) : []) {
      const frame = frameOfSourceTime(clip, beat, seq.fps);
      if (frame !== null) points.add(frame);
    }
  }
  return [...points].sort((a, b) => a - b);
}

/** Pixels that have to lie between two dots for anybody to tell them apart. */
const APART = 7;

export interface BeatDot {
  /** Pixels from the start of the clip. */
  x: number;
  /** A bar begins here. */
  one: boolean;
}

/** Beats as they can be drawn. Without room for all of them, only the beginnings of bars, then of every second bar and so on. */
export function thinOut(all: { x: number; nth: number }[], bar?: number): BeatDot[] {
  const gap = all.length > 1 ? Math.abs(all.at(-1)!.x - all[0]!.x) / (all.length - 1) : Infinity;
  if (!gap) return [];
  let every = 1;
  while (every * gap < APART) every = every === 1 ? (bar ?? 4) : every * 2;
  return all.filter(({ nth }) => nth % every === 0).map(({ x, nth }) => ({ x, one: bar !== undefined && nth % (every === 1 ? bar : every * 4) === 0 }));
}

/** Where the beats of a song lie on its clip. */
export const beatDots = (clip: Clip, asset: Asset, fps: number, ppf: number): BeatDot[] => thinOut(beatsOn(clip, asset, fps).flatMap(({ at, nth }) => {
  const frame = frameOfSourceTime(clip, at, fps);
  return frame === null ? [] : [{ x: (frame - clip.start) * ppf, nth }];
}), asset.repeats?.bar);

/** Adjusts a move so that whichever edge comes closest to a snap point lands on it. */
export function snap(edges: number[], delta: number, points: number[], reach: number): { delta: number; at: number | null } {
  let best = reach + 1e-6;
  let out: { delta: number; at: number | null } = { delta, at: null };
  for (const edge of edges) {
    const wanted = edge + delta;
    let lo = 0;
    let hi = points.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid]! < wanted) lo = mid + 1;
      else hi = mid;
    }
    for (const point of [points[lo - 1], points[lo]]) {
      if (point === undefined) continue;
      const distance = Math.abs(point - wanted);
      if (distance < best) {
        best = distance;
        out = { delta: point - edge, at: point };
      }
    }
  }
  return out;
}

/** Tick spacing that keeps labels readable at any zoom. Below a second it steps in whole frames. */
export function rulerStep(zoom: number, fps: number): { major: number; minor: number } {
  const rate = Math.round(exactFps(fps));
  const steps = [1, 2, 5, 10, rate / 2, rate, rate * 2, rate * 5, rate * 10, rate * 15, rate * 30, rate * 60, rate * 120, rate * 300, rate * 600, rate * 1800, rate * 3600].filter((s) => Number.isInteger(s));
  const px = pxPerFrame(zoom, fps);
  const major = steps.find((s) => s * px >= 78) ?? steps[steps.length - 1]!;
  const minor = steps.filter((s) => major % s === 0 && s * px >= 7)[0] ?? major;
  return { major, minor };
}

export type ClipLook = 'video' | 'image' | 'audio' | 'music' | 'text' | 'caption' | 'shape' | 'adjustment' | 'sequence';

export function clipLook(clip: Clip, track: Pick<Track, 'role'>): ClipLook {
  switch (clip.kind) {
    case 'solid':
    case 'card':
      return 'shape';
    case 'audio':
      return track.role === 'music' ? 'music' : 'audio';
    default:
      return clip.kind;
  }
}
