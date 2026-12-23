/** Speed as other programs write it: points that say which moment of the file is seen at which moment of the clip. */
import { exactFps } from '../time';
import { clampSpeed, sourceSpan, splitClip } from '../timeline';
import type { Clip, SpeedPoint } from '../types';
import type { Reading } from './foreign';

/** Seconds since the clip began, and the second of the file that is seen then. */
export type Moment = readonly [at: number, shows: number];

/** Two speeds nobody can tell apart. */
const same = (a: number, b: number): boolean => Math.abs(a - b) <= 0.002 * Math.max(1, Math.abs(a));
/** So many points a speed curve can have here. */
const MOST_POINTS = 24;

const percent = (speed: number): string => `${Math.round(speed * 1000) / 10} %`;

/** One speed for the whole clip. Below zero it runs backwards. `from` is the earliest second of the file that is seen. */
export function setSpeed(reading: Reading, clip: Clip, speed: number, fps: number): void {
  const wanted = Math.abs(speed) < 0.001 ? 0 : Math.abs(speed);
  clip.speed = clampSpeed(same(wanted, 1) ? 1 : Math.round(wanted * 1e6) / 1e6);
  clip.reversed = speed < 0 && clip.speed > 0;
  if (!same(clip.speed, wanted)) reading.lose(`A speed of ${percent(wanted)}`, `${percent(clip.speed)}, as far as it goes here`, clip, fps);
}

/** What is seen at a moment, also before the first and after the last point. */
function shownAt(points: readonly Moment[], at: number): number {
  let i = points.findIndex(([t]) => t > at);
  if (i < 0) i = points.length - 1;
  const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.max(1, i)]!];
  return b[0] === a[0] ? b[1] : a[1] + ((at - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
}

interface Stretch {
  from: number;
  to: number;
  /** Seconds of the file for each second of the clip. */
  speed: number;
}

/** The stretches of even speed within the length of the clip. */
function stretchesOf(points: readonly Moment[], length: number): Stretch[] {
  const inner = points.map(([t]) => t).filter((t) => t > 1e-6 && t < length - 1e-6);
  const edges = [...new Set([0, ...inner, length])];
  const out: Stretch[] = [];
  edges.slice(1).forEach((to, i) => {
    const from = edges[i]!;
    const speed = (shownAt(points, to) - shownAt(points, from)) / (to - from);
    const last = out.at(-1);
    if (last && same(last.speed, speed)) last.to = to;
    else out.push({ from, to, speed });
  });
  return out;
}

/** A curve that jumps from speed to speed where there are few, and otherwise one that bends along and covers the same part of the file. */
function curveOf(stretches: readonly Stretch[]): SpeedPoint[] {
  const { from: begin } = stretches[0]!;
  const length = stretches.at(-1)!.to - begin;
  const place = (at: number): number => (at - begin) / length;
  if (stretches.length * 2 <= MOST_POINTS) return stretches.flatMap(({ from, to, speed }) => [{ t: place(from), speed: Math.abs(speed) }, { t: place(to), speed: Math.abs(speed) }]);
  const at = (t: number): number => Math.abs((stretches.find((s) => place(s.to) >= t) ?? stretches.at(-1)!).speed);
  const points = Array.from({ length: MOST_POINTS }, (_, i) => ({ t: i / (MOST_POINTS - 1), speed: at(i / (MOST_POINTS - 1)) }));
  const covered = points.slice(1).reduce((sum, p, i) => sum + ((p.speed + points[i]!.speed) / 2) * (p.t - points[i]!.t), 0);
  const wanted = stretches.reduce((sum, s) => sum + Math.abs(s.speed) * (place(s.to) - place(s.from)), 0);
  return points.map(({ t, speed }) => ({ t, speed: covered ? (speed * wanted) / covered : wanted }));
}

/**
 * Gives a clip that plays at its normal speed the speeds that the points describe. Where the picture turns round, forwards and backwards become two
 * clips, because one can only go one way.
 */
export function retime(reading: Reading, clip: Clip, points: readonly Moment[], fps: number): Clip[] {
  if (points.length < 2 || clip.duration < 1) return [clip];
  const rate = exactFps(fps);
  const stretches = stretchesOf([...points].sort((a, b) => a[0] - b[0]), clip.duration / rate);
  const ways: Stretch[][] = [];
  for (const stretch of stretches) {
    const now = ways.at(-1);
    const backwards = stretch.speed < 0;
    if (now && (now.some((s) => s.speed < 0) === backwards || stretch.speed === 0 || now.every((s) => s.speed === 0))) now.push(stretch);
    else ways.push([stretch]);
  }
  const track = reading.track('video', { clips: [clip] });
  const { start } = clip;
  const out = [clip];
  for (const way of ways.slice(1)) {
    const next = splitClip(track, out.at(-1)!, start + Math.round(way[0]!.from * rate), fps, () => reading.id('clp'));
    if (next) out.push(next);
  }
  if (out.length < ways.length) return [clip];
  ways.forEach((way, i) => {
    const piece = out[i]!;
    const backwards = way.some((s) => s.speed < 0);
    const [from, to] = [way[0]!.from, way.at(-1)!.to].map((at) => shownAt(points, at)) as [number, number];
    delete piece.ramp;
    if (way.length === 1) setSpeed(reading, piece, way[0]!.speed, fps);
    else Object.assign(piece, { speed: 1, reversed: backwards, ramp: curveOf(way) });
    piece.sourceIn = Math.max(0, backwards ? Math.max(from, to) - sourceSpan(piece, fps) : from);
  });
  if (ways.length > 1) reading.lose('A clip that changes direction', `${ways.length} clips, one for each direction`, clip, fps);
  return out;
}
