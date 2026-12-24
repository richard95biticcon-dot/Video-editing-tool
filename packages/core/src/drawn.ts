/**
 * Marks drawn by hand: arrows, circles, underlines. Here is where the pen goes, how hard it presses and in what order,
 * as plain numbers. Everything is made for the size it is shown at, in reference pixels, so a long arrow has the same
 * head and the same line as a short one. The engine only fills what this returns.
 */
import { refScale, type Size } from './layout';
import type { Clip, DrawnShape, ShapeContent } from './types';

export type Point = readonly [x: number, y: number];

/** The two edges of the line at one moment: the left one, seen in the direction the pen moves, then the right one. */
export type Ink = readonly [ax: number, ay: number, bx: number, by: number];

export interface PenStroke {
  ink: Ink[];
  /** A round pen leaves round ends, a highlighter leaves the edge of its tip. */
  round: boolean;
  /** When it is drawn, as shares of the whole drawing. The pen needs a moment to get to the next stroke. */
  from: number;
  to: number;
}

export interface DrawnMark {
  id: DrawnShape;
  name: string;
  about: string;
  /** Other names people look for. */
  words: string;
  /** The size and thickness a new one starts with, in reference pixels. */
  width: number;
  height: number;
  thickness: number;
  /** What it does with a thing it is about. */
  use: 'point' | 'around' | 'under' | 'over' | 'beside';
}

export const DRAWN: DrawnMark[] = [
  { id: 'drawn-arrow', name: 'Drawn arrow', about: 'Points at the part that matters.', words: 'arrow hand pointer point at show this here look sketch red product price', width: 440, height: 170, thickness: 19, use: 'point' },
  { id: 'curved-arrow', name: 'Bent arrow', about: 'Swings over from the words to the thing.', words: 'arrow curved hand bent swoosh pointer point at show this here look red product price', width: 420, height: 230, thickness: 19, use: 'point' },
  { id: 'looped-arrow', name: 'Loop arrow', about: 'Takes a detour. Playful.', words: 'arrow looped hand loop curly swirl pointer show', width: 480, height: 230, thickness: 17, use: 'point' },
  { id: 'circled', name: 'Drawn circle', about: 'Rings the thing people should see.', words: 'circle circled ring round ellipse oval highlight hand around surround encircle red product price', width: 480, height: 380, thickness: 17, use: 'around' },
  { id: 'boxed', name: 'Drawn box', about: 'Frames a detail, a word or a price.', words: 'box frame rectangle square border hand around surround', width: 480, height: 320, thickness: 15, use: 'around' },
  { id: 'brackets', name: 'Brackets', about: 'Hold a thing or a line of words together.', words: 'brackets parentheses square hold frame corner around', width: 520, height: 300, thickness: 17, use: 'around' },
  { id: 'underline', name: 'Underline', about: 'One stroke under the word that counts.', words: 'underline line stroke under word emphasis', width: 520, height: 40, thickness: 20, use: 'under' },
  { id: 'double-underline', name: 'Double line', about: 'Two strokes, for the one word nobody may miss.', words: 'underline double two lines under word emphasis', width: 520, height: 74, thickness: 17, use: 'under' },
  { id: 'squiggle', name: 'Wavy line', about: 'A friendly line under a word.', words: 'underline wave wavy squiggle zigzag line under word', width: 520, height: 56, thickness: 15, use: 'under' },
  { id: 'cross', name: 'Cross', about: 'Not this one. Over the old way, or a mistake.', words: 'cross x no wrong delete strike out through old price mistake', width: 300, height: 300, thickness: 32, use: 'over' },
  { id: 'tick', name: 'Tick', about: 'This one. Next to the thing that is right.', words: 'tick check checkmark yes right correct done', width: 300, height: 240, thickness: 32, use: 'over' },
  { id: 'highlighter', name: 'Highlighter', about: 'Marks words the way a text marker does.', words: 'highlighter marker text pen yellow mark words', width: 560, height: 74, thickness: 74, use: 'over' },
  { id: 'scribble', name: 'Scribble', about: 'Crosses something out, or fills it with energy.', words: 'scribble scratch cross strike out through old price cover censor doodle fill', width: 440, height: 190, thickness: 17, use: 'over' },
  { id: 'sparks', name: 'Sparks', about: 'Three short lines at a corner: look, something happened.', words: 'sparks lines surprise emphasis attention shine wow', width: 220, height: 150, thickness: 20, use: 'beside' },
  { id: 'burst', name: 'Rays', about: 'Short lines on every side of the thing.', words: 'rays burst sparks shine sun lines all around emphasis', width: 560, height: 480, thickness: 17, use: 'around' },
];

