import { expect, it } from 'vitest';
import { heardLines } from './paper';

it('knows which line is heard when, also where several run on without a cut', () => {
  const lines = ['a', 'b', 'c'].map((id, i) => ({ id, assetId: 'talk', start: i, end: i + 1 }));
  expect(heardLines([{ assetId: 'talk', start: 0.2, end: 1.9, lines: ['a', 'b'] }, { assetId: 'talk', start: 2.1, end: 3, lines: ['c'] }], lines)).toEqual([
    { id: 'a', assetId: 'talk', start: 0.2, end: 1 }, { id: 'b', assetId: 'talk', start: 1, end: 1.9 }, { id: 'c', assetId: 'talk', start: 2.1, end: 3 },
  ]);
});
