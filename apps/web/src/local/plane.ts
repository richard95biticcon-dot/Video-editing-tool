/**
 * Follows something flat, such as the screen of a phone or a poster, by its four corners. What it looked like at first is laid
 * over every new frame and pulled into place, so its edges count as well as what is printed on it. Only arithmetic on grey
 * pictures, so it runs in a worker and in a test alike.
 */
import { fromSquare, inverted, isSurface, project, type Pair, type Quad } from '@cutroom/core';
import { sample, type Grey, type Pyramid } from './flow';
import { FAINT, furthest, inwards, side } from './snap';

export const meanSide = (q: Quad): number => q.reduce((sum, p, i) => sum + side(p, q[(i + 1) % 4]!), 0) / 4;

/** How much of a surface is in the picture, 0 to 1. */
export function shareInside(quad: Quad, width: number, height: number): number {
  const there = fromSquare(quad);
  let inside = 0;
  for (let i = 0; i < 100; i++) {
    const [x, y] = project(there, ((i % 10) + 0.5) / 10, (Math.floor(i / 10) + 0.5) / 10);
    if (x >= 0 && y >= 0 && x <= width - 1 && y <= height - 1) inside++;
  }
  return inside / 100;
}

/** How wide it is seen, 0 for a line, and how many times farther away its farthest corner is than its nearest. */
function seenFrom(quad: Quad): [open: number, lean: number] {
  const area = Math.abs(quad.reduce((sum, [x, y], i) => sum + x * quad[(i + 1) % 4]![1] - quad[(i + 1) % 4]![0] * y, 0)) / 2;
  const [, , , , , , g, h] = fromSquare(quad);
  const far = [1, 1 + g, 1 + g + h, 1 + h];
  return [area / (meanSide(quad) || 1) ** 2, Math.max(...far) / Math.min(...far)];
}

/** Whether something flat can look like that. Seen nearly from its edge nothing can lie on it, and no camera makes one end of it several times larger. What was marked so may stay so. */
export function believable(quad: Quad, marked: Quad): boolean {
  const [[open, lean], [openAtFirst, leanAtFirst]] = [seenFrom(quad), seenFrom(marked)];
  return open > Math.min(0.12, 0.7 * openAtFirst) && lean < Math.max(3, 1.4 * leanAtFirst);
}

// ---------------------------------------------------------------------------------------------------------------------
// What it looks like

/** Places on a surface, what was seen there, and what that is worth. Places count from its top left corner, 0 to 1 across and down. */
interface Look {
  u: Float64Array;
  v: Float64Array;
  value: Float64Array;
  /** Grey levels by which a place may be off: the grain of the picture, and a part of a pixel where it is steep. */
  give: Float64Array;
  /** How much a place says about where the surface is. */
  says: Float64Array;
  /** 0 to 1: how often it looked as before, and what that is worth. What lies behind the surface or plays on a screen soon loses it. */
  often: Float64Array;
  trust: Float64Array;
  /** 0 to 3 lies outside of a side, 4 inside. */
  part: Uint8Array;
  ring: Uint8Array;
  /**
   * Places on the lines around it: first where it ends and its rim begins, then where the rim ends, side by side. `rim` is how
   * bright the rim is next to it, NaN where there is no line.
   */
  line: { u: Float64Array; v: Float64Array; rim: Float64Array; often: Float64Array };
}

const INSIDE = 4;
const PARTS = 5;
/** What lies outside of it, what lies just inside of its edges, and the rest of its inside. */
type Rings = readonly [outside: boolean, border: boolean, inside: boolean];
const ALL: Rings = [true, true, true];
const RIM_ONLY: Rings = [true, false, false];
const WITHIN: Rings = [false, false, true];

const GRAIN = 4;
const SOFT = 0.35;
const ALONG = 36;
/** Where a place lies along a side. Not in the corners, which are often round. */
const partOf = (k: number): number => 0.03 + (0.94 * k) / (ALONG - 1);
/** Pixels of the level, inwards. A phone has another edge outside of its screen, which helps to hold it. */
const ACROSS = [-10, -7.5, -5.5, -4, -2.7, -1.6, -0.6, 0.4, 1.3, 2.4];
/** What is farther outside, as a share of its size, is no rim any more but something else behind it. */
const RIM = 0.055;
const GRID = 22;
/** Pixels outside of a line where the rim is looked at. */
const BESIDE = 1.8;
/** The inside has to earn its trust: at first nobody knows whether it is printed there or plays. The same goes for what is outside. */
const NEW = 0.6;
/** Anything looks as before now and then, by chance. */
const worthOf = (often: number): number => Math.min(1, Math.max(0.01, (often - 0.4) / 0.45));