const BY_ID = new Map<string, DrawnMark>(DRAWN.map((m) => [m.id, m]));
/** Undefined for shapes that are not drawn by hand. */
export const drawnMark = (shape: string | undefined): DrawnMark | undefined => BY_ID.get(shape ?? '');
/** Its line can appear bit by bit: a mark drawn by hand, or a route. */
export const drawsItself = (shape: string | undefined): boolean => shape === 'route' || BY_ID.has(shape ?? '');

/** What shapes and marks are called, on the timeline as well. */
export const SHAPE_NAMES = {
  rect: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', line: 'Line', arrow: 'Arrow', star: 'Star', progress: 'Progress bar', route: 'Route', ...Object.fromEntries(DRAWN.map((m) => [m.id, m.name])),
} as Record<ShapeContent['shape'], string>;

type Drawn = Pick<ShapeContent, 'shape' | 'thickness' | 'drawn' | 'hand' | 'alive'>;

/**
 * Other settings for a mark, or another mark in place of a shape. `ratio` is the width of the frame by its height: a line
 * under something needs another box than a ring around it, and gets one as wide as the old one.
 */
export function changeMark(shape: ShapeContent, { shape: next, thickness, drawn, hand, alive }: { [K in keyof Drawn]?: Drawn[K] | undefined }, ratio: number): void {
  const [before, mark] = [drawnMark(shape.shape), drawnMark(next ?? shape.shape)];
  if (!mark) return;
  if (mark.use !== before?.use) shape.height = Math.min(3, (shape.width * ratio * mark.height) / mark.width);
  Object.assign(shape, { shape: mark.id, thickness: thickness ?? (mark === before && shape.thickness ? shape.thickness : mark.thickness), drawn: drawn ?? shape.drawn ?? 1, hand: hand ?? shape.hand ?? 1 });
  if (alive !== undefined) {
    if (alive) shape.alive = true;
    else delete shape.alive;
  }
}

/** So much of a side of the frame is all of it. */
export const ACROSS = 0.97;

/** A shape in a frame of another shape, as large as before. What went from one side of the frame to the other goes on doing so. */
export function keepShapeSize({ shape, keyframes }: Clip, was: Size, now: Size): void {
  if (!shape) return;
  for (const side of ['width', 'height'] as const) {
    if (!drawsItself(shape.shape) && shape[side] >= ACROSS) continue;
    const by = (was[side] / refScale(was)) * (refScale(now) / now[side]);
    shape[side] = Math.min(3, shape[side] * by);
    for (const key of keyframes[`shape.${side}`] ?? []) key.v = Math.min(3, key.v * by);
  }
}

/** A mark or a route is as large as before in every frame, because the words or the thing it belongs to are too. */
export function refitMark(clip: Clip, was: Size, now: Size): void {
  if (clip.shape && drawsItself(clip.shape.shape)) keepShapeSize(clip, was, now);
}

// ---------------------------------------------------------------------------------------------------------------------
// Life: the same hand always makes the same small differences

/** A number from -1 to 1 that only depends on the two given. */
function chance(seed: number, n: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2147483648 - 1;
}

/** The same without jumps in between: -1 to 1 along a line. */
function drift(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return chance(seed, i) * (1 - s) + chance(seed, i + 1) * s;
}

// ---------------------------------------------------------------------------------------------------------------------
// Paths

const distance = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function bezier(a: Point, b: Point, c: Point, d: Point): Point[] {
  const steps = 48;
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps;
    const u = 1 - t;
    const [p, q, r, s] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [a[0] * p + b[0] * q + c[0] * r + d[0] * s, a[1] * p + b[1] * q + c[1] * r + d[1] * s];
  });
}

