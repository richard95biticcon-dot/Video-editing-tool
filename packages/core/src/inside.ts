/** Clips that are only seen through the layer right above them, and outlines drawn by hand. */
import type { Box, Size } from './layout';
import { clipEnd } from './timeline';
import type { Clip, MaskPoint, Sequence, Track } from './types';

/** The next picture track up. A hidden one in between still counts: its layers are switched off, not gone. */
export function trackAbove(seq: Sequence, track: Track): Track | undefined {
  const rows = seq.tracks.filter((t) => t.kind === 'video');
  const row = rows.findIndex((t) => t.id === track.id);
  return row < 0 ? undefined : rows[row + 1];
}

const together = (a: Clip, b: Clip): boolean => a.start < clipEnd(b) && clipEnd(a) > b.start;

/** What a clip is seen through, in order of time. */
export function windowsOver(seq: Sequence, clip: Clip, track: Track): Clip[] {
  return clip.inside ? (trackAbove(seq, track)?.clips ?? []).filter((c) => c.enabled && together(c, clip)) : [];
}

/** The clips that are seen through this one, which is only a shape then. */
export function seenThrough(seq: Sequence, clip: Clip, track: Track): Clip[] {
  return seq.tracks.filter((t) => t.kind === 'video' && trackAbove(seq, t)?.id === track.id).flatMap((t) => t.clips.filter((c) => c.inside && c.enabled && together(c, clip)));
}

/** The most corners an outline may have, and into how many straight lines it is broken up at most. */
export const MOST_POINTS = 64;
export const MOST_LINES = 128;

/** The outline of a mask in the unit of its points, which has to be as long across as down: for each of them the corners of the short straight lines from it to the next. Through round points it bends the way a hand would. */
export function sidesOf(points: readonly MaskPoint[], most = MOST_LINES): [x: number, y: number][][] {
  const n = points.length;
  if (n < 3 || !points.some((p) => p.round)) return points.map((p) => [[p.x, p.y]]);
  const at = (i: number) => points[(i + n) % n]!;
  const pieces = Math.max(1, Math.min(12, Math.floor(most / n)));
  /** Direction and speed at a point: along its neighbours when it is round, towards the other end of the line when it is a corner. */
  const pull = (i: number, other: MaskPoint): [number, number] => {
    const p = at(i);
    if (!p.round) return [other.x - p.x, other.y - p.y];
    const [before, after] = [at(i - 1), at(i + 1)];
    const along = [after.x - before.x, after.y - before.y] as const;
    const length = Math.hypot(...along) || 1;
    // As fast as this piece is long, or a short piece beside a long one would loop. The factor makes a circle of four points round.
    const reach = Math.hypot(other.x - p.x, other.y - p.y) * 1.17;
    return [(along[0] / length) * reach, (along[1] / length) * reach];
  };
  return points.map((p, i): [number, number][] => {
    const q = at(i + 1);
    if (!p.round && !q.round) return [[p.x, p.y]];
    const from = pull(i, q);
    const back = pull(i + 1, p);
    const to = q.round ? back : [-back[0], -back[1]] as const;
    return Array.from({ length: pieces }, (_, k): [number, number] => {
      const t = k / pieces;
      const [a, b, c, d] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2];
      return [a * p.x + b * from[0] + c * q.x + d * to[0], a * p.y + b * from[1] + c * q.y + d * to[1]];
    });
  });
}

/** The same in one go around. */
export const outlineOf = (points: readonly MaskPoint[], most?: number): [x: number, y: number][] => sidesOf(points, most).flat();

interface MaskBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

/** Where a mask lies, when `box` is where what cropping has left of its clip is drawn. */
export function maskOnBox(box: Box, mask: MaskBox): Box {
  const [wide, tall] = [Math.abs(box.width), Math.abs(box.height)];
  const [c, s] = [Math.cos((box.rotation * Math.PI) / 180), Math.sin((box.rotation * Math.PI) / 180)];
  const [x, y] = [(mask.x - 0.5) * wide, (mask.y - 0.5) * tall];
  return { cx: box.cx + x * c - y * s, cy: box.cy + x * s + y * c, width: mask.width * wide, height: mask.height * tall, rotation: box.rotation + mask.rotation };
}

/** From the mask's own box to the clip it is on, both as fractions. `size` is the clip in any unit: a turn needs to know how wide and how tall it is. */
export function pointsOnClip(path: readonly MaskPoint[], mask: MaskBox, size: Size): MaskPoint[] {
  const [c, s] = [Math.cos((mask.rotation * Math.PI) / 180), Math.sin((mask.rotation * Math.PI) / 180)];
  return path.map((p) => {
    const [x, y] = [p.x * mask.width * size.width, p.y * mask.height * size.height];
    return { ...p, x: mask.x + (x * c - y * s) / size.width, y: mask.y + (x * s + y * c) / size.height };
  });
}

/** The way back: points on the clip as fractions of a mask's box, from its middle. */
export function pointsInMask(points: readonly MaskPoint[], mask: MaskBox, size: Size): MaskPoint[] {
  const [c, s] = [Math.cos((mask.rotation * Math.PI) / 180), Math.sin((mask.rotation * Math.PI) / 180)];
  return points.map((p) => {
    const [x, y] = [(p.x - mask.x) * size.width, (p.y - mask.y) * size.height];
    return { ...p, x: (x * c + y * s) / (Math.max(1e-4, mask.width) * size.width), y: (y * c - x * s) / (Math.max(1e-4, mask.height) * size.height) };
  });
}

/** The upright box around an outline. */
export function boxAround(points: readonly MaskPoint[]): MaskBox {
  const lines = outlineOf(points);
  const [xs, ys] = [lines.map((p) => p[0]), lines.map((p) => p[1])];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: Math.max(1e-3, right - left), height: Math.max(1e-3, bottom - top), rotation: 0 };
}
