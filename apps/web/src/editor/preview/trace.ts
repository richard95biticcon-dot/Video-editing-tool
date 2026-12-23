/** Turns the way a pointer went into the few points of an outline, and finds places on one. Only arithmetic. */
import { sidesOf, type Box, type MaskPoint } from '@cutroom/core';

export interface Place {
  x: number;
  y: number;
}

const away = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.y - b.y);

// ---------------------------------------------------------------------------------------------------------------------
// From a hand to points

/** Pixels between two looks at the way a pointer went, and how many looks on each side say how sharply it turns. */
const STEP = 3;
const AROUND = 4;
/** So many looks on each side are evened out, because no hand is steady. Never past a corner. */
const CALM = 3;
/** Degrees. What turns more than this in one place is meant as a corner. A click says less than a stroke does, so it takes more there. */
const SHARP = 55;
const CORNER = 65;
/** More points than this are no help to anybody who wants to change the outline later. */
const MOST = 40;

/** Degrees by which the way turns in the middle one of three places. */
function turnAt(before: Place, here: Place, after: Place): number {
  const [ax, ay, bx, by] = [here.x - before.x, here.y - before.y, after.x - here.x, after.y - here.y];
  return Math.abs((Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180) / Math.PI);
}

/** The same way with places that are all as far apart. */
function evenly(way: readonly Place[]): Place[] {
  const length = way.reduce((sum, p, i) => sum + (i ? away(p, way[i - 1]!) : 0), 0);
  const count = Math.max(24, Math.min(600, Math.round(length / STEP)));
  const out: Place[] = [];
  let [i, gone] = [1, 0];
  for (let k = 0; k < count; k++) {
    const wanted = (length * k) / count;
    while (i < way.length - 1 && gone + away(way[i]!, way[i - 1]!) < wanted) gone += away(way[i]!, way[i++ - 1]!);
    const [a, b] = [way[i - 1]!, way[i]!];
    const p = (wanted - gone) / (away(a, b) || 1);
    out.push({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
  }
  return out;
}

/** Closes a way where its two ends come closest to each other. Most people draw a little past the place where they began. */
function closed(way: readonly Place[]): Place[] {
  const open = evenly(way);
  const n = open.length;
  const ends = Math.floor(n / 5);
  let best = [Infinity, 0, n - 1] as [number, number, number];
  for (let i = 0; i <= ends; i++) {
    for (let j = n - 1 - ends; j < n; j++) {
      const off = away(open[i]!, open[j]!) + 0.1 * STEP * (i + n - 1 - j);
      if (off < best[0]) best = [off, i, j];
    }
  }
  const ring = open.slice(best[1], best[2] + 1);
  return evenly([...ring, ring[0]!]);
}

/** The way a pointer went around something, in as few points as say the same. The outline leaves it by `off` pixels at most. */
export function traced(way: readonly Place[], off = 2.4): MaskPoint[] {
  const shaky = closed(way);
  const n = shaky.length;
  const near = (i: number, by: number) => (i + by + n) % n;
  const turns = shaky.map((p, i) => turnAt(shaky[near(i, -AROUND)]!, p, shaky[near(i, AROUND)]!));
  const beside = Array.from({ length: AROUND }, (_, k) => k + 1);
  const corners = new Set(shaky.flatMap((_, i) => (turns[i]! > SHARP && beside.every((k) => turns[i]! > turns[near(i, -k)]! && turns[i]! >= turns[near(i, k)]!) ? [i] : [])));
  const path = shaky.map((p, i): Place => {
    let reach = 0;
    while (reach < CALM && !corners.has(i) && !corners.has(near(i, reach)) && !corners.has(near(i, -reach))) reach++;
    let [x, y, all] = [0, 0, 0];
    for (let k = -reach; k <= reach; k++) {
      const [there, weight] = [shaky[near(i, k)]!, reach + 1 - Math.abs(k)];
      [x, y, all] = [x + there.x * weight, y + there.y * weight, all + weight];
    }
    return reach ? { x: x / all, y: y / all } : p;
  });
  let chosen = corners.size ? [...corners].slice(0, MOST) : [0];
  const add = (i: number) => void (chosen = [...chosen, i].sort((a, b) => a - b));
  while (chosen.length < (corners.size ? 3 : 4)) {
    const gaps = chosen.map((i, k) => (chosen[k + 1] ?? chosen[0]! + n) - i);
    const widest = Math.max(...gaps);
    add(near(chosen[gaps.indexOf(widest)]!, Math.floor(widest / 2)));
  }
  const drawn = (list: number[]): MaskPoint[] => list.map((i) => ({ ...path[i]!, ...(corners.has(i) ? {} : { round: true }) }));
  /** The place on the way that is farthest from the outline through these points. */
  const worst = (list: number[]): [off: number, at: number] => {
    const sides = sidesOf(drawn(list));
    return path.reduce<[number, number]>((most, p, i) => {
      const by = nearest(sides, p).off;
      return by > most[0] && !list.includes(i) ? [by, i] : most;
    }, [0, -1]);
  };
  while (chosen.length < MOST) {
    const [by, at] = worst(chosen);
    if (by <= off) break;
    add(at);
  }
  for (const i of [...chosen]) {
    const without = chosen.filter((c) => c !== i);
    if (!corners.has(i) && without.length > 2 && worst(without)[0] <= off) chosen = without;
  }
  return drawn(chosen);
}

/** Points that were clicked, bent wherever the way does not turn sharply. */
export const bends = (places: readonly Place[]): MaskPoint[] => places.map(({ x, y }, i) => {
  const n = places.length;
  const round = n > 2 && turnAt(places[(i + n - 1) % n]!, { x, y }, places[(i + 1) % n]!) < CORNER;
  return { x, y, ...(round ? { round } : {}) };
});

/** The place on these lines that is closest to another one, on which side it lies, and how far away it is. */
function nearest(sides: readonly (readonly [number, number])[][], to: Place): { side: number; at: Place; off: number } {
  let best = { side: 0, at: { x: 0, y: 0 }, off: Infinity };
  sides.forEach((side, s) => side.forEach(([ax, ay], i) => {
    const [bx, by] = side[i + 1] ?? sides[(s + 1) % sides.length]![0]!;
    const [dx, dy] = [bx - ax, by - ay];
    const p = Math.max(0, Math.min(1, ((to.x - ax) * dx + (to.y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const at = { x: ax + dx * p, y: ay + dy * p };
    const off = away(at, to);
    if (off < best.off) best = { side: s, at, off };
  }));
  return best;
}
export const closest = (points: readonly MaskPoint[], to: Place) => nearest(sidesOf(points), to);

/** One more point after another one. Between two corners it is one as well, so that the line stays as it is. */
export function withPoint(points: readonly MaskPoint[], side: number, { x, y }: Place): MaskPoint[] {
  const round = points[side]!.round || points[(side + 1) % points.length]!.round;
  return points.toSpliced(side + 1, 0, { x, y, ...(round ? { round } : {}) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Where it lies

export const turn = (x: number, y: number, degrees: number): Place => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return { x: x * c - y * s, y: x * s + y * c };
};

/** Half of what is seen of a line that has left its box, in pixels. */
const ASTRAY = 60;

export const scaled = (box: Box, k: number): Box => ({ cx: box.cx * k, cy: box.cy * k, width: box.width * k, height: box.height * k, rotation: box.rotation });

/** How far a line through a place in a box runs until it leaves the box, in both directions. Beside the box it stays a short piece. */
export function acrossBox({ width, height }: Pick<Box, 'width' | 'height'>, { x, y }: Place, degrees: number): [back: number, on: number] {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  let [back, on] = [-Infinity, Infinity];
  for (const [size, at, way] of [[Math.abs(width), x, c], [Math.abs(height), y, s]] as const) {
    const [a, b] = [(-at * size) / way, ((1 - at) * size) / way];
    if (Math.abs(way) > 1e-6) [back, on] = [Math.max(back, Math.min(a, b)), Math.min(on, Math.max(a, b))];
    else if (at < 0 || at > 1) return [-ASTRAY, ASTRAY];
  }
  return back < on ? [back, on] : [-ASTRAY, ASTRAY];
}

/** From fractions of a box, counted from its top left corner, to the picture it lies on, and back. */
export function outOf<P extends Place>({ cx, cy, width, height, rotation }: Box, p: P): P {
  const d = turn((p.x - 0.5) * Math.abs(width), (p.y - 0.5) * Math.abs(height), rotation);
  return { ...p, x: cx + d.x, y: cy + d.y };
}
export function into<P extends Place>({ cx, cy, width, height, rotation }: Box, p: P): P {
  const d = turn(p.x - cx, p.y - cy, -rotation);
  return { ...p, x: d.x / (Math.abs(width) || 1) + 0.5, y: d.y / (Math.abs(height) || 1) + 0.5 };
}
