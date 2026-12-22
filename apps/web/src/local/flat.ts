/**
 * Takes a product off a plain backdrop without any model: learns the backdrop from the borders, then finds for every pixel the
 * lowest tolerance at which it can be reached from outside. White parts inside the product are never reached, however white.
 */
import { findBackdrop, surfaceAt, type Backdrop } from './backdrop';
import { finish } from './edges';
import { boxMean, regionsOf, shrink, smoothed, studyFactor, type Picture } from './pixels';

/** Levels are stored in 0..255 for tolerances of 0..100. */
export const LEVELS_PER_TOLERANCE = 2.5;
/** The brush that has to fit through a gap, so that a pale spot on the edge of a product does not let the flood in. */
const BRUSH = 1 / 420;
/** Slipping through a gap narrower than the brush takes twice the likeness: the square root of two on this scale. */
const NARROW = Math.SQRT2;

export interface Study {
  /** The picture, averaged down by `factor`. Everything below has this size. */
  small: Picture;
  factor: number;
  backdrop: Backdrop;
  /** The backdrop alone, red, green and blue in levels of 0..255. */
  empty: Float32Array;
  /** How unlike the backdrop every pixel is on its own. */
  cost: Uint8Array;
  /** The tolerance at which it goes, times LEVELS_PER_TOLERANCE. */
  level: Uint8Array;
  /** The tolerance that fits this picture, 0..100. */
  tolerance: number;
}

/** 10 levels of difference are a tolerance of 32, 1 is 10: fine steps where white lies on white, coarse ones further up. */
const toLevel = (difference: number): number => Math.min(255, 25 * Math.sqrt(difference));

/**
 * How unlike the backdrop each pixel is. Plain difference counts, but something darker of the same hue that changes slowly is
 * a shadow and nearly free, however dark. The edge of a product changes fast, so it still costs what it should.
 */
export function costs(pixels: Uint16Array, empty: Float32Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  // The same shadow is steeper per pixel in a smaller picture.
  const steepness = 5 * Math.min(1, Math.max(0.5, Math.max(width, height) / 1600));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const left = (x > 0 ? i - 1 : i) * 3;
      const right = (x < width - 1 ? i + 1 : i) * 3;
      const up = (y > 0 ? i - width : i) * 3;
      const down = (y < height - 1 ? i + width : i) * 3;
      let slope = 0;
      for (let c = 0; c < 3; c++) slope += (pixels[right + c]! - pixels[left + c]!) ** 2 + (pixels[down + c]! - pixels[up + c]!) ** 2;
      slope = Math.sqrt(slope / 12) / 16;

      const br = empty[i * 3]!;
      const bg = empty[i * 3 + 1]!;
      const bb = empty[i * 3 + 2]!;
      const dr = pixels[i * 3]! / 16 - br;
      const dg = pixels[i * 3 + 1]! / 16 - bg;
      const db = pixels[i * 3 + 2]! / 16 - bb;
      // Shadows move a colour towards black. On a black backdrop that direction means nothing, hence the 24.
      const long = Math.sqrt((br + 24) ** 2 + (bg + 24) ** 2 + (bb + 24) ** 2);
      const along = -(dr * (br + 24) + dg * (bg + 24) + db * (bb + 24)) / long;
      const hue = Math.sqrt(Math.max(0, dr * dr + dg * dg + db * db - along * along) / 3);
      const shade = along / Math.sqrt(3);
      const plain = Math.sqrt(shade * shade + 2.25 * hue * hue);
      const soft = Math.max(steepness * slope, 2 * hue, shade > 0 ? shade * 0.12 : shade * -0.6);
      out[i] = toLevel(Math.min(plain, soft));
    }
  }
  return out;
}

/** The highest cost on the cheapest way in from the seeds, for every pixel. Without seeds the flood starts at the border. */
export function flood(cost: Uint8Array, width: number, height: number, seeds?: Uint8Array): Uint8Array {
  const level = new Uint8Array(cost.length).fill(255);
  const seen = new Uint8Array(cost.length);
  const next = new Int32Array(cost.length);
  const waiting = new Int32Array(256).fill(-1);
  const visit = (i: number, at: number) => {
    if (seen[i]) return;
    seen[i] = 1;
    const l = Math.max(cost[i]!, at);
    level[i] = l;
    next[i] = waiting[l]!;
    waiting[l] = i;
  };
  for (let i = 0; i < cost.length; i++) {
    const x = i % width;
    if (seeds ? seeds[i] : x === 0 || x === width - 1 || i < width || i >= cost.length - width) visit(i, 0);
  }
  for (let at = 0; at < 256; at++) {
    for (let i = waiting[at]!; i >= 0; i = waiting[at]!) {
      waiting[at] = next[i]!;
      const x = i % width;
      if (x > 0) visit(i - 1, at);
      if (x < width - 1) visit(i + 1, at);
      if (i >= width) visit(i - width, at);
      if (i < cost.length - width) visit(i + width, at);
    }
  }
  return level;
}

