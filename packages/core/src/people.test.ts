import { describe, expect, it } from 'vitest';
import { appearances, bestLook, takingTurns } from './people';
import type { FaceBox, FaceTrack } from './types';

const face = (x: number, y = 0.4, w = 0.1): FaceBox => ({ x, y, w, h: w * 1.6 });
const track = (samples: FaceBox[][]): FaceTrack => ({ interval: 0.2, samples });
const all = [{ start: 0, end: 60 }];
const paths = (faces: FaceTrack, cuts?: number[]) => appearances(faces, all, cuts).map((p) => p.seen.map(({ box }) => Math.round(box.x * 100)));

describe('people in a film', () => {
  it('keeps two people apart when the order of the boxes changes', () => {
    const samples = Array.from({ length: 10 }, (_, i) => (i % 2 ? [face(0.3 + i * 0.01), face(0.7)] : [face(0.7), face(0.3 + i * 0.01)]));
    expect(paths(track(samples)).map((p) => p.length)).toEqual([10, 10]);
    expect(paths(track(samples)).some((p) => p.every((x) => x === 70))).toBe(true);
  });

  it('follows people who pass each other', () => {
    const samples = Array.from({ length: 15 }, (_, i) => [face(0.2 + i * 0.04, 0.38), face(0.76 - i * 0.04, 0.42)]);
    for (const path of paths(track(samples))) {
      const steps = path.slice(1).map((x, i) => Math.sign(x - path[i]!));
      expect(new Set(steps).size).toBe(1);
    }
  });

  it('waits a second for somebody who looks away, not longer', () => {
    const gone = (n: number) => track([[face(0.5)], [face(0.5)], ...Array.from({ length: n }, () => []), [face(0.52)], [face(0.52)]]);
    expect(paths(gone(3))).toHaveLength(1);
    expect(paths(gone(7))).toHaveLength(2);
  });

  it('starts anew at a cut, and only looks where it is asked to', () => {
    const samples = Array.from({ length: 20 }, () => [face(0.5)]);
    expect(paths(track(samples), [2])).toHaveLength(2);
    expect(appearances(track(samples), [{ start: 1, end: 1.4 }])[0]!.seen).toHaveLength(3);
  });

  it('puts the largest first and shows them at their best', () => {
    const samples = Array.from({ length: 5 }, (_, i) => [face(0.2, 0.4, 0.05), face(0.7, 0.4, 0.1 + i * 0.02)]);
    const [first] = appearances(track(samples), all);
    expect(first!.seen[0]!.box.x).toBe(0.7);
    expect(bestLook(first!).t).toBeCloseTo(0.8, 6);
  });

  it('lets one blur take care of people who come one after the other', () => {
    const samples = Array.from({ length: 40 }, (_, i) => [...(i < 10 ? [face(0.2)] : []), ...(i > 14 && i < 30 ? [face(0.8)] : []), ...(i > 5 && i < 36 ? [face(0.5)] : [])]);
    const groups = takingTurns(appearances(track(samples), all), 0.4);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.length).sort()).toEqual([1, 2]);
    expect(takingTurns(appearances(track(samples), all), 3)).toHaveLength(3);
  });
});