/** Where the rim of a side ends, in pixels outside of it for each place along it, if it has one that is about as bright all over. */
function rimEnds(step: (k: number, off: number) => number, across: (k: number, off: number) => number, size: number): (number | null)[] {
  const ofRim = (k: number, d: number) => Math.abs(across(k, BESIDE - d) - across(k, -BESIDE)) < 5 * GRAIN;
  const strength = (k: number, d: number) => (ofRim(k, d) ? Math.min(40, step(k, -d)) : 0);
  // Not at its ends, where many a phone is round.
  const along = Array.from({ length: ALONG - 6 }, (_, k) => k + 3);
  let [best, most] = [0, 2 * FAINT];
  for (let d = 2 * BESIDE; d < 0.11 * size; d += 0.5) {
    const mean = along.reduce((sum, k) => sum + strength(k, d), 0) / along.length;
    if (mean > most) [best, most] = [d, mean];
  }
  return Array.from({ length: ALONG }, (_, k) => {
    if (!best || !along.includes(k)) return null;
    const near = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((o) => best + o).reduce((a, b) => (strength(k, b) > strength(k, a) ? b : a));
    return strength(k, near) > FAINT ? near : null;
  });
}

function lookAt(grey: Grey, level: number, quad: Quad, before?: Look): Look | null {
  const unit = 2 ** level;
  if (meanSide(quad) / unit < 14) return null;
  const spots: [x: number, y: number, part: number, ring: number][] = [];
  const places = 2 * 4 * ALONG;
  const line: Look['line'] = { u: new Float64Array(places), v: new Float64Array(places), rim: new Float64Array(places).fill(NaN), often: new Float64Array(places).fill(1) };
  if (before) line.often.set(before.line.often);
  const there = fromSquare(quad);
  const back = inverted(there);
  const rim = RIM * meanSide(quad) + 0.5 * unit;
  quad.forEach((a, i) => {
    const b = quad[(i + 1) % 4]!;
    const [nx, ny] = inwards(a, b);
    /** So many pixels of this level inwards from a place on the side. */
    const spot = (k: number, off: number): Pair => [a[0] + (b[0] - a[0]) * partOf(k) + nx * off * unit, a[1] + (b[1] - a[1]) * partOf(k) + ny * off * unit];
    const across = (k: number, off: number) => {
      const [x, y] = spot(k, off);
      return sample(grey, x / unit, y / unit);
    };
    const step = (k: number, off: number) => Math.abs(across(k, off + 0.8) - across(k, off - 0.8));
    const keep = (at: number, k: number, off: number, bright: number) => {
      [line.u[at], line.v[at]] = project(back, ...spot(k, off));
      line.rim[at] = bright;
    };
    const end = rimEnds(step, across, meanSide(quad) / unit);
    for (let k = 0; k < ALONG; k++) {
      for (const off of ACROSS) spots.push(-off * unit > rim ? [NaN, NaN, i, 0] : [...spot(k, off), off < 0 ? i : INSIDE, Number(off > 0)]);
      const bright = across(k, -BESIDE);
      if (step(k, 0) > FAINT) keep(i * ALONG + k, k, 0, bright);
      if (end[k] !== null) keep((4 + i) * ALONG + k, k, -end[k]!, bright);
    }
  });
  const margin = Math.min(0.2, (4 * unit) / meanSide(quad));
  for (let i = 0; i < GRID * GRID; i++) spots.push([...project(there, margin + ((1 - 2 * margin) * (i % GRID)) / (GRID - 1), margin + ((1 - 2 * margin) * Math.floor(i / GRID)) / (GRID - 1)), INSIDE, 2]);
  const n = spots.length;
  const numbers = () => new Float64Array(n);
  const look: Look = { u: numbers(), v: numbers(), value: numbers(), give: numbers(), says: numbers(), often: numbers(), trust: numbers(), part: new Uint8Array(n), ring: new Uint8Array(n), line };
  spots.forEach(([px, py, part, ring], i) => {
    const [x, y] = [px / unit, py / unit];
    [look.u[i], look.v[i]] = project(back, px, py);
    [look.part[i], look.ring[i]] = [part, ring];
    look.often[i] = before ? before.often[i]! : ring === 0 && ACROSS[i % ACROSS.length]! > -2 ? 1 : NEW;
    look.trust[i] = worthOf(look.often[i]!);
    if (!(x >= 1 && y >= 1 && x <= grey.width - 2 && y <= grey.height - 2)) return;
    const slope = Math.hypot(sample(grey, x + 1, y) - sample(grey, x - 1, y), sample(grey, x, y + 1) - sample(grey, x, y - 1)) / 2;
    look.value[i] = sample(grey, x, y);
    look.give[i] = Math.hypot(GRAIN, SOFT * slope);
    look.says[i] = (slope / look.give[i]!) ** 2;
  });
  return look;
}

// ---------------------------------------------------------------------------------------------------------------------
// Laying it over a frame

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7] as const;
/** Eight rows of eight: how firmly the corners are held, in every way they can move. In the order right and down for each of them. */
type Hold = Float64Array;

