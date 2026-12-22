import type { CurvePoint, Ease, EaseName, Keyframe } from './types';

/** Solves a CSS-style cubic bezier for y at x. */
function bezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 24; i++) {
    const error = ((ax * t + bx) * t + cx) * t - x;
    if (Math.abs(error) < 1e-6) break;
    if (error > 0) hi = t;
    else lo = t;
    const slope = (3 * ax * t + 2 * bx) * t + cx;
    const newton = t - error / slope;
    t = newton > lo && newton < hi ? newton : (lo + hi) / 2;
  }
  return ((ay * t + by) * t + cy) * t;
}

const NAMED: Record<EaseName, (p: number) => number> = {
  linear: (p) => p,
  in: (p) => p * p * p,
  out: (p) => 1 - (1 - p) ** 3,
  inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  hold: (p) => (p >= 1 ? 1 : 0),
  back: (p) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
  expo: (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p)),
  elastic: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 2 ** (-10 * p) * Math.sin(((p * 10 - 0.75) * 2 * Math.PI) / 3) + 1),
  bounce: (p) => {
    const n = 7.5625, d = 2.75;
    if (p < 1 / d) return n * p * p;
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
    return n * (p -= 2.625 / d) * p + 0.984375;
  },
};

export const EASE_NAMES = Object.keys(NAMED) as EaseName[];

/** Progress in, eased progress out. Input is clamped to 0..1; output may overshoot for back and elastic. */
export function ease(kind: Ease, p: number): number {
  const x = Math.min(1, Math.max(0, p));
  return typeof kind === 'string' ? NAMED[kind](x) : bezier(kind[0], kind[1], kind[2], kind[3], x);
}

/** Value of an animated property at a frame. Holds the first and last values outside the keyframed range. */
export function sampleKeyframes(keys: Keyframe[] | undefined, frame: number, fallback: number): number {
  if (!keys?.length) return fallback;
  const first = keys[0]!;
  if (frame <= first.t) return first.v;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!;
    if (frame < b.t) {
      const a = keys[i - 1]!;
      return a.v + (b.v - a.v) * ease(a.ease, (frame - a.t) / (b.t - a.t));
    }
  }
  return keys[keys.length - 1]!.v;
}

/**
 * A smooth curve through control points that never overshoots them, so a gentle bend cannot clip or fold back.
 * The first and last points hold outside their range. The grade is computed with it and the curve editor draws it.
 */
export function toneCurve(points: readonly CurvePoint[]): (x: number) => number {
  const p = [...points].sort((a, b) => a[0] - b[0]).filter((q, i, all) => !i || q[0] > all[i - 1]![0] + 1e-6);
  if (p.length < 2) return p.length ? () => p[0]![1] : (x) => x;
  const slope = p.slice(1).map((q, i) => (q[1] - p[i]![1]) / (q[0] - p[i]![0]));
  const tangent = p.map((_, i) => {
    const [before, after] = [slope[i - 1], slope[i]];
    if (before === undefined) return after!;
    if (after === undefined) return before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (x) => {
    if (x <= p[0]![0]) return p[0]![1];
    const last = p.length - 1;
    if (x >= p[last]![0]) return p[last]![1];
    let i = 0;
    while (x > p[i + 1]![0]) i++;
    const h = p[i + 1]![0] - p[i]![0];
    const t = (x - p[i]![0]) / h;
    const [t2, t3] = [t * t, t * t * t];
    return p[i]![1] * (2 * t3 - 3 * t2 + 1) + tangent[i]! * h * (t3 - 2 * t2 + t) + p[i + 1]![1] * (3 * t2 - 2 * t3) + tangent[i + 1]! * h * (t3 - t2);
  };
}
