/**
 * Takes a product off a plain backdrop without any model: learns the backdrop from the borders, then finds for every pixel the
 * lowest tolerance at which it can be reached from outside. White parts inside the product are never reached, however white.
 */
import { findBackdrop, roughness, surfaceAt, type Backdrop } from './backdrop';
import { finish } from './edges';
import type { CutPoint } from './index';
import { boxMean, distanceTo, extreme, regionsOf, shrink, smoothed, studyFactor, type Picture } from './pixels';

/** Levels are stored in 0..255 for tolerances of 0..100. */
const LEVELS_PER_TOLERANCE = 2.5;
/** The brush that has to fit through a gap, so that a pale spot on the edge of a product does not let the flood in. */
const BRUSH = 1 / 420;
/** Slipping through a gap narrower than the brush takes twice the likeness: the square root of two on this scale. */
const NARROW = Math.SQRT2;
/** Dust and compression blocks are smaller than this share of the picture. */
const SPECK = 1 / 25_000;
/** An opening smaller than this is left alone. */
const OPENING = 1 / 2_500;
/** The backdrop is smooth, so it is learned on a copy with about this many pixels. */
const LEARN_PIXELS = 90_000;
const ROUNDS = 12;

export interface Study {
  /** The picture, averaged down by `factor`. Everything below has this size. */
  small: Picture;
  factor: number;
  /** See `smoothed`. */
  pixels: Uint16Array;
  backdrop: Backdrop;
  /** The backdrop alone, red, green and blue in levels of 0..255. */
  empty: Float32Array;
  /** How fast the picture changes at each pixel. */
  slope: Uint8Array;
  /** How unlike the backdrop each pixel is on its own. */
  cost: Uint8Array;
  /** The tolerance at which it goes, times LEVELS_PER_TOLERANCE. */
  level: Uint8Array;
  /** The tolerance that fits this picture, 0..100. */
  tolerance: number;
}

export interface FlatOptions {
  /** 0..100: how unlike the backdrop something may be and still go. Absent: what `study` found. */
  tolerance?: number;
  /** Also takes out what shows through openings such as handles. Absent: only openings that are beyond doubt. */
  openings?: boolean;
  /** Places that go although nothing leads there from outside, and places that stay although the flood reached them. */
  points?: readonly CutPoint[];
  /** Keeps the soft shadow as see-through black. */
  shadow?: boolean;
}

/** 1 level of difference is a tolerance of 10, 10 are 32, 100 are 100: fine steps where white lies on white. */
const toLevel = (difference: number): number => Math.min(255, 25 * Math.sqrt(difference));

/** How fast the picture changes, on the scale of `costs`. The same shadow is steeper per pixel in a smaller picture. */
export function slopes(pixels: Uint16Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  const weight = (5 / 16 / Math.sqrt(12)) * Math.min(1, Math.max(0.5, Math.max(width, height) / 1600));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const left = (x > 0 ? i - 1 : i) * 3;
      const right = (x < width - 1 ? i + 1 : i) * 3;
      const up = (y > 0 ? i - width : i) * 3;
      const down = (y < height - 1 ? i + width : i) * 3;
      let sum = 0;
      for (let c = 0; c < 3; c++) {
        const across = pixels[right + c]! - pixels[left + c]!;
        const along = pixels[down + c]! - pixels[up + c]!;
        sum += across * across + along * along;
      }
      out[i] = toLevel(weight * Math.sqrt(sum));
    }
  }
  return out;
}

/**
 * How unlike the backdrop each pixel is. Plain difference counts, but something darker of the same hue that changes slowly is
 * a shadow and nearly free, however dark. The edge of a product changes fast, so it still costs what it should.
 */
