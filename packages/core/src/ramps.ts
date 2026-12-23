/** Speed curves: which one it is, the moment in it that matters, and how to lay that moment on a picture. */
import { RAMPS, type RampPreset } from './properties';
import type { SpeedPoint } from './types';

/** Points stay at least this far apart, as a part of the clip. */
const GAP = 0.005;

/** The named curve that these points are, wherever on the clip its moment has been moved. */
export const namedRamp = (points: readonly SpeedPoint[]): RampPreset | undefined =>
  RAMPS.find((r) => r.points.length === points.length && r.points.every((p, i) => p.speed === points[i]!.speed));

/**
 * Where the moment is that a curve is made for, 0..1 through the clip. In a curve without a name: the middle of its slowest
 * stretch, or the edge of it when it reaches an end of the clip; of several the one nearest to the middle. The ends of a curve
 * never move, so one without a point in between has no moment.
 */
export function rampMoment(points: readonly SpeedPoint[]): number | null {
  const between = (i: number, j: number) => (points[i]!.t + points[j]!.t) / 2;
  const named = namedRamp(points);
  if (named) return between(...named.moment);
  if (points.length < 3) return null;
  const last = points.length - 1;
  const slowest = Math.min(...points.slice(1, last).map((p) => p.speed)) * 1.02;
  const slow = (i: number) => (points[i]?.speed ?? Infinity) <= slowest;
  const stretches = points.flatMap((_, i) => {
    if (!slow(i) || slow(i - 1)) return [];
    let end = i;
    while (slow(end + 1)) end++;
    return end === 0 || i === last ? [] : [between(i || end, end === last ? i : end)];
  });
  return stretches.reduce((a, b) => (Math.abs(b - 0.5) < Math.abs(a - 0.5) ? b : a));
}

/** The curve with its moment there. Everything around the moment keeps its shape; what lies before the first and after the last point between gives way. */
export function moveRamp(points: readonly SpeedPoint[], to: number): SpeedPoint[] {
  const by = to - (rampMoment(points) ?? to);
  const last = points.length - 1;
  return points.map(({ t, speed }, i) => ({ t: i === 0 || i === last ? t : Math.round(Math.min(1 - (last - i) * GAP, Math.max(i * GAP, t + by)) * 1e5) / 1e5, speed }));
}

/** The curve with its moment on a second of the file. `seen` tells which one a curve shows at its moment. */
export function rampOnto(points: readonly SpeedPoint[], second: number, reversed: boolean, seen: (ramp: SpeedPoint[]) => number): SpeedPoint[] {
  let [low, high] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (seen(moveRamp(points, middle)) < second !== reversed) low = middle;
    else high = middle;
  }
  return moveRamp(points, (low + high) / 2);
}
