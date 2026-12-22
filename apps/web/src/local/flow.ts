/**
 * Finds out how a picture moved from one frame to the next: distinct points, where each of them went, and the one movement
 * most of them agree on. Only arithmetic on grey pictures, so it runs in a worker and in a test alike.
 */
import type { Picture } from './pixels';

/** One number per pixel, 0..255. Positions count from the middle of the first pixel. */
export interface Grey {
  width: number;
  height: number;
  data: Float32Array;
}

/** The picture itself first, then copies of half the size each. */
export type Pyramid = readonly Grey[];

export interface Point {
  x: number;
  y: number;
}

/** Turned and enlarged around the origin, then moved: x' = a·x - b·y + x, y' = b·x + a·y + y. */
export interface Move {
  a: number;
  b: number;
  x: number;
  y: number;
}

export function greyOf({ width, height, data }: Picture): Grey {
  const out = new Float32Array(width * height);
  for (let i = 0, k = 0; i < out.length; i++, k += 4) out[i] = 0.299 * data[k]! + 0.587 * data[k + 1]! + 0.114 * data[k + 2]!;
  return { width, height, data: out };
}

function half({ width, height, data }: Grey): Grey {
  const [w, h] = [(width + 1) >> 1, (height + 1) >> 1];
  const across = new Float32Array(w * height);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < w; x++) {
      const at = x * 2;
      const [l2, l1, r1, r2] = [at > 1 ? at - 2 : 0, at > 0 ? at - 1 : 0, at + 1 < width ? at + 1 : width - 1, at + 2 < width ? at + 2 : width - 1];
      across[y * w + x] = (data[row + l2]! + data[row + r2]! + 4 * (data[row + l1]! + data[row + r1]!) + 6 * data[row + at]!) / 16;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const at = y * 2;
    const [u2, u1, d1, d2] = [at > 1 ? at - 2 : 0, at > 0 ? at - 1 : 0, at + 1 < height ? at + 1 : height - 1, at + 2 < height ? at + 2 : height - 1].map((v) => v * w) as [number, number, number, number];
    for (let x = 0; x < w; x++) out[y * w + x] = (across[u2 + x]! + across[d2 + x]! + 4 * (across[u1 + x]! + across[d1 + x]!) + 6 * across[at * w + x]!) / 16;
  }
  return { width: w, height: h, data: out };
}

export function pyramid(grey: Grey, levels: number): Pyramid {
  const out = [grey];
  while (out.length < levels && Math.min(out[out.length - 1]!.width, out[out.length - 1]!.height) > 24) out.push(half(out[out.length - 1]!));
  return out;
}

/** The value between pixels. Past the border the last pixel goes on. */
export function sample({ width, height, data }: Grey, x: number, y: number): number {
  const [cx, cy] = [x < 0 ? 0 : x > width - 1.001 ? width - 1.001 : x, y < 0 ? 0 : y > height - 1.001 ? height - 1.001 : y];
  const [ix, iy] = [cx | 0, cy | 0];
  const [fx, fy] = [cx - ix, cy - iy];
  const i = iy * width + ix;
  return (data[i]! * (1 - fx) + data[i + 1]! * fx) * (1 - fy) + (data[i + width]! * (1 - fx) + data[i + width + 1]! * fx) * fy;
}

/** 16 by 9 areas of a picture, enough to tell one shot from another. */
export function glance(picture: Pyramid): Float32Array {
  const { width, height, data } = picture[picture.length - 1]!;
  const out = new Float32Array(144);
  const count = new Float32Array(144);
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * 9) / height) * 16;
    for (let x = 0; x < width; x++) {
      const at = row + Math.floor((x * 16) / width);
      out[at]! += data[y * width + x]!;
      count[at]!++;
    }
  }
  return out.map((v, i) => v / (count[i]! || 1));
}

/** Whether two frames that follow each other show something else. */
export const isCut = (before: Float32Array, now: Float32Array): boolean => now.reduce((sum, v, i) => sum + Math.abs(v - before[i]!), 0) / now.length > 28;

// ---------------------------------------------------------------------------------------------------------------------
// Points worth following

interface Search {
  /** Which positions may be looked at. */
  inside?: (x: number, y: number) => boolean;
  /** Pixels to search, clipped to the picture. */
  area?: { left: number; top: number; right: number; bottom: number };
  most: number;
  /** Pixels between two points. */
  apart: number;
  /** Points that are followed already. New ones keep away from them. */
  taken?: readonly Point[];
}