export function costs(pixels: Uint16Array, slope: Uint8Array, empty: Float32Array): Uint8Array {
  const out = new Uint8Array(slope.length);
  for (let i = 0, k = 0; i < out.length; i++, k += 3) {
    const br = empty[k]!;
    const bg = empty[k + 1]!;
    const bb = empty[k + 2]!;
    const dr = pixels[k]! / 16 - br;
    const dg = pixels[k + 1]! / 16 - bg;
    const db = pixels[k + 2]! / 16 - bb;
    // Shadows move a colour towards black. On a black backdrop that direction means nothing, hence the 24.
    const r = br + 24;
    const g = bg + 24;
    const b = bb + 24;
    const along = -(dr * r + dg * g + db * b) / Math.sqrt(r * r + g * g + b * b);
    const hue = Math.sqrt(Math.max(0, dr * dr + dg * dg + db * db - along * along) / 3);
    const shade = along / Math.sqrt(3);
    const plain = Math.sqrt(shade * shade + 2.25 * hue * hue);
    const soft = Math.max(2 * hue, shade > 0 ? shade * 0.08 : shade * -0.6);
    out[i] = Math.min(toLevel(plain), Math.max(slope[i]!, toLevel(soft)));
  }
  return out;
}

/** The highest cost on the cheapest way in from the seeds, for every pixel. Without seeds the flood starts at the border. */
export function flood(cost: Uint8Array, width: number, height: number, seeds?: readonly number[]): Uint8Array {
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
  if (seeds) for (const i of seeds) visit(i, 0);
  else {
    for (let x = 0; x < width; x++) {
      visit(x, 0);
      visit(cost.length - 1 - x, 0);
    }
    for (let y = 0; y < height; y++) {
      visit(y * width, 0);
      visit(y * width + width - 1, 0);
    }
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

/** Tolerances at which a wide brush gets everywhere, and a narrow one where the match is much better. */
function reach(cost: Uint8Array, width: number, height: number): Uint8Array {
  const r = Math.max(1, Math.round(Math.max(width, height) * BRUSH));
  const wide = extreme(flood(extreme(cost, width, height, r, true), width, height), width, height, r, false);
  const narrow = flood(cost, width, height);
  return wide.map((level, i) => Math.min(level, narrow[i]! * NARROW));
}

interface Colors {
  width: number;
  height: number;
  /** Red, green, blue. */
  data: Float32Array;
}

/**
 * The whole backdrop as it would look without the product. The surface from the borders comes first. Then what plainly belongs
 * to the backdrop corrects it from place to place, which lets the next round reach a little further into uneven light.
 */
function learn(picture: Picture): { backdrop: Backdrop; empty: Colors } {
  const { width, height } = picture;
  const pixels = smoothed(picture);
  const slope = slopes(pixels, width, height);
  const backdrop = findBackdrop(pixels, width, height);
  const surface = new Float32Array(width * height * 3);
  const color = [0, 0, 0];
  for (let i = 0; i < width * height; i++) {
    surfaceAt(backdrop.surface, ((i % width) / (width - 1)) * 2 - 1, (Math.floor(i / width) / (height - 1)) * 2 - 1, color);
    surface.set(color, i * 3);
  }
  const strict = toLevel(Math.max(2.5, 2.5 * backdrop.noise));
  let data: Float32Array = surface;
  let known = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const plain = flood(costs(pixels, slope, data), width, height).map((level) => (level <= strict ? 1 : 0));
    const size = plain.reduce((sum, is) => sum + is, 0);
    if (size < known * 1.004 || size === 0) break;
    known = size;
    data = corrected(surface, pixels, plain, width, height);
  }
  return { backdrop, empty: { width, height, data } };
}

/**
 * The surface plus how far the plain pixels nearby are off it. Where there are none nearby, wider and wider surroundings
 * answer, so the correction carries on underneath the product and past the rim of what is known.
 */
function corrected(surface: Float32Array, pixels: Uint16Array, plain: Uint8Array, width: number, height: number): Float32Array {
  const known = Float32Array.from(plain);
  const off = [0, 1, 2].map((c) => Float32Array.from(plain, (is, i) => (is ? pixels[i * 3 + c]! / 16 - surface[i * 3 + c]! : 0)));
  const total = known.reduce((sum, is) => sum + is, 0);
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
  return surface.map((v, k) => v + change[k % 3]![(k / 3) | 0]!);
}

/** Bilinear, with the centres of both grids lined up. */
function enlarge({ width: w, height: h, data }: Colors, factor: number, width: number, height: number): Float32Array {
  if (factor === 1) return data;
  const out = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) / factor - 0.5));
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const above = y0 * w;
    const below = Math.min(h - 1, y0 + 1) * w;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) / factor - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w - 1, x0 + 1);
      const tx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const top = data[(above + x0) * 3 + c]! * (1 - tx) + data[(above + x1) * 3 + c]! * tx;
        const bottom = data[(below + x0) * 3 + c]! * (1 - tx) + data[(below + x1) * 3 + c]! * tx;
        out[(y * width + x) * 3 + c] = top * (1 - ty) + bottom * ty;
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
  const pixels = smoothed(small);
  const slope = slopes(pixels, width, height);
  const cost = costs(pixels, slope, empty);
  const level = reach(cost, width, height);
  return { small, factor, pixels, backdrop, empty, slope, cost, level, tolerance: suggest(level, width, height, backdrop.share) };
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

