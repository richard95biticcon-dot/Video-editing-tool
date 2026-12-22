/** The sums behind the graphs, the colour wheels and the quick places. */
import type { Box, ClipAudio, Ease, SafeArea, Size, Wheel } from '@cutroom/core';

export interface Point {
  /** Both 0..1, with y growing upward. */
  x: number;
  y: number;
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Outline of a function over 0..1, for a drawing area of 100 by 100. */
export function curvePath(f: (x: number) => number, samples = 80): string {
  return Array.from({ length: samples + 1 }, (_, i) => `${i ? 'L' : 'M'}${((i / samples) * 100).toFixed(2)} ${((1 - f(i / samples)) * 100).toFixed(2)}`).join('');
}

// ---------------------------------------------------------------------------------------------------------------------
// Colour wheels

/** Red points up and green and blue follow counter-clockwise, as on a vectorscope. */
const AXES = ([['r', 90], ['g', 210], ['b', 330]] as const).map(([channel, degrees]) => ({ channel, x: Math.cos((degrees * Math.PI) / 180), y: Math.sin((degrees * Math.PI) / 180) }));

/** The colour a wheel is pushed towards, as a vector. Its length is the strength of the push in channel units. */
export function pushOf(wheel: Wheel): { x: number; y: number } {
  return {
    x: (2 / 3) * AXES.reduce((sum, a) => sum + wheel[a.channel] * a.x, 0),
    y: (2 / 3) * AXES.reduce((sum, a) => sum + wheel[a.channel] * a.y, 0),
  };
}

/** Channel values for a new push. What the three channels have in common is brightness, and stays. */
export function withPush(wheel: Wheel, x: number, y: number): Pick<Wheel, 'r' | 'g' | 'b'> {
  const common = (wheel.r + wheel.g + wheel.b) / 3;
  const [r, g, b] = AXES.map((a) => clamp(common + x * a.x + y * a.y, -1, 1)) as [number, number, number];
  return { r, g, b };
}

// ---------------------------------------------------------------------------------------------------------------------
// Speed

/** Half speed and double speed are equally far from normal, so the scale is logarithmic: a tenth at the bottom, ten times at the top. */
export const speedToY = (speed: number): number => clamp((Math.log10(Math.max(speed, 0.001)) + 1) / 2, 0, 1);
export const yToSpeed = (y: number): number => Number((10 ** (clamp(y, 0, 1) * 2 - 1)).toFixed(2));

/** Speed at a place in a ramp, straight from point to point. */
export function rampAt(points: readonly { t: number; speed: number }[], t: number): number {
  const i = points.findIndex((p) => p.t >= t);
  if (i <= 0) return points[i < 0 ? points.length - 1 : 0]!.speed;
  const [a, b] = [points[i - 1]!, points[i]!];
  return a.speed + ((b.speed - a.speed) * (t - a.t)) / Math.max(1e-6, b.t - a.t);
}

// ---------------------------------------------------------------------------------------------------------------------
// Easing

const BEZIERS: Partial<Record<string, [number, number, number, number]>> = {
  linear: [0.33, 0.33, 0.67, 0.67], in: [0.32, 0, 0.67, 0], out: [0.33, 1, 0.68, 1], inOut: [0.65, 0, 0.35, 1], back: [0.34, 1.56, 0.64, 1], expo: [0.16, 1, 0.3, 1],
};

/** The curve to start from when a named easing is about to be shaped by hand. */
export const bezierOf = (ease: Ease): [number, number, number, number] => (typeof ease === 'string' ? (BEZIERS[ease] ?? BEZIERS.inOut!) : ease);

/** A range of values that shows all of them with some air around, inside what the property allows. */
export function viewRange(values: number[], limits: { min: number; max: number; step: number }): [low: number, high: number] {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const air = Math.max((high - low) * 0.2, limits.step * 10, Math.abs(high) * 0.05);
  const [from, to] = [Math.max(limits.min, low - air), Math.min(limits.max, high + air)];
  return to > from ? [from, to] : [limits.min, limits.max];
}

// ---------------------------------------------------------------------------------------------------------------------
// Equaliser

type Tone = Pick<ClipAudio, 'eqLow' | 'eqMid' | 'eqHigh' | 'highpass'>;
type Biquad = [b0: number, b1: number, b2: number, a0: number, a1: number, a2: number];

const RATE = 48000;
const wave = (hz: number) => ({ sin: Math.sin((2 * Math.PI * hz) / RATE), cos: Math.cos((2 * Math.PI * hz) / RATE) });

/** The same filters as the mixer's (packages/engine/src/audio/filters.ts), so the curve shows what is heard. */
function shelf(hz: number, db: number, side: 1 | -1): Biquad {
  const a = 10 ** (db / 40);
  const { sin, cos } = wave(hz);
  const c = cos * side;
  const root = Math.sqrt(2 * a) * sin;
  return [
    a * (a + 1 - (a - 1) * c + root), side * 2 * a * (a - 1 - (a + 1) * c), a * (a + 1 - (a - 1) * c - root),
    a + 1 + (a - 1) * c + root, side * -2 * (a - 1 + (a + 1) * c), a + 1 + (a - 1) * c - root,
  ];
}

function bell(hz: number, db: number): Biquad {
  const a = 10 ** (db / 40);
  const { sin, cos } = wave(hz);
  const alpha = sin / 1.6;
  return [1 + alpha * a, -2 * cos, 1 - alpha * a, 1 + alpha / a, -2 * cos, 1 - alpha / a];
}

function highpass(hz: number): Biquad {
  const { sin, cos } = wave(hz);
  const alpha = sin / Math.SQRT2;
  return [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
}

export const EQ_BANDS = { eqLow: 120, eqMid: 1800, eqHigh: 7000 } as const;

const filters = ({ eqLow, eqMid, eqHigh, highpass: cut }: Tone): Biquad[] => [
  ...(cut > 0 ? [highpass(cut)] : []), ...(eqLow ? [shelf(EQ_BANDS.eqLow, eqLow, 1)] : []), ...(eqMid ? [bell(EQ_BANDS.eqMid, eqMid)] : []), ...(eqHigh ? [shelf(EQ_BANDS.eqHigh, eqHigh, -1)] : []),
];

/** How much louder or quieter the settings make each pitch, in dB. */
export function toneResponse(tone: Tone): (hz: number) => number {
  const chain = filters(tone);
  return (hz) => {
    const w = (2 * Math.PI * hz) / RATE;
    const size = (k0: number, k1: number, k2: number) => Math.hypot(k0 + k1 * Math.cos(w) + k2 * Math.cos(2 * w), k1 * Math.sin(w) + k2 * Math.sin(2 * w));
    return chain.reduce((db, [b0, b1, b2, a0, a1, a2]) => db + 20 * Math.log10(Math.max(1e-6, size(b0, b1, b2) / size(a0, a1, a2))), 0);
  };
}

/** Pitch is heard in octaves: 30 Hz at the left edge, 18 kHz at the right. */
const [LOWEST, HIGHEST] = [30, 18000];
export const hzToX = (hz: number): number => clamp(Math.log(hz / LOWEST) / Math.log(HIGHEST / LOWEST), 0, 1);
export const xToHz = (x: number): number => LOWEST * (HIGHEST / LOWEST) ** x;

// ---------------------------------------------------------------------------------------------------------------------
// Quick places

/** Room to leave at an edge where no app draws its buttons. */
const MARGIN = 0.04;

/**
 * How far to move a box, in fractions of the frame, to put it in one of nine places. Things that span the frame go
 * right to its edges; smaller ones stay clear of the buttons the apps draw there.
 */
export function placeOffset(box: Box, canvas: Size, area: SafeArea | null, column: -1 | 0 | 1, row: -1 | 0 | 1): { x: number; y: number } {
  const angle = (box.rotation * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const width = (Math.abs(box.width) * cos + Math.abs(box.height) * sin) / canvas.width;
  const height = (Math.abs(box.width) * sin + Math.abs(box.height) * cos) / canvas.height;
  const spans = width > 0.98 || height > 0.98;
  const side = canvas.width < canvas.height ? canvas.width : canvas.height;
  const along = (at: number, size: number, length: number, before: number, after: number, where: -1 | 0 | 1): number => {
    const margin = (MARGIN * side) / length;
    let [from, to] = spans ? [0, 0] : [Math.max(margin, before), Math.max(margin, after)];
    if (size > 1 - from - to) [from, to] = [0, 0];
    const target = where === 0 ? 0.5 : where < 0 ? from + size / 2 : 1 - to - size / 2;
    return target - at / length;
  };
  return {
    x: along(box.cx, width, canvas.width, area?.left ?? 0, area?.right ?? 0, column),
    y: along(box.cy, height, canvas.height, area?.top ?? 0, area?.bottom ?? 0, row),
  };
}
