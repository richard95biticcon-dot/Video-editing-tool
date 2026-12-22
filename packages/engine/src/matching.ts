/**
 * Colour by numbers: what a picture measures, and the settings that bring it where it should be. The sums of the shader are
 * repeated here for a few thousand colours, because trying a setting out has to take a moment, not a frame.
 */
import { neutralGrade, solveEquations, type ColorGrade, type HueBand } from '@cutroom/core';
import type { Lut } from './contract';
import { bake, hueMatrix, STEPS } from './gl/grade';

/** Colours as red, green and blue from 0 to 1, one after the other. */
export type Colors = Float32Array;
type Rgb = [number, number, number];

const [LR, LG, LB] = [0.2126, 0.7152, 0.0722];
const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v));
const smooth = (from: number, to: number, v: number): number => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const luma = (r: number, g: number, b: number): number => r * LR + g * LG + b * LB;

function hueOf(r: number, g: number, b: number): number {
  const high = Math.max(r, g, b);
  const span = high - Math.min(r, g, b);
  if (span < 1e-5) return 0;
  return ((high === r ? (g - b) / span : high === g ? 2 + (b - r) / span : 4 + (r - g) / span) * 60 + 360) % 360;
}
const hueGap = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

function turned([r, g, b]: Rgb, degrees: number): Rgb {
  const [s, k] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  const y = luma(r, g, b);
  const [u, v] = [(b - y) / 1.8556, (r - y) / 1.5748];
  const [blue, red] = [y + (u * k - v * s) * 1.8556, y + (u * s + v * k) * 1.5748];
  return [red, (y - red * LR - blue * LB) / LG, blue];
}

function inTable({ size, data }: Lut, rgb: Rgb): Rgb {
  const at = rgb.map((v) => clamp(v) * (size - 1));
  const base = at.map((v) => Math.min(size - 2, Math.floor(v)));
  const part = at.map((v, i) => v - base[i]!);
  const out: Rgb = [0, 0, 0];
  let corner = base[0]! + base[1]! * size + base[2]! * size * size;
  let left = 1;
  // From the low corner to the high one, along the longest side first.
  for (const axis of [0, 1, 2].sort((a, b) => part[b]! - part[a]!).concat(-1)) {
    const next = axis < 0 ? 0 : part[axis]!;
    for (const c of [0, 1, 2]) out[c]! += (left - next) * data[corner * 3 + c]!;
    if (axis >= 0) corner += size ** axis;
    left = next;
  }
  return out;
}

/** What the shader makes of these colours. The look has to be part of the grade already, a table from a file comes along. */
export function gradeColors(grade: ColorGrade, colors: Colors, lut: Lut | null = null): Colors {
  const table = bake(grade);
  const tone = (x: number, at: number): number => {
    const p = clamp(x) * (STEPS - 1);
    const i = Math.min(STEPS - 2, Math.floor(p)) * 4 + at;
    return table[i]! + (table[i + 4]! - table[i]!) * (p - (i - at) / 4);
  };
  const m = hueMatrix(grade.hue);
  const bands = grade.bands.filter((b) => b.hueShift || b.saturation || b.luminance);
  const out = new Float32Array(colors.length);
  for (let i = 0; i < colors.length; i += 3) {
    let [r, g, b] = [tone(colors[i]!, 0), tone(colors[i + 1]!, 1), tone(colors[i + 2]!, 2)];
    let y = luma(r, g, b);
    const wanted = tone(y, 3);
    const gain = (1 + wanted / Math.max(y, 0.004)) / 2;
    const more = (wanted - y) / 2;
    r = r * gain + more;
    g = g * gain + more;
    b = b * gain + more;
    y = luma(r, g, b);
    let boost = 1 + grade.saturation;
    if (grade.vibrance) {
      const skin = 0.4 + 0.6 * smooth(8, 38, hueGap(hueOf(r, g, b), 24));
      boost *= 1 + grade.vibrance * (grade.vibrance > 0 ? (1 - smooth(0, 0.9, Math.max(r, g, b) - Math.min(r, g, b))) * skin : 1);
    }
    boost = Math.max(0, boost);
    r = y + (r - y) * boost;
    g = y + (g - y) * boost;
    b = y + (b - y) * boost;
    let rgb: Rgb = [m[0]! * r + m[3]! * g + m[6]! * b, m[1]! * r + m[4]! * g + m[7]! * b, m[2]! * r + m[5]! * g + m[8]! * b];
    if (bands.length) rgb = banded(rgb, bands);
    for (let c = 0; c < 3; c++) out[i + c] = clamp(rgb[c]!);
    if (lut && grade.lutMix > 0) inTable(lut, [out[i]!, out[i + 1]!, out[i + 2]!]).forEach((v, c) => (out[i + c]! += (v - out[i + c]!) * grade.lutMix));
  }
  return out;
}