/** What can be reached from the seeds without crossing anything above the limit. */
function wander(cost: Uint8Array, width: number, seeds: readonly number[], limit: number, free: (i: number) => boolean, seen = new Uint8Array(cost.length)): number[] {
  const found: number[] = [];
  const add = (i: number) => {
    if (seen[i] || cost[i]! > limit || !free(i)) return;
    seen[i] = 1;
    found.push(i);
  };
  seeds.forEach(add);
  for (let at = 0; at < found.length; at++) {
    const i = found[at]!;
    const x = i % width;
    if (x > 0) add(i - 1);
    if (x < width - 1) add(i + 1);
    if (i >= width) add(i - width);
    if (i < cost.length - width) add(i + width);
  }
  return found;
}

/**
 * What shows through handles and straps. From its colour alone a white label or a shirt looks the same, so without being told
 * to, only places are opened that lie close to the outside, hold nothing and are as smooth as light on an empty backdrop.
 */
function openUp({ small: { width, height, data }, empty, cost, backdrop: { noise } }: Study, gone: Uint8Array, limit: number, all: boolean): void {
  const off = (i: number) => (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]! - empty[i * 3]! - empty[i * 3 + 1]! - empty[i * 3 + 2]!) / 3;
  const apart = (i: number) => Math.hypot(data[i * 4]! - empty[i * 3]!, data[i * 4 + 1]! - empty[i * 3 + 1]!, data[i * 4 + 2]! - empty[i * 3 + 2]!) / Math.sqrt(3);
  const close = Math.max(4, (all ? 6 : 4) * noise);
  const long = Math.max(width, height);
  const depth = distanceTo(gone, width, height);

  const certain = (opening: readonly number[]): boolean => {
    const place = new Uint8Array(gone.length);
    for (const i of opening) place[i] = 1;
    // Compression and blur make the rim uneven. What counts is the middle: cloth and paper have shades there, a gap has none.
    const middle = opening.filter((i) => place[i - 2] && place[i + 2] && place[i - 2 * width] && place[i + 2 * width]);
    const judged = middle.length >= 12 ? middle : opening;
    const mean = judged.reduce((sum, i) => sum + off(i), 0) / judged.length;
    const depths = opening.map((i) => depth[i]!).sort((x, y) => x - y);
    if (mean < -1.5 - noise) return false;
    // Light often peaks right behind the product, so a large gap may be brighter than the backdrop around suggests.
    const large = opening.length >= gone.length * 0.003;
    if (mean > (large ? 8 : 1.5 + 2 * noise) || depths[depths.length >> 1]! > long / 12) return false;
    const some = judged.filter((_, k) => k % Math.ceil(judged.length / 3000) === 0);
    const rough = roughness(some.flatMap((i) => [i % width, (i / width) | 0]), some.flatMap((i) => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!]));
    return rough <= Math.max(large ? 1.3 : 0, 0.3 + 0.9 * noise) && islands(opening, width, height, (i) => apart(i) > 2 * close) <= opening.length * 0.005;
  };

  const alike = gone.map((is, i) => (!is && apart(i) <= close ? 1 : 0));
  const tried = new Uint8Array(gone.length);
  const least = gone.length * (all ? OPENING / 2 : OPENING);
  for (let first = 0; first < gone.length; first++) {
    if (!alike[first] || tried[first] || cost[first]! > limit) continue;
    const opening = wander(cost, width, [first], limit, (i) => !gone[i], tried);
    if (opening.length < least || !(all || certain(opening))) continue;
    for (const i of opening) gone[i] = 1;
    // What is left inside is the same backdrop behind a faint step in the light, so there the tolerance counts double.
    for (const i of wander(cost, width, beside(opening, width, gone), limit * Math.SQRT2, (k) => !gone[k] && apart(k) <= 2 * close)) gone[i] = 1;
  }

  // Bits of backdrop caught between hairs right at the outline are too small to judge, and too small to do harm.
  const { of, regions } = regionsOf(alike.map((is, i) => (is && !gone[i] ? 1 : 0)), width, height);
  const deepest = new Float32Array(regions.length);
  for (let i = 0; i < of.length; i++) if (of[i]) deepest[of[i]! - 1] = Math.max(deepest[of[i]! - 1]!, depth[i]!);
  for (let i = 0; i < of.length; i++) if (of[i] && deepest[of[i]! - 1]! <= long / 150 && regions[of[i]! - 1]!.size < least) gone[i] = 1;
}

