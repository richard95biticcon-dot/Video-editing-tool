/**
 * Finds the small camera picture in a recording of a screen, a stream or a call: a box whose straight edges stay where they are for the
 * whole recording, with somebody's face in it, or at least with something that keeps moving.
 */
import type { Area, FaceBox } from '@cutroom/core';

/** One frame, made small. */
export interface Look {
  width: number;
  height: number;
  /** RGBA. */
  data: Uint8ClampedArray;
}

/** A difference between two neighbours, in any colour, that counts as an edge. Out of 255. */
const EDGE = 14;
/** The same between two moments, which counts as movement. */
const MOVES = 7;
/** In how many of the frames an edge has to be, along how much of a side. */
const LASTS = 0.6;
/** Sizes a camera picture has, as shares of the recording. */
const SMALLEST = 0.07;
const WIDEST = 0.5;
const TALLEST = 0.75;
/** The edge of the recording is a straight line too, but it says nothing about a box. */
const BORDER = 0.8;
/** The most upright lines that are tried against each other. */
const LINES = 60;

/** A face this small belongs to a camera picture and not to a film of somebody. */
const SMALL_FACE = 0.3;
/** The same where no straight edges speak for a camera picture, and how near to a corner it has to lie then. */
const CUT_OUT_FACE = 0.2;
const CORNER = 0.12;

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

/** Running sums along one direction, so that the average of any stretch takes two lookups. */
class Lines {
  private readonly sums: Float32Array;

  /** `strength` holds `length` values for every one of `count` lines. */
  constructor(readonly count: number, readonly length: number, strength: (line: number, at: number) => number) {
    this.sums = new Float32Array(count * (length + 1));
    for (let line = 0; line < count; line++) {
      for (let at = 0, sum = 0; at < length; at++) this.sums[line * (length + 1) + at + 1] = sum += strength(line, at);
    }
  }

  average(line: number, from: number, to: number): number {
    const row = line * (this.length + 1);
    return (this.sums[row + to]! - this.sums[row + from]!) / Math.max(1, to - from);
  }

  /** The lines that are strong enough, and of neighbours only the stronger. */
  private peaks(score: (line: number) => number): { line: number; score: number }[] {
    const all = Array.from({ length: this.count }, (_, line) => score(line));
    return all.flatMap((s, line) => (s >= LASTS && s >= (all[line - 1] ?? 0) && s >= (all[line + 1] ?? 0) ? [{ line, score: s }] : []));
  }

  /** Lines that are strong all the way between two points. */
  between(from: number, to: number): number[] {
    return this.peaks((line) => this.average(line, from, to)).map((p) => p.line);
  }

  /** Lines that are strong somewhere, for at least `reach` in a row. */
  somewhere(reach: number, most: number): number[] {
    const best = (line: number) => {
      let top = 0;
      for (let at = 0; at + reach <= this.length; at += 2) top = Math.max(top, this.average(line, at, at + reach));
      return top;
    };
    return this.peaks(best).sort((a, b) => b.score - a.score).slice(0, most).map((p) => p.line).sort((a, b) => a - b);
  }
}

/** The face that is small, and stays about where it is. */
export function steadyFace(faces: readonly (readonly FaceBox[])[]): FaceBox | null {
  const all = faces.flat().filter((f) => f.h < SMALL_FACE);
  const looked = faces.filter((f) => f.length).length;
  let best: FaceBox[] = [];
  for (const seed of all) {
    const near = all.filter((f) => Math.hypot(f.x - seed.x, f.y - seed.y) < seed.h * 1.2 && Math.abs(Math.log2(f.h / seed.h)) < 0.7);
    if (near.length > best.length) best = near;
  }
  if (best.length < Math.max(2, looked * 0.4)) return null;
  const usual = (key: 'x' | 'y' | 'w' | 'h') => best.map((f) => f[key]).sort((a, b) => a - b)[Math.floor(best.length / 2)]!;
  return { x: usual('x'), y: usual('y'), w: usual('w'), h: usual('h') };
}

/**
 * What a camera usually shows around a face, for pictures without straight edges: round ones, or somebody cut out in front of a game. They are
 * small and lie in a corner. Anybody else sits in the film itself, as in the wide and the close shots of a conversation.
 */
export function aroundFace({ x, y, w, h }: FaceBox): Area | null {
  const [width, height] = [Math.min(1, w * 2.6), Math.min(1, h * 2.1)];
  const area = { x: clamp(x - width / 2, 0, 1 - width), y: clamp(y + h * 0.15 - height / 2, 0, 1 - height), width, height };
  const [aside, upright] = [Math.min(area.x, 1 - area.x - width), Math.min(area.y, 1 - area.y - height)];
  return h < CUT_OUT_FACE && Math.max(aside, upright) < CORNER ? area : null;
}