/** The highest or lowest value in a square around every pixel. */
export function extreme(values: Uint8Array, width: number, height: number, r: number, highest: boolean): Uint8Array {
  const pass = (from: Uint8Array, step: number, length: number, lines: number, stride: number) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < lines; line++) {
      const start = line * stride;
      for (let i = 0; i < length; i++) {
        let v = from[start + i * step]!;
        for (let k = Math.max(0, i - r), end = Math.min(length - 1, i + r); k <= end; k++) {
          const other = from[start + k * step]!;
          if (highest ? other > v : other < v) v = other;
        }
        to[start + i * step] = v;
      }
    }
    return to;
  };
  return pass(pass(values, 1, width, height, width), width, height, width, 1);
}

/** Tolerances at which a wide brush gets everywhere, and a narrow one where the match is much better. */
function reach(cost: Uint8Array, width: number, height: number): Uint8Array {
  const r = Math.max(1, Math.round(Math.max(width, height) * BRUSH));
  const wide = extreme(flood(extreme(cost, width, height, r, true), width, height), width, height, r, false);
  const narrow = flood(cost, width, height);
  return wide.map((level, i) => Math.min(level, narrow[i]! * NARROW));
}

/** The backdrop is smooth, so it is learned on a copy with about this many pixels. */
const LEARN_PIXELS = 90_000;
const ROUNDS = 12;

/**
 * The whole backdrop as it would look without the product. The surface from the borders comes first. Then what plainly belongs
 * to the backdrop corrects it from place to place, which lets the next round reach a little further into uneven light.
 */
function learn(picture: Picture): { backdrop: Backdrop; empty: Picture3 } {
  const { width, height } = picture;
  const pixels = smoothed(picture);
  const backdrop = findBackdrop(pixels, width, height);
  const surface = new Float32Array(width * height * 3);
  const color = [0, 0, 0];
  for (let i = 0; i < width * height; i++) {
    surfaceAt(backdrop.surface, ((i % width) / (width - 1)) * 2 - 1, (Math.floor(i / width) / (height - 1)) * 2 - 1, color);
    surface.set(color, i * 3);
  }
  const strict = toLevel(Math.max(2.5, 2.5 * backdrop.noise));
  let data = surface;
  let known = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const plain = flood(costs(pixels, data, width, height), width, height).map((level) => (level <= strict ? 1 : 0));
    const size = plain.reduce((sum, is) => sum + is, 0);
    if (size < known * 1.004) break;
    known = size;
    data = corrected(surface, pixels, plain, width, height);
  }
  return { backdrop, empty: { width, height, data } };
}

interface Picture3 {
  width: number;
  height: number;
  /** Red, green, blue. */
  data: Float32Array;
}

/**
 * The surface plus how far the plain pixels nearby are off it. Where there are none nearby, wider and wider surroundings
 * answer, so the correction carries on underneath the product and past the rim of what is known.
 */
function corrected(surface: Float32Array, pixels: Uint16Array, plain: Uint8Array, width: number, height: number): Float32Array {
  const out = surface.slice();
  const known = Float32Array.from(plain);
  const off = [0, 1, 2].map((c) => Float32Array.from(plain, (is, i) => (is ? pixels[i * 3 + c]! / 16 - surface[i * 3 + c]! : 0)));
  const total = Math.max(1, known.reduce((sum, is) => sum + is, 0));
  const change = off.map((plane) => new Float32Array(plane.length).fill(plane.reduce((sum, v) => sum + v, 0) / total));
  const finest = Math.max(2, Math.round(Math.max(width, height) / 80));
  for (let r = finest * 16; r >= finest; r >>= 1) {
    const spread = (values: Float32Array) => boxMean(boxMean(values, width, height, r), width, height, r);
    const weight = spread(known);
    off.forEach((plane, c) => {
      const mean = spread(plane);
      const at = change[c]!;
      for (let i = 0; i < at.length; i++) {
        const w = weight[i]!;
        if (w > 1e-4) at[i]! += (mean[i]! / w - at[i]!) * (w / (w + 0.05));
      }
    });
  }
  for (let i = 0; i < plain.length; i++) for (let c = 0; c < 3; c++) out[i * 3 + c]! += change[c]![i]!;
  return out;
}