/** A line without corners through all the points. */
export function through(points: readonly Point[]): Point[] {
  const at = (i: number): Point => points[Math.min(points.length - 1, Math.max(0, i))]!;
  const out: Point[] = [at(0)];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const part = bezier(b, [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6], c);
    out.push(...part.slice(1));
  }
  return out;
}

/** The same line as points at even distances. */
export function evenly(points: readonly Point[], step: number): { points: Point[]; length: number } {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + distance(points[i - 1]!, points[i]!));
  const length = lengths[lengths.length - 1]!;
  const count = Math.max(2, Math.ceil(length / step));
  const out: Point[] = [];
  let i = 1;
  for (let n = 0; n <= count; n++) {
    const at = (length * n) / count;
    while (i < points.length - 1 && lengths[i]! < at) i++;
    const span = lengths[i]! - lengths[i - 1]!;
    out.push(between(points[i - 1]!, points[i]!, span ? (at - lengths[i - 1]!) / span : 0));
  }
  return { points: out, length };
}

/** The same path, stretched to fill a box. */
function fill(path: readonly Point[], left: number, top: number, right: number, bottom: number): Point[] {
  const [xs, ys] = [path.map((p) => p[0]), path.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return path.map(([x, y]): Point => [left + ((x - x0) / (x1 - x0 || 1)) * (right - left), top + ((y - y0) / (y1 - y0 || 1)) * (bottom - top)]);
}

/** One movement of the pen, before it becomes a line with two edges. */
interface Move {
  path: readonly Point[];
  /** How hard the pen presses where it is put down and where it leaves, 1 for the full thickness. */
  start?: number;
  end?: number;
  /** Length of the swelling at the start and of the thinning at the end, in thicknesses. */
  swell?: number;
  taper?: number;
  /** The pen goes on from the last movement without leaving the paper. */
  joined?: boolean;
}

interface Pen {
  thickness: number;
  /** Which hand draws. */
  seed: number;
  /** A line that lives is drawn again and again, and only what trembles is different. */
  take: number;
}

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
export const soft = (p: number): number => p * p * (3 - 2 * p);
/** Quick at first: a line that waited before it got wider would seem to begin with a knob. */
const swelling = (p: number): number => 1 - (1 - clamp(p, 0, 1)) ** 2;

/** Presses a round pen along a path. `n` tells the movements of one mark apart. */
function press(move: Move, n: number, { thickness, seed, take }: Pen): Ink[] {
  const { start = 0.72, end = 0.72, swell = 1.6, taper = 3 } = move;
  const { points, length } = evenly(move.path, clamp(thickness / 5, 1.2, 4));
  const own = seed * 31 + n * 7;
  const tremble = own + take * 1009;
  // A sure hand strays in one long bend, never in many short ones, which would look shaky.
  const stray = Math.min(thickness * 0.5, length * 0.012);
  const bend = Math.max(thickness * 9, length * 0.4);
  const [inside, outside] = [Math.min(thickness * swell, length * 0.4), Math.min(thickness * taper, length * 0.45)];
  return points.map((p, i): Ink => {
    const before = points[Math.max(0, i - 1)]!;
    const after = points[Math.min(points.length - 1, i + 1)]!;
    const long = distance(before, after) || 1;
    const [dx, dy] = [(after[0] - before[0]) / long, (after[1] - before[1]) / long];
    const at = (length * i) / (points.length - 1);
    const held = Math.min(1, at / (thickness * 2), (length - at) / (thickness * 2));
    const off = stray * held * (drift(own + 1, at / bend) + 0.12 * drift(tremble + 2, at / (thickness * 3.5)));
    const weight = Math.min(start + (1 - start) * swelling(at / inside), end + (1 - end) * swelling((length - at) / outside));
    const flow = weight * (1 + 0.09 * drift(own + 3, at / (thickness * 7)));
    const edge = (side: number) => (thickness / 2) * flow * (1 + 0.075 * drift(tremble + side, at / (thickness * 1.3)) + 0.035 * drift(tremble + side + 1, at / (thickness * 0.42)));
    const [left, right] = [edge(4) + off, edge(6) - off];
    return [p[0] + dy * left, p[1] - dx * left, p[0] - dy * right, p[1] + dx * right];
  });
}

/** Pulls the flat tip of a highlighter along a line. The tip leans, and so do the ends. */
function pull(path: readonly Point[], n: number, band: number, { seed, take }: Pen): Ink[] {
  const { points, length } = evenly(path, clamp(band / 9, 1.5, 6));
  const own = seed * 31 + n * 7 + take * 1009;
  const forwards = points[points.length - 1]![0] >= points[0]![0];
  const lean = band * (0.13 + 0.05 * chance(own, 8));
  return points.map(([x, y], i): Ink => {
    const at = (length * i) / (points.length - 1);
    const rough = (side: number) => band * (0.022 * drift(own + side, at / (band * 1.4)) + 0.009 * drift(own + side + 1, at / (band * 0.2)));
    const near = clamp(1 - Math.min(at, length - at) / (band * 0.09), 0, 1);
    const corner = band * 0.09 * (1 - Math.sqrt(1 - near * near));
    const [top, bottom] = [[x + lean, y - band / 2 + corner + rough(1)], [x - lean, y + band / 2 - corner + rough(3)]] as const;
    return forwards ? [...top, ...bottom] : [...bottom, ...top];
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// The marks

/** The two barbs of an arrow, from the ends to the tip and back, drawn in one go. */
function head(tip: Point, turn: number, size: number, luck: (n: number) => number): Move[] {
  const barb = (side: -1 | 1): Point[] => {
    const reach = size * (1 + 0.07 * luck(20 + side));
    const open = turn + Math.PI + side * (0.6 + 0.05 * luck(24 + side));
    const end: Point = [tip[0] + Math.cos(open) * reach, tip[1] + Math.sin(open) * reach];
    // Bent outwards a little: straight barbs look ruled.
    const bend = open - side * 0.17;
    const mid: Point = [tip[0] + Math.cos(bend) * reach * 0.55, tip[1] + Math.sin(bend) * reach * 0.55];
    return through([end, mid, tip]);
  };
  return [{ path: barb(-1), start: 0.8, end: 1 }, { path: barb(1).toReversed(), start: 1, end: 0.66, joined: true }];
}

/** An arrow along a path whose last point is its tip. */
function arrow(shaft: Point[], size: number, luck: (n: number) => number): Move[] {
  const tip = shaft[shaft.length - 1]!;
  // The head follows where the line was going just before, not its very last bend.
  const back = shaft.findLast((p) => distance(p, tip) >= size * 0.55) ?? shaft[0]!;
  return [{ path: shaft, start: 0.6, end: 0.85, swell: 4 }, ...head(tip, Math.atan2(tip[1] - back[1], tip[0] - back[0]), size, luck)];
}

/** Straight lines away from a point, between two ovals around it. Angles in degrees, 0 up; `long` is how much of the way each one takes. */
function rays(centre: Point, inner: Point, outer: Point, angles: number[], long: (i: number) => number, luck: (n: number) => number): Move[] {
  return angles.map((angle, i): Move => {
    const a = ((angle + 3 * luck(40 + i)) * Math.PI) / 180;
    const share = long(i) * (1 + 0.1 * luck(60 + i));
    const on = (t: number): Point => [centre[0] + Math.sin(a) * (inner[0] + (outer[0] - inner[0]) * t), centre[1] - Math.cos(a) * (inner[1] + (outer[1] - inner[1]) * t)];
    return { path: [on(0.5 - share / 2), on(0.5 + share / 2)], start: 0.62, end: 0.95, swell: 4, taper: 1.2 };
  });
}

/** The movements for a mark in a box of w by h. The line keeps half its thickness clear of the edge, so all of it is in the box. */
const MOVES: Record<Exclude<DrawnShape, 'highlighter'>, (w: number, h: number, thickness: number, luck: (n: number) => number) => Move[]> = {
  'drawn-arrow'(w, h, t, luck) {
    const m = t * 0.6;
    const bow = Math.min(h * 0.3, w * 0.07) * (luck(1) > -0.6 ? 1 : -1);
    const size = clamp(t * 5.2, Math.min(h * 0.4, w * 0.3), Math.min(h * 0.82, w * 0.5));
    return arrow(bezier([m, h / 2 + bow * 0.1], [w * 0.3, h / 2 + bow * 1.2], [w * 0.68, h / 2 + bow * 0.7], [w - m, h / 2]), size, luck);
  },
  'curved-arrow'(w, h, t, luck) {
    const m = t * 0.6;
    const size = clamp(t * 5.2, Math.min(h * 0.3, w * 0.25), Math.min(h * 0.62, w * 0.5));
    const low = h - Math.max(m, size * 0.34);
    return arrow(bezier([m, low], [w * (0.14 + 0.03 * luck(1)), m - h * 0.22], [w * 0.74, m - h * (0.26 + 0.05 * luck(2))], [w - Math.max(m, size * 0.42), low]), size, luck);
  },
  'looped-arrow'(w, h, t, luck) {
    const m = t * 0.6;
    const size = clamp(t * 5.2, Math.min(h * 0.26, w * 0.2), Math.min(h * 0.6, w * 0.4));
    // The pen turns once all the way round while it goes on: a loop without a corner, whatever the box.
    const steps = 160;
    const path: Point[] = [[0, 0]];
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const turn = 0.3 - 0.62 * u - Math.PI * 2 * soft(clamp((u - 0.22) / 0.56, 0, 1)) + 0.06 * luck(1);
      const [x, y] = path[i - 1]!;
      path.push([x + Math.cos(turn), y + Math.sin(turn)]);
    }
    return arrow(fill(path, m, m, w - m, h - Math.max(m, size * 0.3)), size, luck);
  },
  circled(w, h, t, luck) {
    const m = t * 0.75;
    const [rx, ry] = [w / 2 - m, h / 2 - m];
    // It starts at the top right and goes round against the clock, as most people draw it, and on past where it began.
    const [from, turns] = [-0.95 + 0.14 * luck(1), 1.12 + 0.03 * luck(2)];
    const steps = 140;
    const path = Array.from({ length: steps + 1 }, (_, i): Point => {
      const u = i / steps;
      const a = from - u * turns * Math.PI * 2;
      // The start lies inside and the end runs out over it, so there is always a gap between the two.
      const reach = 0.965 - 0.11 * (1 - soft(clamp(u / 0.2, 0, 1))) + 0.02 * u + 0.05 * soft(clamp((u - 0.84) / 0.16, 0, 1)) + 0.012 * Math.cos(a * 2 + 1.1 + luck(3)) + 0.007 * Math.cos(a * 3 + 2 * luck(4));
      return [w / 2 + Math.cos(a) * rx * reach, h / 2 + Math.sin(a) * ry * reach];
    });
    return [{ path, start: 0.5, end: 0.4, swell: 6, taper: 8 }];
  },
  boxed(w, h, t, luck) {
    const m = t * 0.75;
    const over = Math.min(t * 1.2, w * 0.05, h * 0.05);
    const [l, r, top, low] = [m, w - m, m, h - m];
    const tilt = (n: number) => t * 0.35 * luck(n);
    const side = (a: Point, b: Point, n: number): Point[] => {
      const long = distance(a, b);
      const bow = Math.min(t * 0.5, long * 0.012) * luck(n);
      return through([a, [(a[0] + b[0]) / 2 + ((b[1] - a[1]) / long) * bow, (a[1] + b[1]) / 2 - ((b[0] - a[0]) / long) * bow], b]);
    };
    return [
      { path: side([l + tilt(1), top - over * 0.4], [l, low], 2), start: 0.8, end: 1 },
      { path: side([l, low], [r + tilt(3), low], 4), start: 1, end: 1, joined: true },
      { path: side([r + tilt(3), low], [r, top], 5), start: 1, end: 1, joined: true },
      { path: side([r, top], [l - over, top + tilt(6)], 7), start: 1, end: 0.55, joined: true },
    ];
  },
  brackets(w, h, t, luck) {
    const m = t * 0.7;
    const arm = Math.min(w * 0.18, h * 0.32, t * 6);
    const round = Math.min(arm * 0.35, t * 1.1);
    const one = (x: number, inwards: 1 | -1, n: number): Move => {
      const [a, b] = [arm * (1 + 0.08 * luck(n)), arm * (1 + 0.08 * luck(n + 1))];
      const lean = t * 0.3 * luck(n + 2);
      const corner = (y: number, down: 1 | -1): Point[] => bezier([x + inwards * round, y], [x + inwards * round * 0.3, y], [x, y + down * round * 0.3], [x, y + down * round]);
      return {
        path: [...bezier([x + inwards * a, m - lean], [x + inwards * a * 0.7, m - lean * 0.6], [x + inwards * a * 0.5, m], [x + inwards * round, m]), ...corner(m, 1).slice(1), ...corner(h - m, -1).toReversed(), ...bezier([x + inwards * round, h - m], [x + inwards * b * 0.5, h - m], [x + inwards * b * 0.7, h - m + lean], [x + inwards * b, h - m + lean]).slice(1)],
        start: 0.75, end: 0.6,
      };
    };
    return [one(m, 1, 1), one(w - m, -1, 5)];
  },
  underline(w, h, t, luck) {
    const m = t * 0.55;
    const room = Math.max(0, h - 2 * m);
    return [{ path: bezier([m, m + room * 0.62], [w * 0.28, m + room * (1.05 + 0.2 * luck(1))], [w * 0.66, m + room * (0.55 + 0.3 * luck(2))], [w - m, m + room * 0.05]), start: 0.62, end: 0.34, swell: 5, taper: 11 }];
  },
  'double-underline'(w, h, t, luck) {
    const m = t * 0.55;
    const room = Math.max(0, h - 2 * m);
    return [
      { path: bezier([m, m + room * 0.26], [w * 0.3, m + room * (0.36 + 0.08 * luck(1))], [w * 0.66, m + room * 0.12], [w - m, m]), start: 0.65, end: 0.45, swell: 4, taper: 9 },
      { path: bezier([w * (0.1 + 0.03 * luck(2)), m + room], [w * 0.36, m + room * 0.98], [w * 0.6, m + room * (0.78 + 0.08 * luck(3))], [w * (0.86 + 0.03 * luck(4)), m + room * 0.72]), start: 0.65, end: 0.36, swell: 4, taper: 10 },
    ];
  },
  squiggle(w, h, t, luck) {
    const m = t * 0.6;
    const reach = Math.max(0, h / 2 - m);
    const waves = Math.max(2, Math.round((w - 2 * m) / Math.max(h * 1.5, t * 5)));
    const turns = waves * 2 + 1;
    const points = Array.from({ length: turns + 1 }, (_, i): Point => {
      const inside = i > 0 && i < turns;
      return [m + ((w - 2 * m) * (i + (inside ? 0.12 * luck(i + 1) : 0))) / turns, h / 2 + (i % 2 ? -1 : 1) * reach * (inside ? 0.9 + 0.1 * luck(i + 40) : 0.45)];
    });
    return [{ path: through(points), start: 0.72, end: 0.5, taper: 5 }];
  },
  cross(w, h, t, luck) {
    const m = t * 0.6;
    const at = (x: number, y: number): Point => [m + (w - 2 * m) * x, m + (h - 2 * m) * y];
    return [
      { path: bezier(at(0.02, 0.03), at(0.3, 0.27 + 0.05 * luck(1)), at(0.62, 0.7 + 0.05 * luck(2)), at(0.98, 1)), start: 0.8, end: 0.5, taper: 4 },
      { path: bezier(at(1, 0), at(0.72 + 0.05 * luck(3), 0.24), at(0.36, 0.6), at(0, 0.96 + 0.03 * luck(4))), start: 0.8, end: 0.45, taper: 5 },
    ];
  },
  tick(w, h, t, luck) {
    const m = t * 0.6;
    const at = (x: number, y: number): Point => [m + (w - 2 * m) * x, m + (h - 2 * m) * y];
    const low = at(0.34 + 0.02 * luck(1), 1);
    return [
      { path: bezier(at(0, 0.56), at(0.14, 0.66), at(0.26, 0.82), low), start: 0.7, end: 1 },
      { path: bezier(low, at(0.46, 0.66 + 0.04 * luck(2)), at(0.68, 0.3), at(1, 0)), start: 1, end: 0.45, taper: 6, joined: true },
    ];
  },
  scribble(w, h, t, luck) {
    const m = t * 0.6;
    const slant = Math.min(w * 0.3, h * 0.42);
    const turns = clamp(Math.round((w - 2 * m - slant) / (t * 1.15)), 5, 60);
    const step = (w - 2 * m - slant) / turns;
    // Pulled back and forth in one go, short at the ends and long in the middle. The turns are tight, but a hand never makes a corner.
    const points = Array.from({ length: turns + 1 }, (_, i): Point => {
      const inside = (h - 2 * m) * (0.2 * (1 - Math.sin((Math.PI * i) / turns)) + 0.1 * Math.abs(luck(i + 90)));
      return i % 2 ? [m + slant + i * step, m + inside] : [m + i * step, h - m - inside];
    });
    const path: Point[] = [points[0]!];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const round = t * (0.9 + 0.3 * luck(i));
      path.push(...bezier(a, [a[0] + round, a[1] + (b[1] - a[1]) * 0.12], [b[0] - round, b[1] - (b[1] - a[1]) * 0.12], b).slice(1));
    }
    return [{ path, start: 0.7, end: 0.5, swell: 3, taper: 6 }];
  },
  sparks(w, h, t, luck) {
    const m = t * 0.6;
    const centre: Point = [w / 2, h + h * 0.18];
    // Three lines fan out as far as the box is wide, whatever its shape.
    const wide = (Math.atan2(w / 2 - m, h * 0.72) * 180) / Math.PI;
    const reach: Point = [(w / 2 - m) / Math.sin((wide * Math.PI) / 180), centre[1] - m];
    return rays(centre, [reach[0] * 0.42, reach[1] * 0.42], reach, [-wide, 0, wide], (i) => (i === 1 ? 0.98 : 0.86), luck);
  },
  burst(w, h, t, luck) {
    const m = t * 0.6;
    const outer: Point = [w / 2 - m, h / 2 - m];
    const count = 2 * clamp(Math.round((Math.PI * (outer[0] + outer[1])) / (t * 13)), 4, 11);
    const long = Math.min(outer[0], outer[1]) * 0.27;
    return rays([w / 2, h / 2], [outer[0] - long, outer[1] - long], outer, Array.from({ length: count }, (_, i) => (i * 360) / count + 4), (i) => (i % 2 ? 0.58 : 0.95), luck);
  },
};

/** How often a line that lives is drawn again, and how many drawings there are before they repeat. */
const TAKES = { perSecond: 8, count: 4 };
export const takeAt = (seconds: number): number => ((Math.floor(seconds * TAKES.perSecond + 1e-6) % TAKES.count) + TAKES.count) % TAKES.count;

/** Every stroke of a mark, in the order they are drawn, for a box of this size in reference pixels. */
export function penStrokes(shape: Pick<ShapeContent, 'shape' | 'thickness' | 'hand'>, width: number, height: number, take = 0): PenStroke[] {
  const mark = drawnMark(shape.shape);
  if (!mark || !(width > 0 && height > 0)) return [];
  const { id } = mark;
  const wanted = shape.thickness ?? mark.thickness;
  const pen: Pen = { thickness: clamp(wanted, 0.5, Math.max(1, Math.min(width, height) * 0.7)), seed: shape.hand ?? 1, take };
  const luck = (n: number) => chance(pen.seed * 53, n);
  const lines: { ink: Ink[]; path: readonly Point[]; round: boolean; joined: boolean }[] = [];
  if (id === 'highlighter') {
    // As many pulls next to each other as it takes to fill the box, back and forth.
    const rows = Math.max(1, Math.round(height / wanted));
    const band = (height / rows) * (rows > 1 ? 1.08 : 1);
    for (let i = 0; i < rows; i++) {
      const y = (height * (i + 0.5)) / rows;
      const bow = band * 0.05 * luck(i + 1);
      const path = bezier([band * 0.13, y + bow], [width * 0.3, y - bow * 0.6], [width * 0.7, y - bow * 0.4], [width - band * 0.13, y - bow]);
      const way = i % 2 ? path.toReversed() : path;
      lines.push({ ink: pull(way, i, band, pen), path: way, round: false, joined: false });
    }
  } else {
    MOVES[id](width, height, pen.thickness, luck).forEach((move, i) => lines.push({ ink: press(move, i, pen), path: move.path, round: true, joined: !!move.joined }));
  }
  return timed(lines);
}

/** Seconds a hand takes for a mark that size: a tick is quick, a scribble takes its time. */
export function drawingTime(strokes: readonly PenStroke[]): number {
  const long = strokes.reduce((sum, { ink }) => sum + ink.reduce((l, [ax, ay, bx, by], i) => (i ? l + Math.hypot((ax + bx - ink[i - 1]![0] - ink[i - 1]![2]) / 2, (ay + by - ink[i - 1]![1] - ink[i - 1]![3]) / 2) : 0), 0), 0);
  return Math.round(clamp(0.2 + long / 2400 + strokes.length * 0.03, 0.3, 1.3) * 20) / 20;
}

/** Shares the time out among the strokes by their length. Going to the next one through the air is quicker than drawing. */
function timed(lines: { ink: Ink[]; path: readonly Point[]; round: boolean; joined: boolean }[]): PenStroke[] {
  const lengths = lines.map(({ path }) => path.reduce((sum, p, i) => sum + (i ? distance(path[i - 1]!, p) : 0), 0));
  const drawn = lengths.reduce((a, b) => a + b, 0);
  // A short stroke among long ones still takes the time a hand needs for it.
  const spans = lengths.map((l) => Math.max(l, (drawn / lines.length) * 0.45));
  const ways = lines.map(({ path, joined }, i) => (i && !joined ? 0.35 * distance(lines[i - 1]!.path[lines[i - 1]!.path.length - 1]!, path[0]!) + drawn * 0.02 : 0));
  const total = [...spans, ...ways].reduce((a, b) => a + b, 0) || 1;
  let clock = 0;
  return lines.map(({ ink, round }, i) => {
    const from = clock + ways[i]!;
    clock = from + spans[i]!;
    return { ink, round, from: from / total, to: clock / total };
  });
}

/** What is on the paper when `drawn` of the drawing is done, 0 to 1. A hand starts and ends every stroke gently. */
export function drawnSoFar(strokes: readonly PenStroke[], drawn: number): PenStroke[] {
  if (drawn >= 1) return [...strokes];
  return strokes.flatMap((stroke) => {
    const share = (drawn - stroke.from) / (stroke.to - stroke.from);
    if (!(share > 0)) return [];
    if (share >= 1) return [stroke];
    const { ink } = stroke;
    const at = (0.45 * share + 0.55 * soft(share)) * (ink.length - 1);
    const [a, b] = [ink[Math.floor(at)]!, ink[Math.min(ink.length - 1, Math.floor(at) + 1)]!];
    const last = a.map((v, i) => v + (b[i]! - v) * (at % 1)) as unknown as Ink;
    return [{ ...stroke, ink: [...ink.slice(0, Math.floor(at) + 1), last] }];
  });
}

/** The room a mark needs around its box: a line drawn by hand does not stop exactly at the edge. */
export function inkReach(strokes: readonly PenStroke[], width: number, height: number): number {
  let most = 0;
  const seen = (x: number, y: number) => { most = Math.max(most, -x, -y, x - width, y - height); };
  for (const { ink, round } of strokes) {
    for (const [ax, ay, bx, by] of ink) {
      seen(ax, ay);
      seen(bx, by);
    }
    if (!round) continue;
    for (const [ax, ay, bx, by] of [ink[0]!, ink[ink.length - 1]!]) {
      const [x, y, tip] = [(ax + bx) / 2, (ay + by) / 2, Math.hypot(bx - ax, by - ay) / 2];
      seen(x - tip, y - tip);
      seen(x + tip, y + tip);
    }
  }
  return most;
}
