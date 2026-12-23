/** Pulls four corners that a person or the AI has marked roughly onto the edges that can be seen next to them. */
import { isSurface, type Pair, type Quad } from '@cutroom/core';
import { sample, type Grey } from './flow';

export const side = (a: Pair, b: Pair): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const furthest = (a: Quad, b: Quad): number => Math.max(...a.map((p, i) => side(p, b[i]!)));
/** One pixel towards the inside of a surface, from a side of it. */
export function inwards(a: Pair, b: Pair): Pair {
  const length = side(a, b) || 1;
  return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
}

/** Grey levels between the two sides of an edge that is worth holding on to. */
export const FAINT = 5;
/** Places along a side at which its edges are looked for. */
const LOOKS = 28;
/** So many lines are considered for each side: phones have an edge around the glass, one around the rim, and more in what they show. */
const LINES = 5;

interface Edge {
  look: number;
  x: number;
  y: number;
  /** 0 to 1. An edge that is seen well does not count much more than a faint one: the rim of a phone is clearer than its glass. */
  clear: number;
  /** How bright it is a little further in and a little further out. */
  within: number;
  without: number;
}

/** Of some levels: how many, what they add up to, and their squares. */
type Sums = readonly [count: number, sum: number, squares: number];
const NO_SUMS: Sums = [0, 0, 0];
const summed = (levels: readonly number[]): Sums => levels.reduce<Sums>(([n, sum, squares], v) => [n + 1, sum + v, squares + v * v], NO_SUMS);
/** How far levels are from being all the same. */
function spread(all: readonly Sums[]): number {
  const [n, sum, squares] = all.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], NO_SUMS);
  return n ? Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2)) : 0;
}

interface Line {
  at: Pair;
  to: Pair;
  /** 0 to 1: how much of the side it is seen on, and how well. 0 for the side as it was marked. */
  worth: number;
  within: Sums;
  without: Sums;
}

/** Half pixels from an edge to where it is looked at how bright the two sides of it are. */
const APART = 6;

/** All steps from dark to light and back across a side at one place. */
function stepsAcross(grey: Grey, look: number, [x, y]: Pair, [nx, ny]: Pair, reach: number): Edge[] {
  const steps = Math.ceil(reach * 2);
  const first = -steps - 1 - APART;
  const levels = Array.from({ length: 2 * steps + 3 + 2 * APART }, (_, i) => sample(grey, x + (nx * (first + i)) / 2, y + (ny * (first + i)) / 2));
  const slopes = Array.from({ length: 2 * steps + 3 }, (_, i) => Math.abs(levels[i + APART + 2]! + levels[i + APART + 1]! - levels[i + APART - 1]! - levels[i + APART - 2]!) / 2);
  return slopes.flatMap((slope, i) => {
    const [before, after] = [slopes[i - 1], slopes[i + 1]];
    if (before === undefined || after === undefined || slope < FAINT || slope < before || slope <= after) return [];
    // Between the half pixels, where the slope is steepest.
    const k = i - steps - 1 + (before - after) / (2 * (before - 2 * slope + after) || 1);
    return [{ look, x: x + (nx * k) / 2, y: y + (ny * k) / 2, clear: slope / (slope + 3), within: levels[i + 2 * APART]!, without: levels[i]! }];
  });
}

const beside = ([x, y]: Pair, [dx, dy]: Pair, e: { x: number; y: number }): number => (e.x - x) * dy - (e.y - y) * dx;

/** The lines that these edges agree on, the clearest first. */
function linesThrough(edges: readonly Edge[], along: Pair, middle: Pair): Line[] {
  const found: Line[] = [];
  const near = (at: Pair, to: Pair) => {
    const best = new Map<number, Edge>();
    for (const e of edges) if (Math.abs(beside(at, to, e)) < 1.2 && e.clear > (best.get(e.look)?.clear ?? 0)) best.set(e.look, e);
    return [...best.values()];
  };
  const tried: Line[] = [];
  for (const a of edges) {
    for (const b of edges) {
      if (b.look < a.look + 6) continue;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const to: Pair = [(b.x - a.x) / length, (b.y - a.y) / length];
      // Nobody marks a side that is turned by more than some 15 degrees.
      if (to[0] * along[0] + to[1] * along[1] < 0.965) continue;
      let [worth, look, clear] = [0, -1, 0];
      for (const e of edges) {
        if (e.look !== look) [worth, look, clear] = [worth + clear, e.look, 0];
        if (e.clear > clear && Math.abs(beside([a.x, a.y], to, e)) < 1.2) clear = e.clear;
      }
      tried.push({ at: [a.x, a.y], to, worth: (worth + clear) / LOOKS, within: NO_SUMS, without: NO_SUMS });
    }
  }
  tried.sort((a, b) => b.worth - a.worth);
  for (const line of tried) {
    if (found.length === LINES || line.worth < 0.15) break;
    // Where a line is beside the middle of the side, and how it is turned, tells it from the others.
    if (found.some(({ at, to }) => Math.abs(beside(at, to, { x: middle[0], y: middle[1] }) - beside(line.at, line.to, { x: middle[0], y: middle[1] })) < 2.4)) continue;
    const on = near(line.at, line.to);
    if (on.length < 0.35 * LOOKS) continue;
    const total = on.reduce((sum, e) => sum + e.clear, 0);
    const [x, y] = [on.reduce((sum, e) => sum + e.x * e.clear, 0) / total, on.reduce((sum, e) => sum + e.y * e.clear, 0) / total];
    let [xx, xy, yy] = [0, 0, 0];
    for (const e of on) {
      xx += e.clear * (e.x - x) ** 2;
      xy += e.clear * (e.x - x) * (e.y - y);
      yy += e.clear * (e.y - y) ** 2;
    }
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    const way = Math.cos(angle) * along[0] + Math.sin(angle) * along[1] < 0 ? -1 : 1;
    found.push({ at: [x, y], to: [way * Math.cos(angle), way * Math.sin(angle)], worth: line.worth, within: summed(on.map((e) => e.within)), without: summed(on.map((e) => e.without)) });
  }
  return found;
}