/** Bilinear, with the centres of both grids lined up. */
function enlarge({ width: w, height: h, data }: Picture3, factor: number, width: number, height: number): Float32Array {
  if (factor === 1) return data;
  const out = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) / factor - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(h - 1, y0 + 1);
    for (let x = 0; x < width; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) / factor - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w - 1, x0 + 1);
      for (let c = 0; c < 3; c++) {
        const top = data[(y0 * w + x0) * 3 + c]! * (1 - fx + x0) + data[(y0 * w + x1) * 3 + c]! * (fx - x0);
        const bottom = data[(y1 * w + x0) * 3 + c]! * (1 - fx + x0) + data[(y1 * w + x1) * 3 + c]! * (fx - x0);
        out[(y * width + x) * 3 + c] = top * (1 - fy + y0) + bottom * (fy - y0);
      }
    }
  }
  return out;
}

export function study(picture: Picture): Study {
  const factor = studyFactor(picture.width, picture.height);
  const small = shrink(picture, factor);
  const { width, height } = small;
  const tiny = studyFactor(width, height, LEARN_PIXELS);
  const { backdrop, empty: learned } = learn(shrink(small, tiny));
  const empty = enlarge(learned, tiny, width, height);
  const cost = costs(smoothed(small), empty, width, height);
  const level = reach(cost, width, height);
  return { small, factor, backdrop, empty, cost, level, tolerance: suggest(level, width, height, backdrop.share) };
}

/**
 * While the tolerance goes up, first the backdrop disappears, then for a while hardly anything changes, then a piece of the
 * product goes all at once. The best value lies in the quiet stretch before that.
 */
export function suggest(level: Uint8Array, width: number, height: number, share: number): number {
  const goes = new Float64Array(102);
  const border = new Float64Array(102);
  for (let i = 0; i < level.length; i++) {
    const t = Math.min(101, Math.ceil(level[i]! / LEVELS_PER_TOLERANCE));
    goes[t]!++;
    const x = i % width;
    if (x === 0 || x === width - 1 || i < width || i >= level.length - width) border[t]!++;
  }
  let left = level.length;
  let toClear = 0.85 * share * 2 * (width + height);
  let best = { start: 30, length: 0, score: 0 };
  let start = -1;
  let area = 0;
  for (let t = 0; t <= 80; t++) {
    const step = goes[t]! / Math.max(left, level.length * 0.005);
    left -= goes[t]!;
    toClear -= border[t]!;
    if (toClear > 0 || t < 6) continue;
    if (step > 0.03) start = -1;
    else if (start < 0 && step < 0.015) {
      start = t;
      area = left;
    }
    // A long quiet stretch is convincing, but not when next to nothing is left by then.
    const score = start < 0 ? 0 : (t - start + 1) * Math.sqrt(area);
    if (score > best.score) best = { start, length: t - start + 1, score };
  }
  return Math.round(best.start + best.length * 0.4);
}

export interface FlatOptions {
  /** 0..100. Absent: what `study` found. */
  tolerance?: number;
}

/** Specks of the backdrop, dust and compression blocks are smaller than this share of the picture. */
const SPECK = 1 / 25_000;

/** 1 where the backdrop goes. */
export function decide({ small: { width, height }, level, tolerance: found }: Study, { tolerance = found }: FlatOptions = {}): Uint8Array {
  const limit = tolerance * LEVELS_PER_TOLERANCE;
  const gone = level.map((l) => (l <= limit ? 1 : 0));
  const { of, regions } = regionsOf(gone.map((is) => 1 - is), width, height);
  const least = Math.max(6, width * height * SPECK);
  for (let i = 0; i < gone.length; i++) if (!gone[i] && regions[of[i]! - 1]!.size < least) gone[i] = 1;
  return gone;
}

export function cutFlat(picture: Picture, study: Study, options: FlatOptions = {}): Picture {
  const { small, factor, empty, backdrop } = study;
  return finish(picture, { small, factor, gone: decide(study, options), empty, noise: backdrop.noise });
}
