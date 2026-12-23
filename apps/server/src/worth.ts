/**
 * Which seconds of a film are worth seeing: the picture is sharp, the camera is held calmly or moves evenly, and something moves in it. All of it is
 * compared within one film only, so that the best seconds of a dark or soft one stand out as well.
 */
import type { Asset } from '@cutroom/core';
import { fromUs, type Ffmpeg, type RunOptions } from './ffmpeg';

const [WIDTH, HEIGHT] = [320, 180];
const FRAME = WIDTH * HEIGHT;
/** Pictures a second that are looked at, fewer in a long film. */
const RATE = 8;
const MOST_PICTURES = 6000;
/** Seconds that one score stands for, more in a long film. */
const STEP = 0.25;
const MOST_SCORES = 1200;
/** The farthest the camera is followed from one picture to the next, a share of the width or height. */
const REACH = 0.08;
/** The same share, by which a hand changes its pace without anybody noticing. */
const CALM = 0.012;

/** One picture, next to the one before it. */
export interface Glimpse {
  /** How much fine detail there is. */
  sharp: number;
  /** How much it differs, out of 255. */
  change: number;
  /** How far the camera moved, shares of the width and height. */
  x: number;
  y: number;
}

export async function findWorth(ffmpeg: Ffmpeg, proxy: string, duration: number, options: RunOptions = {}): Promise<NonNullable<Asset['worth']> | null> {
  const rate = Math.min(RATE, MOST_PICTURES / Math.max(1, duration));
  const seen: Glimpse[] = [];
  const picture = Buffer.alloc(FRAME);
  let before: Picture | null = null;
  let filled = 0;
  for await (const chunk of ffmpeg.read([...fromUs(proxy), '-an', '-vf', `fps=${rate},scale=${WIDTH}:${HEIGHT}:flags=area,format=gray`, '-f', 'rawvideo', 'pipe:1'], options)) {
    for (let at = 0; at < chunk.length; ) {
      const taken = chunk.copy(picture, filled, at);
      at += taken;
      filled += taken;
      if (filled < FRAME) break;
      filled = 0;
      const now = lookAt(picture);
      seen.push(glimpse(now, before));
      before = now;
    }
  }
  return worthOf(seen, rate, Math.max(STEP, duration / MOST_SCORES));
}

interface Picture {
  data: Buffer;
  sharp: number;
  /** The average of every column and of every row. When the camera moves, they move along. */
  columns: Float32Array;
  rows: Float32Array;
}

function lookAt(source: Buffer): Picture {
  const data = Buffer.from(source);
  const [columns, rows] = [new Float32Array(WIDTH), new Float32Array(HEIGHT)];
  let sharp = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const i = y * WIDTH + x;
      const v = data[i]!;
      columns[x]! += v / HEIGHT;
      rows[y]! += v / WIDTH;
      if (x && y && x < WIDTH - 1 && y < HEIGHT - 1) sharp += (4 * v - data[i - 1]! - data[i + 1]! - data[i - WIDTH]! - data[i + WIDTH]!) ** 2;
    }
  }
  return { data, sharp: Math.sqrt(sharp / FRAME), columns, rows };
}

/** By how many places the second line has to be moved to lie best over the first. */
function shift(a: Float32Array, b: Float32Array): number {
  const reach = Math.round(a.length * REACH);
  let [best, least] = [0, Infinity];
  for (let by = -reach; by <= reach; by++) {
    let sum = 0;
    for (let i = reach; i < a.length - reach; i++) sum += Math.abs(a[i]! - b[i + by]!);
    // Without anything to hold on to, the camera counts as still.
    const cost = sum / (a.length - 2 * reach) + 0.002 * Math.abs(by);
    if (cost < least) [best, least] = [by, cost];
  }
  return best;
}

function glimpse(now: Picture, before: Picture | null): Glimpse {
  if (!before) return { sharp: now.sharp, change: 0, x: 0, y: 0 };
  let change = 0;
  for (let i = 0; i < FRAME; i++) change += Math.abs(now.data[i]! - before.data[i]!);
  return { sharp: now.sharp, change: change / FRAME, x: shift(before.columns, now.columns) / WIDTH, y: shift(before.rows, now.rows) / HEIGHT };
}

const within = (value: number): number => Math.min(1, Math.max(0, value));

/** Scores from pictures that follow each other at an even rate. Null without any. */
export function worthOf(seen: readonly Glimpse[], rate: number, step: number): NonNullable<Asset['worth']> | null {
  if (seen.length < 2) return null;
  const high = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(0.85 * (values.length - 1))]! || 1;
  const sharpest = high(seen.map((s) => s.sharp));
  // Below this it is the noise of the camera and no movement.
  const liveliest = Math.max(1.5, high(seen.slice(1).map((s) => s.change)));
  // The first picture has none before it, and the second one no pace that could have changed.
  const jolt = (i: number): number => {
    const [a, b] = [seen[i - 1], seen[i]];
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
  };
  const all = seen.map((s, i) => 0.45 * within(s.sharp / sharpest) ** 2 + 0.35 * Math.exp(-((jolt(Math.max(2, i)) / CALM) ** 2) / 2) + 0.2 * within(seen[Math.max(1, i)]!.change / liveliest));
  const scores = Array.from({ length: Math.ceil(seen.length / (rate * step)) }, (_, i) => {
    const part = all.slice(Math.floor(i * rate * step), Math.max(Math.floor(i * rate * step) + 1, Math.floor((i + 1) * rate * step)));
    return Math.round((100 * part.reduce((sum, v) => sum + v, 0)) / Math.max(1, part.length));
  });
  return { step: Math.round(step * 1000) / 1000, scores };
}