/** The other way round: how far the corners can still go. Null when they are not held at all in some way. */
function freedom(hold: Hold): Float64Array | null {
  const a = hold.slice();
  const out = new Float64Array(64);
  for (const i of EIGHT) out[i * 9] = 1;
  for (const c of EIGHT) {
    const pivot = a[c * 9]!;
    if (!(pivot > 1e-12)) return null;
    for (const k of EIGHT) {
      a[c * 8 + k]! /= pivot;
      out[c * 8 + k]! /= pivot;
    }
    for (const r of EIGHT) {
      const f = r === c ? 0 : a[r * 8 + c]!;
      if (!f) continue;
      for (const k of EIGHT) {
        a[r * 8 + k]! -= f * a[c * 8 + k]!;
        out[r * 8 + k]! -= f * out[c * 8 + k]!;
      }
    }
  }
  return out;
}

/** The four ways in which a surface goes from one place to another without changing its shape: right, down, larger, around. */
function plainWays(quad: Quad): number[][] {
  const [cx, cy] = [quad.reduce((s, p) => s + p[0], 0) / 4, quad.reduce((s, p) => s + p[1], 0) / 4];
  const unit = (way: number[]) => way.map((v) => v / Math.hypot(...way));
  return [EIGHT.map((i) => 1 - (i % 2)), EIGHT.map((i) => i % 2), quad.flatMap(([x, y]) => [x - cx, y - cy]), quad.flatMap(([x, y]) => [cy - y, x - cx])].map(unit);
}

/** Pixels by which the shape is another one than it was, wherever it lies now. */
function bent(quad: Quad, before: Quad): number {
  const by = quad.flatMap(([x, y], i) => [x - before[i]![0], y - before[i]![1]]);
  const plain = plainWays(before).map((way) => way.reduce((sum, v, i) => sum + v * by[i]!, 0));
  const rest = plainWays(before).reduce((left, way, w) => left.map((v, i) => v - plain[w]! * way[i]!), by);
  return Math.max(...rest.map(Math.abs));
}

/**
 * Holds a surface where it is supposed to be: loosely where it is, a little more in its size and turn, and most of all in its
 * shape. `soft` is how much of its size a corner may give on its own.
 */
function stiffness(quad: Quad, soft = 0.015): Hold {
  const ways = plainWays(quad);
  const [slides, turns] = [ways.slice(0, 2), ways.slice(2)];
  const size = meanSide(quad);
  const [move, turn, bend] = [1 / (0.3 * size) ** 2, 1 / (0.05 * size) ** 2, 1 / (soft * size) ** 2];
  const both = (ways: number[][], r: number, c: number) => ways.reduce((sum, w) => sum + w[r]! * w[c]!, 0);
  return Float64Array.from({ length: 64 }, (_, i) => {
    const [r, c] = [i >> 3, i % 8];
    return (r === c ? bend : 0) + (move - bend) * both(slides, r, c) + (turn - bend) * both(turns, r, c);
  });
}

/** What is seen now, times the first and plus the second, is as bright as before. For each part. */
type Light = [gain: number, add: number][];
interface Held {
  at: Quad;
  hold: Hold;
}

const nudged = (quad: Quad, by: ArrayLike<number>, share: number): Quad => quad.map(([x, y], i) => [x + by[i * 2]! * share, y + by[i * 2 + 1]! * share]) as unknown as Quad;

class Laid {
  private readonly unit: number;
  private readonly seen: Float64Array;
  /** Per pixel of the picture. */
  private readonly across: Float64Array;
  private readonly down: Float64Array;
  private readonly weight: Float64Array;

  constructor(
    readonly look: Look,
    level: number,
  ) {
    const n = look.u.length;
    this.unit = 2 ** level;
    [this.seen, this.across, this.down, this.weight] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  }

  /** What is seen in each place if it lies there. NaN outside of the picture. */
  private read({ width, height, data }: Grey, quad: Quad, every = 1): void {
    const { look: { u, v }, seen, across, down, unit } = this;
    const [a, b, c, d, e, f, g, h] = fromSquare(quad);
    for (let i = 0; i < u.length; i += every) {
      const w = (g * u[i]! + h * v[i]! + 1) * unit;
      const [x, y] = [(a * u[i]! + b * v[i]! + c) / w, (d * u[i]! + e * v[i]! + f) / w];
      if (!(w > 0 && x >= 0 && y >= 0 && x < width - 1 && y < height - 1)) {
        seen[i] = NaN;
        continue;
      }
      const [ix, iy] = [x | 0, y | 0];
      const [fx, fy] = [x - ix, y - iy];
      const at = iy * width + ix;
      const [p, q, r, s] = [data[at]!, data[at + 1]!, data[at + width]!, data[at + width + 1]!];
      seen[i] = (p * (1 - fx) + q * fx) * (1 - fy) + (r * (1 - fx) + s * fx) * fy;
      across[i] = ((q - p) * (1 - fy) + (s - r) * fy) / unit;
      down[i] = ((r - p) * (1 - fx) + (s - q) * fx) / unit;
    }
  }

