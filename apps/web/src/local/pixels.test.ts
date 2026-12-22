import { describe, expect, it } from 'vitest';
import { boxMean, distanceTo, extreme, regionsOf, shrink, smoothed, studyFactor } from './pixels';

const gray = (width: number, height: number, at: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...Array<number>(3).fill(at(i % width, Math.floor(i / width))), 255], i * 4);
  return { width, height, data };
};

describe('pixels', () => {
  it('averages the narrow blocks at the right and lower edge over the pixels they really have', () => {
    const small = shrink(gray(5, 5, (x, y) => (x === 4 || y === 4 ? 200 : 100)), 2);
    expect([small.width, small.height]).toEqual([3, 3]);
    expect([0, 2, 6, 8].map((i) => small.data[i * 4])).toEqual([100, 200, 200, 200]);
  });

  it('shrinks by a whole number that brings a picture under the limit', () => {
    expect(studyFactor(1000, 1000, 1_000_000)).toBe(1);
    expect(studyFactor(4000, 3000, 1_000_000)).toBe(4);
  });

  it('smooths without darkening the borders', () => {
    expect(new Set(smoothed(gray(7, 4, () => 90)))).toEqual(new Set([90 * 16]));
    expect(smoothed(gray(3, 1, (x) => (x === 1 ? 160 : 0)))[3]).toBe(160 * 8);
  });

  it('means only what lies inside the picture', () => {
    const mean = boxMean(Float32Array.from([1, 2, 3, 4, 5]), 5, 1, 1);
    expect([...mean]).toEqual([1.5, 2, 3, 4, 4.5]);
    expect(boxMean(new Float32Array(12).fill(7), 4, 3, 9)[5]).toBeCloseTo(7);
  });

  it('finds the highest and the lowest value around a pixel', () => {
    const values = Uint8Array.from([0, 0, 0, 0, 9, 0, 0, 0, 0]);
    expect([...extreme(values, 3, 3, 1, true)]).toEqual(Array(9).fill(9));
    expect([...extreme(values.map((v) => 9 - v), 3, 3, 1, false)]).toEqual(Array(9).fill(0));
  });

  it('measures the way to the closest mark in all directions', () => {
    const marked = new Uint8Array(25);
    marked[12] = 1;
    const far = distanceTo(marked, 5, 5);
    expect([far[12], far[10], far[14], far[2], far[22]]).toEqual([0, 2, 2, 2, 2]);
    expect(far[0]).toBeCloseTo(2.8);
  });

  it('keeps places apart that only touch at a corner', () => {
    const { of, regions } = regionsOf(Uint8Array.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 4, 4);
    expect(regions.map((r) => [r.size, r.touchesBorder])).toEqual([[1, false], [1, false], [1, true]]);
    expect(of[15]).toBe(3);
  });
});