/** What the settings for single hues do to one colour. */
function banded(rgb: Rgb, bands: readonly HueBand[]): Rgb {
  const hue = hueOf(...rgb);
  const colourful = smooth(0.02, 0.12, Math.max(...rgb) - Math.min(...rgb));
  let [shift, chroma, level] = [0, 1, 1];
  for (const band of bands) {
    const range = Math.max(1, band.range);
    const w = (1 - smooth(range * 0.6, range * 1.15, hueGap(hue, band.hue))) * colourful;
    shift += band.hueShift * w;
    chroma *= 1 + band.saturation * w;
    level *= 1 + band.luminance * w * 0.7;
  }
  const out = turned(rgb, shift);
  const grey = luma(...out);
  return out.map((v) => (grey + (v - grey) * Math.max(0, chroma)) * level) as Rgb;
}

/** Shares of a picture at which its brightness is read. */
export const SHARES = [0.02, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.98] as const;

export interface Measured {
  /** The brightness that these shares of the picture stay under, 0..1. */
  tones: number[];
  /** Where nearly grey things lean in the dark, the middle and the bright third: towards blue (or yellow, below 0) and towards red (or green). */
  casts: [blue: number, red: number][];
  /** How far colours lie apart, about 0.05 for a dull picture and 0.2 for a loud one. */
  colour: number;
}

/** What a picture measures, from its colours in any order. */
export function measureColors(colors: Colors): Measured {
  const n = colors.length / 3;
  const bright = new Float32Array(n);
  for (let i = 0; i < n; i++) bright[i] = luma(colors[i * 3]!, colors[i * 3 + 1]!, colors[i * 3 + 2]!);
  const sorted = bright.slice().sort();
  const at = (share: number): number => {
    const p = share * (n - 1);
    const i = Math.min(Math.max(0, n - 2), Math.floor(p));
    return n > 1 ? sorted[i]! + (sorted[i + 1]! - sorted[i]!) * (p - i) : (sorted[0] ?? 0);
  };
  const [low, high] = [at(1 / 3), at(2 / 3)];
  const zones = [0, 1, 2].map(() => ({ blue: 0, red: 0, weight: 0 }));
  let [blues, reds, squares] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const y = bright[i]!;
    const [blue, red] = [(colors[i * 3 + 2]! - y) / 1.8556, (colors[i * 3]! - y) / 1.5748];
    const zone = zones[y <= low ? 0 : y <= high ? 1 : 2]!;
    // The light shows in what has no colour of its own. A red wall says nothing about it.
    const weight = 1 / (1 + (blue * blue + red * red) / 0.01);
    zone.blue += blue * weight;
    zone.red += red * weight;
    zone.weight += weight;
    blues += blue;
    reds += red;
    squares += blue * blue + red * red;
  }
  return {
    tones: SHARES.map(at),
    casts: zones.map((z) => [z.blue / (z.weight || 1), z.red / (z.weight || 1)]),
    colour: Math.sqrt(Math.max(0, squares / n - (blues / n) ** 2 - (reds / n) ** 2)),
  };
}

type Dial = 'exposure' | 'contrast' | 'highlights' | 'shadows' | 'whites' | 'blacks' | 'temperature' | 'tint' | 'saturation';
type Limits = Partial<Record<Dial, readonly [least: number, most: number]>>;

/** Turns dials within their limits until the misses are as small as they get. */
function tune(start: ColorGrade, limits: Limits, misses: (grade: ColorGrade) => number[]): ColorGrade {
  const dials = Object.keys(limits) as Dial[];
  const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, v, i) => sum + v * b[i]!, 0);
  // Every dial is held back a little, or two of them would work against each other for nothing.
  const judge = (grade: ColorGrade): number[] => [...misses(grade), ...dials.map((dial) => grade[dial] * (dial === 'exposure' ? 0.006 : 0.015))];
  let best: ColorGrade = { ...start, ...Object.fromEntries(dials.map((dial) => [dial, 0])) };
  let miss = judge(best);
  let error = dot(miss, miss);
  for (let round = 0, damp = 0.01; round < 20 && damp < 1e4; round++) {
    const slopes = dials.map((dial) => {
      const step = best[dial] > 0 ? -0.03 : 0.03;
      return judge({ ...best, [dial]: best[dial] + step }).map((v, i) => (v - miss[i]!) / step);
    });
    const by = solveEquations(slopes.map((a, i) => [...slopes.map((b, k) => dot(a, b) * (i === k ? 1 + damp : 1)), -dot(a, miss)]));
    const next: ColorGrade = { ...best, ...Object.fromEntries(dials.map((dial, i) => [dial, clamp(best[dial] + by[i]!, ...limits[dial]!)])) };
    const there = judge(next);
    const less = error - dot(there, there);
    if (less <= 0) {
      damp *= 5;
      continue;
    }
    const small = less < error * 0.002;
    [best, miss, error, damp] = [next, there, error - less, damp / 4];
    if (small) break;
  }
  return { ...best, ...Object.fromEntries(dials.map((dial) => [dial, Math.round(best[dial] * 100) / 100 || 0])) };
}