  /** Weighs every place by how well it fits, then finds the light in which they fit best. `loose` times as much as usual may be off. */
  private weigh(light: Light, rings: Rings, loose: number): void {
    const { look: { value, give, trust, part, ring }, seen, weight } = this;
    const sums = new Float64Array(PARTS * 5);
    for (let i = 0; i < value.length; i++) {
      weight[i] = 0;
      if (!give[i] || !rings[ring[i]!] || Number.isNaN(seen[i]!)) continue;
      const [gain, add] = light[part[i]!]!;
      const t = ((gain * seen[i]! + add - value[i]!) / (4 * give[i]! * loose)) ** 2;
      if (t >= 1) continue;
      const w = (weight[i] = ((1 - t) ** 2 * trust[i]!) / give[i]! ** 2);
      const [s, dark] = [part[i]! * 5, seen[i]!];
      sums[s]! += w;
      sums[s + 1]! += w * dark;
      sums[s + 2]! += w * value[i]!;
      sums[s + 3]! += w * dark * dark;
      sums[s + 4]! += w * dark * value[i]!;
    }
    light.forEach((l, p) => {
      const [n, x, y, xx, xy] = sums.subarray(p * 5) as unknown as [number, number, number, number, number];
      // From too few places nobody can tell how bright it is.
      if (n * GRAIN ** 2 < 12) return;
      const [mx, my] = [x / n, y / n];
      l[0] = Math.min(3, Math.max(0.33, (xy / n - mx * my + 30 * l[0]) / (xx / n - mx * mx + 30)));
      l[1] = my - l[0] * mx;
    });
  }

  /** 0 to 1: how badly it fits there, from a few of its places. */
  rough(grey: Grey, quad: Quad, light: Light, rings: Rings, loose = 2): number {
    const { look: { value, give, trust, part, ring }, seen } = this;
    this.read(grey, quad, 3);
    let [sum, count] = [0, 0];
    for (let i = 0; i < value.length; i += 3) {
      if (!give[i] || !rings[ring[i]!]) continue;
      const [gain, add] = light[part[i]!]!;
      sum += trust[i]! * (Number.isNaN(seen[i]!) ? 0.8 : Math.min(1, ((gain * seen[i]! + add - value[i]!) / (4 * give[i]! * loose)) ** 2));
      count += trust[i]!;
    }
    return count ? sum / count : 1;
  }

