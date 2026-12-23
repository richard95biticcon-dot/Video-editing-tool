/**
 * The outline of a thing, kept as how far every place is from its edge. In that form it can be carried into another picture with the
 * movement of the thing, and one shape can turn into another on the way there.
 */
import type { CutPoint } from './index';
import type { Mask } from './object';
import { leanAt } from './portrait';
import { between, type Place } from './tracker';

/** A part of a picture in its pixels, counted from the middle of the first one: a whole picture begins at -0.5. */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Outline {
  /** What was looked at. */
  area: Area;
  /** Which of its sides are those of the picture and touch the thing, so that nobody knows how it goes on there: left, top, right, bottom. */
  open: readonly [boolean, boolean, boolean, boolean];
  /** Where the thing was in that picture. */
  place: Place;
  columns: number;
  rows: number;
  /** Pixels of the picture to the edge, positive inside. */
  depth: Float32Array;
}

const FAR = 1e9;

/** Squared distance to the closest marked place along one line, in place (Felzenszwalb and Huttenlocher). */
function sweep(values: Float32Array, start: number, step: number, length: number, line: Float64Array, hull: Int32Array, from: Float64Array): void {
  for (let i = 0; i < length; i++) line[i] = values[start + i * step]!;
  let k = 0;
  hull[0] = 0;
  from[0] = -Infinity;
  from[1] = Infinity;
  for (let q = 1; q < length; q++) {
    const meet = (p: number) => (line[q]! + q * q - (line[p]! + p * p)) / (2 * (q - p));
    let s = meet(hull[k]!);
    while (s <= from[k]!) s = meet(hull[--k]!);
    hull[++k] = q;
    from[k] = s;
    from[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < length; q++) {
    while (from[k + 1]! < q) k++;
    values[start + q * step] = (q - hull[k]!) ** 2 + line[hull[k]!]!;
  }
}

/** How far the closest place is at which `inside` is `side`. */
function distances(inside: Uint8Array, side: number, width: number, height: number): Float32Array {
  const out = Float32Array.from(inside, (v) => (v === side ? 0 : FAR));
  const most = Math.max(width, height);
  const [line, hull, from] = [new Float64Array(most), new Int32Array(most), new Float64Array(most + 1)];
  for (let x = 0; x < width; x++) sweep(out, x, width, height, line, hull, from);
  for (let y = 0; y < height; y++) sweep(out, y * width, 1, width, line, hull, from);
  return out.map(Math.sqrt);
}

/** Steps of the grid to the edge of a mask, positive inside. */
export function depthOf(data: ArrayLike<number>, width: number, height: number): Float32Array {
  const inside = Uint8Array.from(data, (v) => (v >= 0.5 ? 1 : 0));
  const [out, into] = [distances(inside, 0, width, height), distances(inside, 1, width, height)];
  const longest = width + height;
  return out.map((v, i) => (inside[i] ? Math.min(longest, v) - 0.5 : 0.5 - Math.min(longest, into[i]!)));
}

/** `sides` are those of the area where the picture ends. */
export function outlineOf({ width, height, data }: Mask, area: Area, sides: Outline['open'], place: Place): Outline {
  const size = area.width / width;
  const along = (start: number, step: number, length: number) => Array.from({ length }, (_, i) => data[start + i * step]!).some((v) => v >= 0.5);
  const touched = [along(0, width, height), along(0, 1, width), along(width - 1, width, height), along((height - 1) * width, 1, width)];
  const [left, top, right, bottom] = sides.map((side, i) => side && touched[i]!) as [boolean, boolean, boolean, boolean];
  return { area, open: [left, top, right, bottom], place, columns: width, rows: height, depth: depthOf(data, width, height).map((v) => v * size) };
}

/** Which sides of an area are those of the picture. */
export const openSides = ({ x, y, width: w, height: h }: Area, width: number, height: number): Outline['open'] => [x <= -0.4, y <= -0.4, x + w >= width - 0.6, y + h >= height - 0.6];

/** What is said of a place nobody has seen counts next to nothing beside what was seen. */
const HARDLY = 0.02;

/** How deep in the thing a place is, and how much that counts. */
function depthAt({ area, open, columns, rows, depth }: Outline, x: number, y: number, out: { depth: number; counts: number }): void {
  const [u, v] = [((x - area.x) * columns) / area.width - 0.5, ((y - area.y) * rows) / area.height - 0.5];
  const [cu, cv] = [u < 0 ? 0 : u > columns - 1.001 ? columns - 1.001 : u, v < 0 ? 0 : v > rows - 1.001 ? rows - 1.001 : v];
  const [ix, iy] = [cu | 0, cv | 0];
  const [fx, fy] = [cu - ix, cv - iy];
  const i = iy * columns + ix;
  const here = (depth[i]! * (1 - fx) + depth[i + 1]! * fx) * (1 - fy) + (depth[i + columns]! * (1 - fx) + depth[i + columns + 1]! * fx) * fy;
  const beyond = Math.hypot(u - cu, v - cv) - 1;
  if (beyond <= 0) {
    out.depth = here;
    out.counts = 1;
    return;
  }
  const unseen = (u < 0 && open[0]) || (v < 0 && open[1]) || (u > columns - 1 && open[2]) || (v > rows - 1 && open[3]);
  out.depth = unseen ? here : Math.min(here, 0) - (beyond * area.width) / columns;
  out.counts = unseen ? HARDLY : 1;
}

const sizeOf = ({ width, height }: Place): number => Math.sqrt(width * height);

/** Pixels over which an edge goes from nothing to all. */
const SOFT = 1.5;

/** The shape of a thing at one look, or between two: some of the one, some of the other. */
export class Shape {
  /** With two looks `lean` says for every dot of a portrait how much the second one counts there. */
  constructor(private readonly looks: readonly [Outline] | readonly [Outline, Outline], private readonly lean?: Float32Array) {}

  /** How deep in the thing a pixel of a picture is, when it is at this place. */
  at(place: Place): (x: number, y: number) => number {
    const looks = this.looks.map((look) => ({ look, back: between(place, look.place), size: sizeOf(place) / sizeOf(look.place) }));
    const lean = this.lean && leanAt(this.lean, place);
    const at = { depth: 0, counts: 0 };
    return (x, y) => {
      const second = lean ? lean(x, y) : 0;
      let [sum, weights] = [0, 0];
      for (let i = 0; i < looks.length; i++) {
        const { look, back, size } = looks[i]!;
        depthAt(look, back.a * x - back.b * y + back.x, back.b * x + back.a * y + back.y, at);
        const weight = ((i ? second : 1 - second) + 1e-4) * at.counts;
        sum += at.depth * size * weight;
        weights += weight;
      }
      return sum / weights;
    };
  }

  /** The same for places `step` apart, row by row. */
  grid(place: Place, left: number, top: number, step: number, columns: number, rows: number): Float32Array {
    const out = new Float32Array(columns * rows);
    const depth = this.at(place);
    for (let row = 0, i = 0; row < rows; row++) for (let column = 0; column < columns; column++, i++) out[i] = depth(left + column * step, top + row * step);
    return out;
  }

  /** The pixels of a picture that may be in it. */
  within(place: Place, width: number, height: number): { left: number; top: number; right: number; bottom: number } {
    if (this.looks.some(({ open }) => open.some(Boolean))) return { left: 0, top: 0, right: width - 1, bottom: height - 1 };
    const reach = Math.max(...this.looks.map(({ area, place: p }) => (sizeOf(place) / sizeOf(p)) * Math.hypot(Math.max(p.x - area.x, area.x + area.width - p.x), Math.max(p.y - area.y, area.y + area.height - p.y))));
    return { left: Math.max(0, Math.floor(place.x - reach)), top: Math.max(0, Math.floor(place.y - reach)), right: Math.min(width - 1, Math.ceil(place.x + reach)), bottom: Math.min(height - 1, Math.ceil(place.y + reach)) };
  }

  /** What it covers there, 0..1 for every pixel. */
  mask(place: Place, width: number, height: number): Float32Array {
    const out = new Float32Array(width * height);
    const depth = this.at(place);
    const { left, top, right, bottom } = this.within(place, width, height);
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const v = depth(x, y) / SOFT + 0.5;
        if (v > 0) out[y * width + x] = v > 1 ? 1 : v;
      }
    }
    return out;
  }
}

