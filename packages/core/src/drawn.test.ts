import { describe, expect, it } from 'vitest';
import { DRAWN, drawingTime, drawnSoFar, inkReach, penStrokes, takeAt, type PenStroke } from './drawn';
import type { DrawnShape } from './types';

const centres = (stroke: PenStroke): [number, number][] => stroke.ink.map(([ax, ay, bx, by]) => [(ax + bx) / 2, (ay + by) / 2]);
const wide = (stroke: PenStroke): number[] => stroke.ink.map(([ax, ay, bx, by]) => Math.hypot(bx - ax, by - ay));
const size = (strokes: PenStroke[]) => {
  const xs = strokes.flatMap((s) => s.ink.flatMap(([ax, , bx]) => [ax, bx]));
  const ys = strokes.flatMap((s) => s.ink.flatMap(([, ay, , by]) => [ay, by]));
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
};

describe('a mark drawn by hand', () => {
  it('fills its box and hardly reaches out of it, whatever the size, the pen and the hand', () => {
    for (const { id, thickness } of DRAWN) {
      for (const [w, h] of [[500, 400], [900, 60], [80, 500], [60, 40], [3000, 1800]] as const) {
        for (const hand of [1, 2, 77]) {
          const strokes = penStrokes({ shape: id, thickness, hand }, w, h);
          expect(strokes.flatMap((s) => s.ink).flat().every(Number.isFinite), `${id} at ${w} by ${h}`).toBe(true);
          expect(inkReach(strokes, w, h), `${id} at ${w} by ${h}, hand ${hand}`).toBeLessThan(thickness * 1.3 + 2 + w * 0.005);
          expect(size(strokes).width, `${id} at ${w} by ${h}`).toBeGreaterThan(w * 0.45);
        }
      }
    }
  });

  it('is the same every time for the same hand, and a little different for another', () => {
    for (const { id } of DRAWN) {
      const one = penStrokes({ shape: id, hand: 3 }, 500, 300);
      expect(penStrokes({ shape: id, hand: 3 }, 500, 300)).toEqual(one);
      expect(penStrokes({ shape: id, hand: 4 }, 500, 300), id).not.toEqual(one);
    }
  });

  it('trembles without going anywhere when it lives', () => {
    for (const { id, thickness } of DRAWN) {
      const [still, next] = [0, 1].map((take) => penStrokes({ shape: id }, 500, 300, take));
      expect(next, id).not.toEqual(still);
      const moved = still!.flatMap((s, i) => centres(s).map(([x, y], n) => Math.hypot(x - centres(next![i]!)[n]![0], y - centres(next![i]!)[n]![1])));
      expect(Math.max(...moved), id).toBeLessThan(thickness * 0.35);
    }
    expect([0, 0.1, 0.125, 0.5, 0.51].map(takeAt)).toEqual([0, 0, 1, 0, 0]);
  });

  it('keeps its pen and its head when an arrow gets longer', () => {
    const head = (length: number) => {
      const [, barb] = penStrokes({ shape: 'drawn-arrow', thickness: 18 }, length, 170);
      return size([barb!]).width;
    };
    expect(head(1200) / head(420)).toBeCloseTo(1, 1);
    const thick = (length: number) => Math.max(...wide(penStrokes({ shape: 'drawn-arrow', thickness: 18 }, length, 170)[0]!));
    expect(thick(1200) / thick(420)).toBeCloseTo(1, 0);
  });

  it('presses less where it lets go than in the middle', () => {
    const widths = wide(penStrokes({ shape: 'underline', thickness: 20 }, 520, 40)[0]!);
    expect(widths[0]!).toBeLessThan(widths[Math.floor(widths.length / 2)]! * 0.8);
    expect(widths.at(-1)!).toBeLessThan(widths[Math.floor(widths.length / 2)]! * 0.5);
  });

  it('fills a high box with several pulls of a highlighter, and one pull is never patched', () => {
    const pulls = (height: number) => penStrokes({ shape: 'highlighter', thickness: 60 }, 500, height);
    expect([pulls(60), pulls(125), pulls(180)].map((p) => p.length)).toEqual([1, 2, 3]);
    // Pulled there and back again, each has its edges the same way round, or the overlap would become a hole.
    const turning = pulls(180).map(({ ink }) => Math.sign((ink.at(-1)![0] - ink[0]![0]) * (ink[0]![3] - ink[0]![1])));
    expect(new Set(turning).size).toBe(1);
  });
});

describe('drawing itself', () => {
  const long = (strokes: PenStroke[]) => strokes.reduce((sum, s) => sum + centres(s).reduce((l, p, i, all) => (i ? l + Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1]) : 0), 0), 0);

  it('begins with nothing, ends with all of it, and only ever adds', () => {
    for (const { id } of DRAWN) {
      const all = penStrokes({ shape: id }, 500, 300);
      expect(drawnSoFar(all, 0)).toEqual([]);
      expect(drawnSoFar(all, 1)).toEqual(all);
      expect(drawnSoFar(all, 0.02).length, `${id} shows something at once`).toBe(1);
      const steps = Array.from({ length: 41 }, (_, i) => long(drawnSoFar(all, i / 40)));
      expect(steps.every((l, i) => !i || l >= steps[i - 1]!), id).toBe(true);
    }
  });

  it('draws the line of an arrow first and then its head, without a jump in between', () => {
    const all = penStrokes({ shape: 'drawn-arrow' }, 440, 170);
    expect(drawnSoFar(all, all[0]!.to - 0.01)).toHaveLength(1);
    expect(drawnSoFar(all, 0.99)).toHaveLength(3);
    // The two halves of the head are one movement.
    expect(all[2]!.from).toBe(all[1]!.to);
    expect(all[1]!.from).toBeGreaterThan(all[0]!.to);
  });

  it('takes longer for more line, within reason', () => {
    const time = (shape: DrawnShape, w: number, h: number) => drawingTime(penStrokes({ shape }, w, h));
    expect(time('underline', 300, 34)).toBeLessThan(time('circled', 480, 380));
    expect(time('scribble', 1000, 900)).toBeLessThanOrEqual(1.3);
    expect(time('tick', 40, 30)).toBeGreaterThanOrEqual(0.3);
  });
});