  /** Pulls it into place. `carried` is what a coarser picture said, `shape` what holds it where nothing in the picture does. */
  pull(grey: Grey, start: Quad, light: Light, rings: Rings, rounds: number, loose: number, shape: Held, carried?: Held): Held {
    const { look: { u, v, value, part, line }, seen, across, down, weight } = this;
    const hold = new Float64Array(64);
    const right = new Float64Array(8);
    const slope = new Float64Array(8);
    const ways = new Float64Array(64);
    let quad = start;
    for (let round = 0; round < rounds; round++) {
      this.read(grey, quad);
      this.weigh(light, rings, Math.max(1, loose * 0.7 ** round));
      hold.fill(0);
      right.fill(0);
      const m = fromSquare(quad);
      for (const c of EIGHT) {
        const by = [0, 0, 0, 0, 0, 0, 0, 0];
        by[c] = 1e-3;
        fromSquare(nudged(quad, by, 1)).forEach((n, k) => k < 8 && (ways[c * 8 + k] = (n - m[k]!) / 1e-3));
      }
      /** One place says that it is off by so much, and which way would change that. */
      const speak = (pu: number, pv: number, towardsX: number, towardsY: number, off: number, w: number) => {
        const far = m[6] * pu + m[7] * pv + 1;
        const [x, y] = [(m[0] * pu + m[1] * pv + m[2]) / far, (m[3] * pu + m[4] * pv + m[5]) / far];
        const [gx, gy] = [towardsX / far, towardsY / far];
        const back = gx * x + gy * y;
        for (let c = 0; c < 8; c++) {
          const k = c * 8;
          slope[c] = gx * (ways[k]! * pu + ways[k + 1]! * pv + ways[k + 2]!) + gy * (ways[k + 3]! * pu + ways[k + 4]! * pv + ways[k + 5]!) - back * (ways[k + 6]! * pu + ways[k + 7]! * pv);
        }
        for (let r = 0; r < 8; r++) {
          right[r]! -= w * off * slope[r]!;
          for (let c = r; c < 8; c++) hold[r * 8 + c]! += w * slope[r]! * slope[c]!;
        }
      };
      for (let i = 0; i < value.length; i++) {
        const w = weight[i]!;
        if (!w) continue;
        const [gain, add] = light[part[i]!]!;
        speak(u[i]!, v[i]!, gain * across[i]!, gain * down[i]!, gain * seen[i]! + add - value[i]!, w);
      }
      if (rings[0] && this.unit < 4) for (const [k, nx, ny, off, w] of this.onLines(grey, quad, light, Math.max(1.5, 4 * 0.75 ** round))) speak(line.u[k]!, line.v[k]!, nx, ny, -off, w);
      for (let r = 1; r < 8; r++) for (let c = 0; c < r; c++) hold[r * 8 + c] = hold[c * 8 + r]!;
      const all = hold.slice();
      const pull = right.slice();
      for (const { at, hold: h } of carried ? [shape, carried] : [shape]) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            all[r * 8 + c]! += h[r * 8 + c]!;
            pull[r]! += h[r * 8 + c]! * (at[c >> 1]![c % 2]! - quad[c >> 1]![c % 2]!);
          }
        }
      }
      const free = freedom(all);
      if (!free) break;
      const by = EIGHT.map((r) => pull.reduce((sum, p, c) => sum + free[r * 8 + c]! * p, 0));
      const far = Math.max(...by.map(Math.abs));
      const next = nudged(quad, by, Math.min(1, (0.15 * meanSide(quad)) / (far || 1)));
      if (!next.flat().every(Number.isFinite) || !isSurface(next)) break;
      quad = next;
      if (far < 0.01 && round > 2) break;
    }
    return { at: quad, hold };
  }

  /**
   * The lines around it, where they can be seen: the place, the way inwards, how many pixels the line is farther in than it should
   * be, and what that is worth. It is known by the rim outside of it. What lies inside may be anything else by now.
   */
  private onLines(grey: Grey, quad: Quad, light: Light, reach: number): [k: number, nx: number, ny: number, off: number, worth: number][] {
    const { look: { line: { u, v, rim, often } }, unit } = this;
    const there = fromSquare(quad);
    const out: [number, number, number, number, number][] = [];
    const steps = Math.ceil(reach * 2);
    const from = -steps - 4;
    const seen = new Float64Array(2 * steps + 9);
    for (let i = 0; i < 8; i++) {
      const [nx, ny] = inwards(quad[i % 4]!, quad[(i + 1) % 4]!);
      const [gain, add] = light[i % 4]!;
      for (let k = i * ALONG; k < (i + 1) * ALONG; k++) {
        if (Number.isNaN(rim[k]!)) continue;
        const [x, y] = project(there, u[k]!, v[k]!).map((c) => c / unit) as [number, number];
        if (!(x >= reach && y >= reach && x < grey.width - 1 - reach && y < grey.height - 1 - reach)) continue;
        for (let o = 0; o < seen.length; o++) seen[o] = gain * sample(grey, x + (nx * (o + from)) / 2, y + (ny * (o + from)) / 2) + add;
        const step = (o: number) => Math.abs(seen[o + 2]! + seen[o + 1]! - seen[o - 1]! - seen[o - 2]!) / 2;
        // The rim is outside of the first line and inside of the second.
        const beside = i < 4 ? -1 : 1;
        let [best, where] = [FAINT, 0];
        for (let o = 4; o < seen.length - 4; o++) {
          if (Math.abs(seen[o + 4 * beside]! + seen[o + 3 * beside]! - 2 * rim[k]!) > 5 * GRAIN) continue;
          const strength = Math.min(30, step(o)) * Math.exp(-((((o + from) / 2 / reach) * 1.2) ** 2));
          if (strength > best) [best, where] = [strength, o];
        }
        if (!where) continue;
        const [before, now, after] = [step(where - 1), step(where), step(where + 1)];
        const off = (where + from + Math.max(-0.5, Math.min(0.5, (before - after) / (2 * (before - 2 * now + after) || 1)))) / 2;
        // In pixels of the picture itself. One of them says as much as a clear place does.
        out.push([k, nx, ny, off * unit, (4 * worthOf(often[k]!) * (1 - Math.min(1, Math.abs(off) / (reach + 0.5)) ** 2) ** 2) / unit ** 2]);
      }
    }
    return out;
  }

  /** For each of its lines: how much steeper the picture is right on it than next to it. About 1 where it shows none, NaN where there is none. */
  clear(grey: Grey, quad: Quad): number[] {
    const { look: { line: { u, v, rim } }, unit } = this;
    const there = fromSquare(quad);
    const around = 6;
    return Array.from({ length: 8 }, (_, i) => {
      const [nx, ny] = inwards(quad[i % 4]!, quad[(i + 1) % 4]!);
      const steep = Array.from({ length: 2 * around + 1 }, () => 0);
      let [seen, all] = [0, 0];
      for (let k = i * ALONG; k < (i + 1) * ALONG; k++) {
        if (Number.isNaN(rim[k]!)) continue;
        all++;
        const [x, y] = project(there, u[k]!, v[k]!).map((c) => c / unit) as [number, number];
        if (!(x >= 0 && y >= 0 && x <= grey.width - 1 && y <= grey.height - 1)) continue;
        seen++;
        for (let o = -around; o <= around; o++) steep[o + around]! += Math.min(40, Math.abs(sample(grey, x + nx * (o + 0.7), y + ny * (o + 0.7)) - sample(grey, x + nx * (o - 0.7), y + ny * (o - 0.7))));
      }
      const on = Math.max(...steep.slice(around - 1, around + 2));
      const next = steep.reduce((sum, v, o) => sum + (Math.abs(o - around) > 1 ? v : 0), 0) / (steep.length - 3);
      return all < ALONG / 3 || seen < all / 3 ? NaN : (on + 2 * seen) / (next + 2 * seen);
    });
  }

  /** How much of what is known about it is seen there, in amounts of what it says: all of it, and what fits. */
  fits(grey: Grey, quad: Quad, light: Light, rings: Rings): [all: number, fits: number] {
    const { look: { value, give, says, trust, ring, line }, seen } = this;
    this.read(grey, quad);
    let [all, right] = [0, 0];
    for (let i = 0; i < value.length; i++) {
      if (!give[i] || !rings[ring[i]!] || Number.isNaN(seen[i]!)) continue;
      const worth = trust[i]! * says[i]!;
      all += worth;
      if (this.isRight(i, light)) right += worth;
    }
    if (!rings[0]) return [all, right];
    line.rim.forEach((v, k) => !Number.isNaN(v) && (all += 4 * worthOf(line.often[k]!)));
    for (const [k, , , off] of this.onLines(grey, quad, light, 1.5)) if (Math.abs(off) < this.unit) right += 4 * worthOf(line.often[k]!);
    return [all, right];
  }

  private isRight(i: number, light: Light): boolean {
    const [gain, add] = light[this.look.part[i]!]!;
    // In the right place a steep part is off by less than what is allowed for on the way there.
    const give = this.look.give[i]!;
    return (gain * this.seen[i]! + add - this.look.value[i]!) ** 2 < 6 * (GRAIN ** 2 + 0.2 * (give ** 2 - GRAIN ** 2));
  }

  /** Places that look as before earn trust, the others lose it. */
  learn(grey: Grey, quad: Quad, light: Light): void {
    const { look: { give, often, trust, line }, seen } = this;
    this.read(grey, quad);
    for (let i = 0; i < trust.length; i++) {
      if (!give[i] || Number.isNaN(seen[i]!)) continue;
      often[i]! += 0.1 * (Number(this.isRight(i, light)) - often[i]!);
      trust[i] = worthOf(often[i]!);
    }
    const there = new Set(this.onLines(grey, quad, light, 1.5).map(([k]) => k));
    line.often.forEach((v, k) => (line.often[k] = v + 0.1 * (Number(there.has(k)) - v)));
  }

  /** What it is worth by now. */
  get worth(): number {
    return this.look.says.reduce((sum, v, i) => sum + v * this.look.trust[i]!, 0);
  }
}