/** Kept pixels right next to a place. */
function beside(place: readonly number[], width: number, gone: Uint8Array): number[] {
  return place.flatMap((i) => [i - 1, i + 1, i - width, i + width].filter((k) => k >= 0 && k < gone.length && !gone[k]));
}

/** Pixels of another colour that a place surrounds, such as the letters on a label. */
function islands(place: readonly number[], width: number, height: number, other: (i: number) => boolean): number {
  const rest = new Uint8Array(width * height).fill(1);
  for (const i of place) rest[i] = 0;
  const { of, regions } = regionsOf(rest, width, height);
  const least = Math.max(8, rest.length * SPECK);
  return of.reduce((sum, id, i) => sum + (id > 0 && !regions[id - 1]!.touchesBorder && regions[id - 1]!.size >= least && other(i) ? 1 : 0), 0);
}

const indexOf = (point: CutPoint, width: number, height: number): number =>
  Math.min(height - 1, Math.max(0, Math.floor(point.y * height))) * width + Math.min(width - 1, Math.max(0, Math.floor(point.x * width)));

/** The place around a click that looks like it, within the tolerance. */
function placeLike({ small: { width }, pixels, slope, cost }: Study, at: number, limit: number, gone: Uint8Array): number[] {
  const own = cost[at]! <= limit ? cost : costs(pixels, slope, new Float32Array(pixels.length).map((_, k) => pixels[at * 3 + (k % 3)]! / 16));
  return wander(own, width, [at], limit, (i) => !gone[i]);
}

/** The place around a click as far as the faintest edge that still keeps it apart from the open backdrop. */
function placeWithin({ small: { width, height }, slope }: Study, at: number, gone: Uint8Array): number[] {
  const level = flood(slope, width, height, [at]);
  let leak = 255;
  for (let i = 0; i < level.length; i++) {
    const x = i % width;
    if (gone[i] && (x === 0 || x === width - 1 || i < width || i >= level.length - width)) leak = Math.min(leak, level[i]!);
  }
  return wander(slope, width, [at], leak - 1, (i) => Boolean(gone[i]));
}