function meet(a: Line, b: Line): Pair | null {
  const cross = a.to[0] * b.to[1] - a.to[1] * b.to[0];
  if (Math.abs(cross) < 0.1) return null;
  const t = ((b.at[0] - a.at[0]) * b.to[1] - (b.at[1] - a.at[1]) * b.to[0]) / cross;
  return [a.at[0] + a.to[0] * t, a.at[1] + a.to[1] * t];
}

/** How much clear lines count against corners that have to move a long way. */
const CLEARLY = 5;
/** How much it counts that the four belong together. */
const ALIKE = 6;
/** Where both a screen and the phone around it fit, the screen is meant. */
const INNER = 7;

const area = (quad: Quad): number => quad.reduce((sum, [x, y], i) => sum + x * quad[(i + 1) % 4]![1] - y * quad[(i + 1) % 4]![0], 0) / 2;

/**
 * Of all ways to take one line for each side, the one with clear lines that moves the corners little. The lines have to belong to the same thing:
 * a screen has the same frame all around it, and a phone, a poster or a sign the same rim all around, whatever is behind it.
 */
function together(marked: Quad, sides: readonly (readonly Line[])[], size: number): { quad: Quad; lines: Line[] } | null {
  let [most, best] = [-Infinity, null as { quad: Quad; lines: Line[] } | null];
  for (const top of sides[0]!) for (const right of sides[1]!) for (const bottom of sides[2]!) for (const left of sides[3]!) {
    const lines = [top, right, bottom, left];
    const corners = lines.map((line, i) => meet(lines[(i + 3) % 4]!, line));
    if (corners.includes(null)) continue;
    const quad = corners as unknown as Quad;
    if (!isSurface(quad)) continue;
    const found = lines.filter((l) => l.worth).length || 1;
    // A side without a line says nothing about how well it was marked.
    const far = quad.reduce((sum, p, i) => sum + side(p, marked[i]!) ** 2, 0) / (2 * found);
    const unlike = Math.min(spread(lines.map((l) => l.within)), spread(lines.map((l) => l.without)));
    const worth = CLEARLY * lines.reduce((sum, line) => sum + line.worth, 0) - ALIKE * Math.min(1, unlike / 30) - INNER * Math.log(area(quad) / area(marked)) - found * Math.log1p(far / (0.01 * size) ** 2);
    if (worth > most) [most, best] = [worth, { quad, lines }];
  }
  return best;
}

export interface Snapped {
  quad: Quad;
  /** Which sides lie on an edge that can be seen: top, right, bottom, left. */
  sides: [boolean, boolean, boolean, boolean];
}

/** A side without a clear edge stays as it was. `reach` is how many pixels away an edge may be. */
export function snapQuad(grey: Grey, quad: Quad, reach: number): Snapped {
  let now: Snapped = { quad, sides: [false, false, false, false] };
  // Once to find the right lines, and once more to lie on them exactly.
  for (const within of [reach, 3]) {
    const sides = now.quad.map((a, i): Line[] => {
      const b = now.quad[(i + 1) % 4]!;
      const length = side(a, b) || 1;
      const along: Pair = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
      const edges = Array.from({ length: LOOKS }, (_, look) => {
        // Not at the ends: screens have round corners, and there another side begins.
        const p = 0.1 + (0.8 * look) / (LOOKS - 1);
        const at: Pair = [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];
        return at[0] < 0 || at[1] < 0 || at[0] > grey.width - 1 || at[1] > grey.height - 1 ? [] : stepsAcross(grey, look, at, inwards(a, b), within);
      }).flat();
      return [{ at: a, to: along, worth: 0, within: NO_SUMS, without: NO_SUMS }, ...linesThrough(edges, along, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])];
    });
    const found = together(now.quad, sides, now.quad.reduce((sum, p, i) => sum + side(p, now.quad[(i + 1) % 4]!), 0) / 4);
    if (!found?.lines.some((line) => line.worth) || furthest(found.quad, quad) > reach * 3) break;
    now = { quad: found.quad, sides: found.lines.map((line) => line.worth > 0) as Snapped['sides'] };
  }
  return now;
}