export function findInset(looks: readonly Look[], face: FaceBox | null = null): Area | null {
  const [first] = looks;
  if (!first || looks.length < 2) return face && aroundFace(face);
  const { width: W, height: H } = first;
  // How often there is an edge left of a pixel, or above it.
  const [beside, above, moving] = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
  looks.forEach(({ data }, i) => {
    const before = looks[i - 1]?.data;
    const apart = (a: number, b: number) => Math.max(Math.abs(data[a]! - data[b]!), Math.abs(data[a + 1]! - data[b + 1]!), Math.abs(data[a + 2]! - data[b + 2]!));
    for (let y = 0, at = 0; y < H; y++) {
      for (let x = 0; x < W; x++, at++) {
        const p = at * 4;
        if (x && apart(p, p - 4) > EDGE) beside[at]! += 1 / looks.length;
        if (y && apart(p, p - W * 4) > EDGE) above[at]! += 1 / looks.length;
        if (before && Math.abs(data[p]! - before[p]!) + Math.abs(data[p + 1]! - before[p + 1]!) + Math.abs(data[p + 2]! - before[p + 2]!) > MOVES * 3) moving[at]! += 1 / (looks.length - 1);
      }
    }
  });
  // An edge between two pixels of the small picture falls to the one or the other from line to line.
  const upright = new Lines(W, H, (x, y) => Math.min(1, Math.max(beside[y * W + x]!, x + 1 < W ? beside[y * W + x + 1]! : 0) / 0.85));
  const level = new Lines(H, W, (y, x) => Math.min(1, Math.max(above[y * W + x]!, y + 1 < H ? above[(y + 1) * W + x]! : 0) / 0.85));
  const activity = new Lines(H, W, (y, x) => moving[y * W + x]!);
  const busy = (x0: number, y0: number, x1: number, y1: number) => {
    let sum = 0;
    let rows = 0;
    for (let y = y0; y < y1; y += 2, rows++) sum += activity.average(y, x0, x1);
    return sum / Math.max(1, rows);
  };

  const xs = [...new Set([0, ...upright.somewhere(Math.round(H * 0.09), LINES), W])];
  const side = (lines: Lines, line: number, from: number, to: number) => (line <= 0 || line >= lines.count ? BORDER : lines.average(line, from, to));
  const found: { x0: number; y0: number; x1: number; y1: number; score: number }[] = [];
  for (const [i, x0] of xs.entries()) {
    for (const x1 of xs.slice(i + 1)) {
      const width = (x1 - x0) / W;
      if (width < SMALLEST || width > WIDEST || (face && (x0 / W > face.x - face.w * 0.4 || x1 / W < face.x + face.w * 0.4))) continue;
      const ys = [...new Set([0, ...level.between(x0, x1), H])];
      for (const [j, y0] of ys.entries()) {
        for (const y1 of ys.slice(j + 1)) {
          const height = (y1 - y0) / H;
          const shape = (x1 - x0) / (y1 - y0);
          if (height < SMALLEST * 1.4 || height > TALLEST || shape < 0.5 || shape > 2.4) continue;
          if (face && (y0 / H > face.y - face.h * 0.4 || y1 / H < face.y + face.h * 0.4 || face.h / height < 0.14)) continue;
          const sides = [side(upright, x0, y0, y1), side(upright, x1, y0, y1), side(level, y0, x0, x1), side(level, y1, x0, x1)];
          const weakest = Math.min(...sides);
          if (weakest < LASTS) continue;
          // Of two frames around each other, the inner one is where the picture begins.
          found.push({ x0, y0, x1, y1, score: weakest + sides.reduce((a, b) => a + b) / 8 - (width + height) * 0.12 });
        }
      }
    }
  }
  found.sort((a, b) => b.score - a.score);
  if (!face) {
    const all = busy(0, 0, W, H);
    // Without a face, only what keeps moving on a screen that mostly stands still is certain enough.
    const sure = found.slice(0, 40).filter((f) => {
      const inside = busy(f.x0, f.y0, f.x1, f.y1);
      const margin = Math.min(f.x0 / W, f.y0 / H, 1 - f.x1 / W, 1 - f.y1 / H);
      return margin < 0.12 && inside > 0.12 && inside > all * 2;
    });
    found.splice(0, found.length, ...sure);
  }
  const [best] = found;
  if (!best) return face && aroundFace(face);
  // The line itself is half a pixel of the small picture, several of the large one.
  const [x0, x1] = [best.x0 && best.x0 + 1, best.x1 < W ? best.x1 - 0.5 : W];
  const [y0, y1] = [best.y0 && best.y0 + 1, best.y1 < H ? best.y1 - 0.5 : H];
  const four = (n: number) => Math.round(n * 10_000) / 10_000;
  return { x: four(x0 / W), y: four(y0 / H), width: four((x1 - x0) / W), height: four((y1 - y0) / H) };
}
