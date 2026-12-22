import { describe, expect, it } from 'vitest';
import { loudestMoment, peakToByte } from './peaks';

/** Ten milliseconds each. */
const peaks = (levels: number[]) => ({ sampleRate: 48_000, bucket: 480, data: Uint8Array.from(levels, peakToByte) });

describe('loudestMoment', () => {
  it('finds the middle of a swell', () => {
    const swell = Array.from({ length: 60 }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / 60) ** 3);
    expect(loudestMoment(peaks(swell))).toBeCloseTo(0.3, 1);
  });

  it('is the beginning of a sound that starts loud, also when it gets louder still', () => {
    expect(loudestMoment(peaks([1, 0.5, 0.3, 0.1, 0.05, 0, 0.4, 0.1]))).toBe(0);
    expect(loudestMoment(peaks([0.26, 0.25, 0.23, 0.2, 0.3, 0.5, 0.65, 0.7, 0.65, 0.4, 0.3, 0.1]))).toBe(0);
  });

  it('takes the first of several strokes that are about as loud, and no single high sample', () => {
    const strokes = [0, 0, 0, 0.9, 0.8, 0.2, 0, 0, 0, 0, 1, 0.8, 0.2, 0];
    expect(loudestMoment(peaks(strokes))).toBeLessThan(0.05);
    expect(loudestMoment(peaks([0, 0, 0, 1, 0, 0, 0, 0, 0.7, 0.7, 0.7, 0.7, 0.7, 0]))).toBeCloseTo(0.105, 2);
  });

  it('is the beginning when there is nothing to hear', () => {
    expect(loudestMoment(peaks([0, 0, 0]))).toBe(0);
    expect(loudestMoment(peaks([]))).toBe(0);
  });
});