/**
 * Settings that make a picture look like another one was measured. `grade` is what the clip has now: its curves, wheels and
 * look stay and are taken into account. `resolve` turns it into what is drawn, `lut` is the table of a look from a file.
 */
export function matched(colors: Colors, wanted: Measured, grade: ColorGrade, resolve: (grade: ColorGrade) => ColorGrade, lut: Lut | null = null): ColorGrade {
  const whole = [-1, 1] as const;
  // Two different places never have the same colours in them. Taking the colour out would hide that and not solve it.
  const dull = wanted.colour < 0.02 ? -1 : -0.4;
  const limits: Limits = { exposure: [-2, 2], contrast: [-0.8, 0.8], highlights: whole, shadows: whole, whites: whole, blacks: whole, temperature: whole, tint: whole, saturation: [dull, 0.4] };
  return tune(grade, limits, (g) => {
    const now = measureColors(gradeColors(resolve(g), colors, lut));
    return [
      ...now.tones.map((v, i) => v - wanted.tones[i]!),
      ...now.casts.flatMap(([blue, red], i) => [(blue - wanted.casts[i]![0]) * 2, (red - wanted.casts[i]![1]) * 2]),
      (now.colour - wanted.colour) * 1.5,
    ];
  });
}

/** Lights to look for: as it should be, a lamp, shade, and tubes. */
const LIGHTS: readonly Rgb[] = [[1, 1, 1], [1.2, 1, 0.65], [0.85, 1, 1.25], [0.92, 1.06, 0.9]];

/** How far a colour lies from grey, as a share of its brightness. */
const off = (r: number, g: number, b: number): number => {
  const y = luma(r, g, b);
  return Math.hypot((b - y) / 1.8556, (r - y) / 1.5748) / y;
};

/** The colour of the light, from things that are nearly grey in it, and 0..1 how sure that is. Nothing darker than `least` is asked. */
function lightOf(colors: Colors, least: number): { light: Rgb; sure: number } {
  const usable: Rgb[] = [];
  for (let i = 0; i < colors.length; i += 3) {
    const rgb: Rgb = [colors[i]!, colors[i + 1]!, colors[i + 2]!];
    if (Math.max(...rgb) < 0.98 && luma(...rgb) > least) usable.push(rgb);
  }
  let best = { light: LIGHTS[0]!, sure: 0 };
  let most = 0;
  for (let light of LIGHTS) {
    let share = 0;
    for (let round = 0; round < 8; round++) {
      let [red, green, blue, weights] = [0, 0, 0, 0];
      for (const [r, g, b] of usable) {
        const weight = Math.exp(-((off(r / light[0], g / light[1], b / light[2]) / 0.05) ** 2));
        red += r * weight;
        green += g * weight;
        blue += b * weight;
        weights += weight;
      }
      share = weights / (usable.length || 1);
      if (share < 0.005) break;
      const y = luma(red, green, blue);
      light = [red / y, green / y, blue / y];
    }
    // A little grey in ordinary light says more than a lot of wood that would be grey under a lamp. And no lamp is as red as a red wall.
    const likely = share * (1 - smooth(0.05, 0.45, off(...light)));
    if (likely <= most) continue;
    most = likely;
    best = { light, sure: smooth(0.01, 0.12, share) * (1 - smooth(0.2, 0.5, off(...light))) };
  }
  return best;
}

/**
 * White balance, exposure, white and black point from the picture itself. It goes part of the way: a night stays a night and
 * an evening stays warm.
 */
export function balanced(colors: Colors): Pick<ColorGrade, 'exposure' | 'whites' | 'blacks' | 'temperature' | 'tint'> {
  const { tones } = measureColors(colors);
  const [dark, middle, bright] = [tones[0]!, tones[4]!, tones[8]!];
  const { light, sure } = lightOf(colors, Math.max(0.03, bright * 0.25));
  const grey = Float32Array.from(light, (v) => v * 0.5);
  const white = tune(neutralGrade(), { temperature: [-0.8, 0.8], tint: [-0.8, 0.8] }, (g) => {
    const [r, green, b] = gradeColors(g, grey);
    return [(r! - green!) * 2 * sure, (b! - green!) * 2 * sure];
  });
  const wanted = {
    dark: dark > 0.05 ? Math.max(0.04, dark - 0.15) : dark,
    middle: middle + (0.45 - middle) * 0.5,
    bright: bright < 0.92 ? Math.min(0.93, bright + 0.3) : bright,
  };
  const { exposure, whites, blacks, temperature, tint } = tune(white, { exposure: [-1, 1], whites: [0, 0.7], blacks: [-0.7, 0] }, (g) => {
    const now = measureColors(gradeColors(g, colors)).tones;
    return [now[4]! - wanted.middle, (now[8]! - wanted.bright) * 0.7, (now[0]! - wanted.dark) * 0.7];
  });
  return { exposure, whites, blacks, temperature, tint };
}