/** Corners and spots: places that look different in every direction, the most distinct first. */
export function corners({ width, height, data }: Grey, { inside, area, most, apart, taken = [] }: Search): Point[] {
  const edge = 4;
  const [left, top] = [Math.max(edge, Math.floor(area?.left ?? 0)), Math.max(edge, Math.floor(area?.top ?? 0))];
  const [w, h] = [Math.min(width - edge, Math.ceil(area?.right ?? width)) - left, Math.min(height - edge, Math.ceil(area?.bottom ?? height)) - top];
  if (w < 3 || h < 3) return [];
  // Sums of the squared slopes over 7 by 7 pixels, by running totals.
  const r = 3;
  const [wide, tall] = [w + 2 * r, h + 2 * r];
  const totals = [0, 1, 2].map(() => new Float64Array((wide + 1) * (tall + 1)));
  const [xx, xy, yy] = totals as [Float64Array, Float64Array, Float64Array];
  for (let y = 0; y < tall; y++) {
    let [a, b, c] = [0, 0, 0];
    for (let x = 0; x < wide; x++) {
      const [px, py] = [Math.min(width - 2, Math.max(1, left - r + x)), Math.min(height - 2, Math.max(1, top - r + y))];
      const i = py * width + px;
      const [gx, gy] = [(data[i + 1]! - data[i - 1]!) / 2, (data[i + width]! - data[i - width]!) / 2];
      a += gx * gx;
      b += gx * gy;
      c += gy * gy;
      const at = (y + 1) * (wide + 1) + x + 1;
      xx[at] = xx[at - wide - 1]! + a;
      xy[at] = xy[at - wide - 1]! + b;
      yy[at] = yy[at - wide - 1]! + c;
    }
  }
  const size = 2 * r + 1;
  const over = (t: Float64Array, x: number, y: number) => t[(y + size) * (wide + 1) + x + size]! - t[y * (wide + 1) + x + size]! - t[(y + size) * (wide + 1) + x]! + t[y * (wide + 1) + x]!;
  const strength = new Float32Array(w * h);
  let best = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (inside && !inside(left + x, top + y)) continue;
      const [a, b, c] = [over(xx, x, y), over(xy, x, y), over(yy, x, y)];
      const low = (a + c - Math.sqrt((a - c) * (a - c) + 4 * b * b)) / 2 / (size * size);
      strength[y * w + x] = low;
      if (low > best) best = low;
    }
  }
  const floor = Math.max(0.6, best * 0.01);
  const found: { x: number; y: number; low: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const low = strength[y * w + x]!;
      if (low < floor) continue;
      // Only the top of each hill.
      if ((x > 0 && strength[y * w + x - 1]! >= low) || (x < w - 1 && strength[y * w + x + 1]! > low) || (y > 0 && strength[(y - 1) * w + x]! >= low) || (y < h - 1 && strength[(y + 1) * w + x]! > low)) continue;
      found.push({ x: left + x, y: top + y, low });
    }
  }
  found.sort((a, b) => b.low - a.low);
  // Squares as large as the distance: whoever is too close is in this one or one beside it.
  const near = new Map<number, Point[]>();
  const key = (p: Point) => Math.floor(p.y / apart) * 4096 + Math.floor(p.x / apart);
  const put = (p: Point) => near.set(key(p), [...(near.get(key(p)) ?? []), p]);
  taken.forEach(put);
  const out: Point[] = [];
  for (const { x, y } of found) {
    if (out.length >= most) break;
    const at = key({ x, y });
    if ([-4097, -4096, -4095, -1, 0, 1, 4095, 4096, 4097].some((by) => near.get(at + by)?.some((p) => Math.hypot(p.x - x, p.y - y) < apart))) continue;
    put({ x, y });
    out.push({ x, y });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Where a point went

const REACH = 8;
const SIDE = 2 * REACH + 1;
const patch = new Float32Array((SIDE + 2) * (SIDE + 2));

/** Moves one point from one picture into the other, coarse to fine. Null when there is nothing to hold on to. `guess` is where it probably is. */
function follow(from: Pyramid, to: Pyramid, point: Point, guess: Point): Point | null {
  let [dx, dy] = [guess.x - point.x, guess.y - point.y];
  for (let level = Math.min(from.length, to.length) - 1; level >= 0; level--) {
    const scale = 2 ** level;
    const [now, next] = [from[level]!, to[level]!];
    const [px, py] = [point.x / scale, point.y / scale];
    const wide = SIDE + 2;
    for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) patch[y * wide + x] = sample(now, px + x - REACH - 1, py + y - REACH - 1);
    let [sx, sy, sxx, sxy, syy] = [0, 0, 0, 0, 0];
    for (let y = 1; y <= SIDE; y++) {
      for (let x = 1; x <= SIDE; x++) {
        const i = y * wide + x;
        const [gx, gy] = [(patch[i + 1]! - patch[i - 1]!) / 2, (patch[i + wide]! - patch[i - wide]!) / 2];
        sx += gx;
        sy += gy;
        sxx += gx * gx;
        sxy += gx * gy;
        syy += gy * gy;
      }
    }
    const n = SIDE * SIDE;
    // Without the mean, a change of light between the two pictures does not matter.
    const [a, b, c] = [sxx - (sx * sx) / n, sxy - (sx * sy) / n, syy - (sy * sy) / n];
    const area = a * c - b * b;
    const low = (a + c - Math.sqrt((a - c) * (a - c) + 4 * b * b)) / 2 / n;
    if (low < 0.12) {
      if (level) continue;
      return null;
    }
    let [mx, my] = [dx / scale, dy / scale];
    for (let turn = 0; turn < 12; turn++) {
      let [sum, ex, ey] = [0, 0, 0];
      for (let y = 1; y <= SIDE; y++) {
        for (let x = 1; x <= SIDE; x++) {
          const i = y * wide + x;
          const off = patch[i]! - sample(next, px + mx + x - REACH - 1, py + my + y - REACH - 1);
          sum += off;
          ex += (off * (patch[i + 1]! - patch[i - 1]!)) / 2;
          ey += (off * (patch[i + wide]! - patch[i - wide]!)) / 2;
        }
      }
      ex -= (sum * sx) / n;
      ey -= (sum * sy) / n;
      const [ux, uy] = [(c * ex - b * ey) / area, (a * ey - b * ex) / area];
      mx += ux;
      my += uy;
      if (Math.abs(ux) + Math.abs(uy) < 0.01) break;
    }
    // A jump far beyond the patch is a mistake, not a movement.
    if (Math.abs(mx - dx / scale) + Math.abs(my - dy / scale) > REACH * 2.5) return null;
    [dx, dy] = [mx * scale, my * scale];
  }
  const out = { x: point.x + dx, y: point.y + dy };
  const [{ width, height }] = to as [Grey];
  return out.x < 0 || out.y < 0 || out.x > width - 1 || out.y > height - 1 ? null : out;
}