/** How much of two masks is not in both, 0..1. */
export function apart(a: Float32Array, b: Float32Array): number {
  let [both, either] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    both += Math.min(a[i]!, b[i]!);
    either += Math.max(a[i]!, b[i]!);
  }
  return either ? 1 - both / either : 0;
}

/** The part of the picture that a mask lies in, or null when there is nothing. */
export function areaOf(mask: ArrayLike<number>, width: number, height: number): Area | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]! < 0.5) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left - 0.5, y: top - 0.5, width: right - left + 1, height: bottom - top + 1 };
}

/** The same with room around it: a share of its size, and never less than `least` pixels. */
export function withRoom({ x, y, width: w, height: h }: Area, share: number, least: number, width: number, height: number): Area {
  const room = Math.max(least, share * Math.max(w, h));
  const [left, top] = [Math.max(-0.5, x - room), Math.max(-0.5, y - room)];
  return { x: left, y: top, width: Math.min(width - 0.5, x + w + room) - left, height: Math.min(height - 0.5, y + h + room) - top };
}

/** Places deep inside a mask and far from each other, the deepest first: whoever is shown all of them takes the whole thing and not a part of it. */
export function insideOf(mask: Float32Array, width: number, height: number, most: number): { x: number; y: number }[] {
  const depth = depthOf(mask, width, height);
  let deepest = 0;
  depth.forEach((v, i) => v > depth[deepest]! && (deepest = i));
  if (depth[deepest]! <= 0) return [];
  const floor = Math.max(1, depth[deepest]! * 0.6);
  const found = [deepest];
  const near = Float32Array.from(depth, (v) => (v >= floor ? FAR : -1));
  while (found.length < most) {
    const last = found[found.length - 1]!;
    let best = -1;
    for (let i = 0; i < near.length; i++) {
      if (near[i]! < 0) continue;
      near[i] = Math.min(near[i]!, Math.hypot((i % width) - (last % width), Math.floor(i / width) - Math.floor(last / width)));
      if (best < 0 || near[i]! > near[best]!) best = i;
    }
    if (best < 0 || near[best]! < depth[deepest]! * 0.8) break;
    found.push(best);
  }
  return found.map((i) => ({ x: i % width, y: Math.floor(i / width) }));
}

/** Clicks in pixels of a picture as clicks in a part of it. Those beside it are left out. */
export const clicksIn = (points: readonly CutPoint[], area: Area): CutPoint[] =>
  points.map(({ x, y, keep }) => ({ x: (x - area.x) / area.width, y: (y - area.y) / area.height, keep })).filter(({ x, y }) => x > 0 && y > 0 && x < 1 && y < 1);
