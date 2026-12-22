import { describe, expect, it } from 'vitest';
import { distinct, trackFaces, type Face } from './track';

const face = (x: number, w: number, open?: number): Face => ({ x, y: 0.4, w, h: w * 1.4, score: 0.9, ...(open === undefined ? {} : { open }) });

describe('faces', () => {
  it('keeps the surer find when the same face was found twice', () => {
    expect(distinct([{ ...face(0.3, 0.1), score: 0.6 }, face(0.305, 0.11), face(0.7, 0.1)]).map((f) => f.x)).toEqual([0.305, 0.7]);
  });

  it('keeps everybody in their place although sizes change, largest first over the whole shot', () => {
    const samples = Array.from({ length: 10 }, (_, i) => [face(0.3, i === 4 ? 0.2 : 0.1), face(0.7, 0.14)]);
    expect(trackFaces(samples, []).map(([first]) => first!.x)).toEqual(Array(10).fill(0.7));
  });

  it('fills a gap, but never across a cut', () => {
    const samples = [[face(0.2, 0.1)], [face(0.22, 0.1)], [], [face(0.26, 0.1)], [face(0.28, 0.1)], [], [face(0.8, 0.1)], [face(0.8, 0.1)], [face(0.8, 0.1)]];
    const found = trackFaces(samples, [5]);
    expect(found[2]![0]!.x).toBeCloseTo(0.24, 2);
    expect(found[4]![0]!.x).toBeCloseTo(0.28, 2);
    expect(found[5]).toEqual([]);
    expect(found[6]![0]!.x).toBeCloseTo(0.8, 2);
  });

  it('hears the moving mouth, not the open one', () => {
    const samples = Array.from({ length: 12 }, (_, i) => [face(0.3, 0.12, i % 2 ? 0.25 : 0.05), face(0.7, 0.1, 0.4)]);
    const [talks, smiles] = trackFaces(samples, [])[6]!;
    expect(talks!.talk).toBeGreaterThan(0.5);
    expect(smiles!.talk).toBe(0);
  });

  it('drops what was seen only once', () => {
    const samples = Array.from({ length: 8 }, (_, i) => (i === 3 ? [face(0.5, 0.1), face(0.1, 0.05)] : [face(0.5, 0.1)]));
    expect(trackFaces(samples, []).every((s) => s.length === 1)).toBe(true);
  });
});