/** Where the points went. A point that does not find its way back is null: it was covered, or looks like its surroundings. */
export function flow(from: Pyramid, to: Pyramid, points: readonly Point[], guess: (p: Point) => Point = (p) => p, slack = 0.8): (Point | null)[] {
  return points.map((point) => {
    const there = follow(from, to, point, guess(point));
    const back = there && follow(to, from, there, point);
    return back && Math.hypot(back.x - point.x, back.y - point.y) < slack ? there : null;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// What they agree on

export interface Pair {
  from: Point;
  to: Point;
}

export const STAY: Move = { a: 1, b: 0, x: 0, y: 0 };
export const moved = ({ a, b, x, y }: Move, p: Point): Point => ({ x: a * p.x - b * p.y + x, y: b * p.x + a * p.y + y });

/** The movement that fits these pairs best. With `turns` off they only move together. */
export function fit(pairs: readonly Pair[], turns = true): Move {
  let [fx, fy, tx, ty] = [0, 0, 0, 0];
  for (const { from, to } of pairs) {
    fx += from.x;
    fy += from.y;
    tx += to.x;
    ty += to.y;
  }
  const n = Math.max(1, pairs.length);
  [fx, fy, tx, ty] = [fx / n, fy / n, tx / n, ty / n];
  let [dot, cross, size] = [0, 0, 0];
  if (turns) {
    for (const { from, to } of pairs) {
      const [px, py, qx, qy] = [from.x - fx, from.y - fy, to.x - tx, to.y - ty];
      dot += px * qx + py * qy;
      cross += px * qy - py * qx;
      size += px * px + py * py;
    }
  }
  const [a, b] = size > 1e-6 ? [dot / size, cross / size] : [1, 0];
  return { a, b, x: tx - (a * fx - b * fy), y: ty - (b * fx + a * fy) };
}

/** The movement that most pairs share, and those pairs. The same input always gives the same answer. */
export function agree(pairs: readonly Pair[], tolerance: number, turns = true): { move: Move; pairs: Pair[] } | null {
  if (pairs.length < 2) return null;
  let seed = 1;
  const pick = () => pairs[(seed = (seed * 48271) % 2147483647) % pairs.length]!;
  const close = (move: Move, limit: number) => pairs.filter(({ from, to }) => {
    const p = moved(move, from);
    return Math.hypot(p.x - to.x, p.y - to.y) < limit;
  });
  let best: Pair[] = [];
  for (let i = 0; i < 120 && best.length < pairs.length * 0.95; i++) {
    const [one, two] = [pick(), pick()];
    if (turns && Math.hypot(one.from.x - two.from.x, one.from.y - two.from.y) < 12) continue;
    const found = close(fit(turns ? [one, two] : [one], turns), tolerance);
    if (found.length > best.length) best = found;
  }
  if (best.length < 2) return null;
  let move = fit(best, turns);
  for (let i = 0; i < 3; i++) {
    const nearer = close(move, tolerance * (i < 2 ? 1 : 0.7));
    if (nearer.length < Math.max(2, best.length / 2)) break;
    best = nearer;
    move = fit(best, turns);
  }
  return { move, pairs: best };
}