interface Found {
  quad: Quad;
  light: Light;
  /** How much better what is known about it fits there than a little to the side: 0 for no better, 1 for all of it. */
  share: number;
  /** Pixels by which a corner may still be off. */
  off: number;
}

/** How much of what a coarser picture says still counts in the next finer one. */
const COARSER = 0.2;

/** One look at the surface from which it is recognised in other frames, on every level of the picture. */
class Face {
  readonly levels: (Laid | null)[];
  private readonly first: number;

  constructor(picture: Pyramid, readonly quad: Quad, before?: Face) {
    this.levels = picture.map((grey, level) => {
      const look = lookAt(grey, level, quad, before?.levels[level]?.look);
      return look && new Laid(look, level);
    });
    this.first = this.worth;
  }

  private get worth(): number {
    return this.levels.find(Boolean)?.worth ?? 0;
  }

  /** The share of what it was worth at first that is left. */
  get left(): number {
    return this.worth / (this.first || 1);
  }

  private settle(picture: Pyramid, start: Held | null, from: Quad, light: Light, rings: Rings, level: number, shape: Quad, loose: number): Found | null {
    let held = start;
    for (let l = level; l >= 0; l--) {
      const next = this.levels[l]?.pull(picture[l]!, held?.at ?? from, light, rings, l ? 6 : 10, loose, { at: shape, hold: stiffness(shape, l ? 0.006 : 0.015) }, held ?? undefined);
      if (!next) continue;
      held = { at: next.at, hold: next.hold.map((v, i) => COARSER * (v + (held?.hold[i] ?? 0))) };
    }
    if (!held) return null;
    const { at: quad } = held;
    const free = freedom(held.hold.map((v, i) => v / COARSER + (i % 9 ? 0 : 1e-6)));
    return { quad, light, share: this.share(picture, quad, light, rings), off: free ? Math.sqrt(Math.max(...EIGHT.map((i) => free[i * 9]!))) : Infinity };
  }

  private share(picture: Pyramid, quad: Quad, light: Light, rings: Rings): number {
    const at = (x: number, y: number): number => {
      let [all, right] = [0, 0];
      this.levels.slice(0, 2).forEach((laid, l) => {
        const [a, r] = laid?.fits(picture[l]!, nudged(quad, [x, y, x, y, x, y, x, y], 1), light, rings) ?? [0, 0];
        [all, right] = [all + a, right + r];
      });
      return all ? right / all : 0;
    };
    const step = Math.max(4, 0.07 * meanSide(quad));
    // Askew, or two of its sides would still lie on their lines.
    const aside = (at(step, step) + at(-step, step) + at(-step, -step) + at(step, -step)) / 4;
    return (at(0, 0) - aside) / Math.max(0.2, 1 - aside);
  }