/** 1 where the backdrop goes. */
export function decide(found: Study, { tolerance = found.tolerance, openings, points = [] }: FlatOptions = {}): Uint8Array {
  const { width, height } = found.small;
  const limit = tolerance * LEVELS_PER_TOLERANCE;
  const gone = found.level.map((level) => (level <= limit ? 1 : 0));
  const { of, regions } = regionsOf(gone.map((is) => 1 - is), width, height);
  const least = Math.max(6, gone.length * SPECK);
  for (let i = 0; i < gone.length; i++) if (!gone[i] && regions[of[i]! - 1]!.size < least) gone[i] = 1;

  const outside = gone.slice();
  // Twice, because one opening can bring the next one close to the outside, as with a small handle inside a large one.
  if (openings !== false) for (let round = 0; round < 2; round++) openUp(found, gone, limit, openings === true);
  for (const point of points) {
    const at = indexOf(point, width, height);
    if (point.keep === !gone[at]) continue;
    const place = !point.keep ? placeLike(found, at, limit, gone) : outside[at] ? placeWithin(found, at, gone) : wander(gone.map((is) => 1 - is), width, [at], 0, (i) => !outside[i]);
    for (const i of place) gone[i] = point.keep ? 0 : 1;
  }
  return gone;
}

/** How dark the shadow on the backdrop is, 0..1. It carries on a little way underneath the product. */
function shadowOn({ small: { width, height }, pixels, empty, backdrop: { noise } }: Study, gone: Uint8Array): Float32Array {
  const strength = Float32Array.from(gone, (is, i) => {
    if (!is) return 0;
    const k = i * 3;
    const light = empty[k]! + empty[k + 1]! + empty[k + 2]!;
    const lost = light - (pixels[k]! + pixels[k + 1]! + pixels[k + 2]!) / 16;
    // Unevenness that is not a shadow fades out instead of leaving a veil.
    const floor = 3 * (1.5 + 2 * noise);
    return lost <= floor ? 0 : Math.min(1, ((lost - floor) / Math.max(1, light - floor)) * Math.min(1, lost / (3 * floor) + 0.5));
  });
  const seen = boxMean(Float32Array.from(gone), width, height, 3);
  const mean = boxMean(strength, width, height, 3);
  return boxMean(strength.map((v, i) => (gone[i] ? v : seen[i]! > 0 ? mean[i]! / seen[i]! : 0)), width, height, 1);
}

export function cutFlat(picture: Picture, found: Study, options: FlatOptions = {}): Picture {
  const { small, factor, empty, backdrop } = found;
  const gone = decide(found, options);
  return finish(picture, { small, factor, gone, empty, noise: backdrop.noise, ...(options.shadow ? { shadow: shadowOn(found, gone) } : {}) });
}

export interface Problem {
  message: string;
  hint: string;
}

const OTHER_WAY = 'Use "Click to select" for this picture, or a photo taken in front of one even color.';

/** Why this picture cannot be cut out this way, or null when it can. */
export function problemWith({ small: { width, height, data }, backdrop, level }: Study, gone: Uint8Array): Problem | null {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 128) clear++;
  if (clear > level.length * 0.02) return { message: 'This picture already has a see-through background.', hint: 'Use it as it is.' };
  if (backdrop.share < 0.5) return { message: 'There is no plain backdrop around this picture.', hint: OTHER_WAY };
  if (backdrop.noise > 7.5) return { message: 'The backdrop has too much pattern or grain to be told apart from the product.', hint: OTHER_WAY };
  const left = gone.reduce((sum, is) => sum + 1 - is, 0);
  if (left > gone.length * 0.98) return { message: 'Hardly anything of this picture looks like a backdrop.', hint: OTHER_WAY };
  if (left < gone.length * 0.0005) return { message: 'The product has nearly the same color as its backdrop, so all of it would disappear.', hint: 'Lower the tolerance, or use "Click to select".' };
  const kept = (i: number) => !gone[i];
  const sides: [string, number, number, number][] = [['bottom', gone.length - width, 1, width], ['top', 0, 1, width], ['left', 0, width, height], ['right', width - 1, width, height]];
  for (const [side, start, step, length] of sides) {
    const stays = Array.from({ length }, (_, i) => kept(start + i * step));
    if (stays[0] && stays[length - 1] && stays.filter(Boolean).length > length * 0.8) {
      return { message: `The backdrop is not the same all around: something else runs along the ${side}, perhaps a floor or a table.`, hint: OTHER_WAY };
    }
  }
  return null;
}
