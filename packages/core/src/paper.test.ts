import { describe, expect, it } from 'vitest';
import { heardLines, onCuts } from './paper';
import type { Asset } from './types';

it('knows which line is heard when, also where several run on without a cut', () => {
  const lines = ['a', 'b', 'c'].map((id, i) => ({ id, assetId: 'talk', start: i, end: i + 1 }));
  expect(heardLines([{ assetId: 'talk', start: 0.2, end: 1.9, lines: ['a', 'b'] }, { assetId: 'talk', start: 2.1, end: 3, lines: ['c'] }], lines)).toEqual([
    { id: 'a', assetId: 'talk', start: 0.2, end: 1 }, { id: 'b', assetId: 'talk', start: 1, end: 1.9 }, { id: 'c', assetId: 'talk', start: 2.1, end: 3 },
  ]);
});

describe('what lies over the talk', () => {
  const media = [{ id: 'can', kind: 'video', duration: 6 }, { id: 'pour', kind: 'video', duration: 3 }, { id: 'pack', kind: 'image', duration: 0 }] as Asset[];
  const cuts = [0, 3, 7, 12];
  const laid = (...over: [string, number, number][]) => onCuts(over.map(([assetId, at, end]) => ({ assetId, at, seconds: end - at })), cuts, media).map((c) => [c.assetId, c.at, Math.round((c.at + c.seconds) * 100) / 100]);

  it('begins and ends on the cut, so that the speaker does not flash up beside it', () => {
    expect(laid(['can', 3.08, 7.08])).toEqual([['can', 3, 7]]);
    expect(laid(['can', 3.08, 6.7])).toEqual([['can', 3, 7]]);
  });

  it('stays where it is in the middle of a line', () => {
    expect(laid(['can', 4, 6])).toEqual([['can', 4, 6]]);
  });

  it('leaves no gap between two that follow each other, also when one is too short to reach the cut', () => {
    expect(laid(['can', 3.08, 7.08], ['pack', 7.08, 9])).toEqual([['can', 3, 7], ['pack', 7, 9]]);
    expect(laid(['pour', 4, 6.8], ['pack', 6.8, 9])).toEqual([['pour', 4, 6.9], ['pack', 6.9, 9]]);
  });
});