  /** Finds it close to one of the places where it may be, the first of which is the most likely. */
  find(picture: Pyramid, starts: readonly Quad[], known: Light, rings: Rings, reach: number, closer = 0): Found | null {
    const top = Math.max(0, this.levels.findLastIndex(Boolean) - closer);
    if (!this.levels[top]) return null;
    const [laid, grey, step] = [this.levels[top]!, picture[top]!, 1.5 * 2 ** top];
    const across = 2 * reach + 1;
    const tries = starts.flatMap((quad) => Array.from({ length: across * across }, (_, i) => {
      const [x, y] = [(i % across) - reach, Math.floor(i / across) - reach];
      const at = quad.map(([px, py]) => [px + x * step, py + y * step]) as unknown as Quad;
      return { at, off: laid.rough(grey, at, known, rings) + 0.002 * Math.min(9, x * x + y * y) };
    })).sort((a, b) => a.off - b.off);
    const first = tries[0]!;
    const other = tries.find((t) => furthest(t.at, first.at) > 1.5 * step);
    // From afar nobody sees how it leans, only where it went.
    const shape = { at: starts[0]!, hold: stiffness(starts[0]!, 0.002) };
    const best = [first, ...(other && other.off < first.off * 1.3 ? [other] : [])].map(({ at }) => {
      const light = known.map((l) => [...l]) as Light;
      const held = laid.pull(grey, at, light, rings, 8, 3, shape);
      return { held, light, off: laid.rough(grey, held.at, light, rings, 1) };
    }).reduce((a, b) => (b.off < a.off ? b : a));
    const carried = { at: best.held.at, hold: best.held.hold.map((v) => COARSER * v) };
    return top ? this.settle(picture, carried, carried.at, best.light, rings, top - 1, starts[0]!, 2) : this.settle(picture, null, carried.at, best.light, rings, 0, starts[0]!, 1);
  }

  /** How clear each of its lines is there. Seen from so far that it is about 160 pixels large, or soft lines would hardly be any. */
  clear(picture: Pyramid, quad: Quad): number[] {
    const last = this.levels.findLastIndex(Boolean);
    const level = Math.max(0, Math.min(last, Math.round(Math.log2(meanSide(this.quad) / 160))));
    return this.levels[level]?.clear(picture[level]!, quad) ?? Array.from({ length: 8 }, () => NaN);
  }

  /** Finds it right there, less than a few pixels away. Only what is close counts, so after a longer way it looks again from where it got to. */
  near(picture: Pyramid, quad: Quad, light: Light, rings: Rings): Found | null {
    let found: Found | null = null;
    for (let [at, tries] = [quad, 0]; tries < 4; tries++) {
      const next = this.settle(picture, null, at, (found?.light ?? light).map((l) => [...l]) as Light, rings, Math.min(1, picture.length - 1), quad, rings === ALL ? 1 : 2);
      if (!next) break;
      found = next;
      if (furthest(next.quad, at) < 1) break;
      at = next.quad;
    }
    return found;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// From frame to frame

/** A frame in which it became this much larger or smaller shows something else. */
const JUMP = 1.35;
/** From this size on, compared with the last look at it, another look is taken. */
const OTHER_SIZE = 1.4;
const NEW_LOOK = 12;
/** How much of it has to be seen to believe it. */
const ENOUGH = 0.35;

/** With less of it than this in the picture it is out of it. */
export const GONE = 0.08;

/** How convincing a place is. Below nothing it is none at all. */
type Rate = (found: Found | null) => number;

export interface Placed {
  quad: Quad;
  /** Whether enough of it was seen to be certain. Otherwise it went on the way it was going. */
  sure: boolean;
}

export class Plane {
  private face: Face;
  private last: Quad;
  /** Where its corners go from one frame to the next. */
  private speed: Quad = [[0, 0], [0, 0], [0, 0], [0, 0]];
  private light: Light = Array.from({ length: PARTS }, () => [1, 0]);
  /** How clear the lines around it are, as a rule. */
  private lines: number[];
  /** What was found to belong to it: all of it, only its rim, or only what is inside of it. */
  private readonly votes = new Map<Rings, number>([[ALL, 0.5]]);
  /** Frames since the last look at it, and in which it was seen at all. */
  private age = 0;
  private seen = 0;
  private missed = 0;
  /** How well the places it was found at were rated so far. */
  private rating: number;

  constructor(picture: Pyramid, private readonly marked: Quad) {
    this.face = new Face(picture, marked);
    this.lines = this.face.clear(picture, marked);
    this.last = marked;
    this.rating = this.onLines(picture, marked) + 0.25;
  }

  /** Whether there is anything on it or around it to recognise it by. */
  static canFollow(picture: Pyramid, quad: Quad): boolean {
    const plane = new Plane(picture, quad);
    const found = plane.look(picture, quad);
    return found !== null && found.off < plane.slack();
  }

  /** Pixels by which its corners may be off. Those outside of the picture may be more. */
  private slack(inside = 1): number {
    return Math.max(0.6, 0.006 * meanSide(this.last)) * (1 + 5 * (1 - inside));
  }

  next(picture: Pyramid): Placed {
    this.age++;
    const { width, height } = picture[0]!;
    const ahead = nudged(this.last, this.speed.flat(), 1);
    const guess = isSurface(ahead) ? ahead : this.last;
    const inside = shareInside(guess, width, height);
    const found = this.look(picture, guess, inside);
    const ratio = found ? meanSide(found.quad) / meanSide(this.last) : 0;
    const sure = found !== null && found.share > ENOUGH && found.off < this.slack(inside) && ratio < JUMP && ratio > 1 / JUMP && shareInside(found.quad, width, height) > GONE && believable(found.quad, this.marked);
    const quad = sure ? found.quad : guess;
    // What is out of sight slows down, or it would leave the picture on its own. What is leaving it goes on.
    const on = inside < 0.6 ? 1 : 0.8;
    const speed = ([sx, sy]: Pair, [x, y]: Pair, [lx, ly]: Pair): Pair => (sure ? [0.3 * sx + 0.7 * (x - lx), 0.3 * sy + 0.7 * (y - ly)] : [on * sx, on * sy]);
    this.speed = quad.map((p, i) => speed(this.speed[i]!, p, this.last[i]!)) as unknown as Quad;
    this.last = quad;
    this.missed = sure ? 0 : this.missed + 1;
    if (sure) this.learn(picture, found);
    return { quad, sure };
  }

  /** 0 to 1: how much of the lines that are around it as a rule is around it there. Half when there are none. */
  private onLines(picture: Pyramid, quad: Quad): number {
    const now = this.face.clear(picture, quad);
    let [all, there] = [0.05, 0.025];
    this.lines.forEach((usual, i) => {
      if (!(usual > 1.25) || Number.isNaN(now[i]!)) return;
      all += Math.min(1, usual - 1.25);
      there += Math.min(1, usual - 1.25) * Math.max(0, Math.min(1, (now[i]! - 1) / (usual - 1)));
    });
    return there / all;
  }

  /** It is almost always where it was heading. Only when it is not there it is looked for around that. */
  private look(picture: Pyramid, guess: Quad, inside = 1): Found | null {
    const { face, light } = this;
    const rate: Rate = (f) => (f && f.off < this.slack(inside) && f.share > ENOUGH ? this.onLines(picture, f.quad) + 0.3 * f.share - (5 * bent(f.quad, guess)) / meanSide(guess) : -1);
    const good = 0.9 * this.rating;
    const kind = this.seen < NEW_LOOK ? null : [...this.votes].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    const here = kind && face.near(picture, guess, light, kind);
    if (rate(here) > good) return here;
    let best = this.decide(picture, guess, light, rate);
    if (rate(best) > good) return best;
    for (const rings of kind ? [kind] : [ALL, WITHIN, RIM_ONLY]) {
      // A rim is too thin to be seen from afar.
      const found = face.find(picture, [guess, this.last], light, rings, 3 + Math.min(6, this.missed), rings === RIM_ONLY ? 1 : 0);
      if (!found || (kind && rate(found) < 0)) continue;
      const now = this.decide(picture, found.quad, found.light, rate);
      if (rate(now) > rate(best) + 0.04) best = now;
    }
    return best;
  }

  /**
   * As long as it is new nobody knows what belongs to it. What is outside may be something behind it, and what is inside may play
   * or scroll. When the two do not agree, the one is right that still has the lines around it, and never what lies between them.
   */
  private decide(picture: Pyramid, at: Quad, light: Light, rate: Rate): Found | null {
    const [all, rim, within] = [ALL, RIM_ONLY, WITHIN].map((rings) => this.face.near(picture, at, light, rings)) as [Found | null, Found | null, Found | null];
    const [own, kind] = rate(rim) > rate(within) + 0.04 ? [rim, RIM_ONLY] : [within, WITHIN];
    if (!own || rate(own) < 0) return all;
    // Dark glass holds next to nothing. A place that is not certain itself cannot say that another one is wrong.
    const same = all && rate(all) > 0 && furthest(all.quad, own.quad) < Math.max(0.5, 0.002 * meanSide(at), 3 * own.off);
    this.votes.set(same ? ALL : kind, (this.votes.get(same ? ALL : kind) ?? 0) + 1);
    return same ? all : own;
  }

  private learn(picture: Pyramid, { quad, light, share }: Found): void {
    this.light = light;
    this.seen++;
    this.rating += 0.1 * (this.onLines(picture, quad) + 0.3 * share - this.rating);
    const now = this.face.clear(picture, quad);
    this.lines = this.lines.map((usual, i) => (Number.isNaN(now[i]!) || Number.isNaN(usual) ? usual : usual + 0.15 * (now[i]! - usual)));
    this.face.levels.forEach((laid, l) => laid?.learn(picture[l]!, quad, light));
    const size = meanSide(quad) / meanSide(this.face.quad);
    const changed = size > OTHER_SIZE || size < 1 / OTHER_SIZE || (this.face.left < 0.55 && share > 0.75);
    const { width, height } = picture[0]!;
    if (!changed || this.age < NEW_LOOK || !quad.every(([x, y]) => x > 1 && y > 1 && x < width - 2 && y < height - 2)) return;
    this.face = new Face(picture, quad, this.face);
    this.light = Array.from({ length: PARTS }, () => [1, 0]);
    this.age = 0;
  }
}
