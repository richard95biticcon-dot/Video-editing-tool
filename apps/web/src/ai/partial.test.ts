import { describe, expect, it } from 'vitest';
import { finishedItems } from './partial';

describe('finishedItems', () => {
  const full = JSON.stringify({ note: 'a [list] in "quotes"', hooks: [{ text: 'One, {two}', tags: ['a', 'b'] }, { text: 'Say "hi"]' }, 'plain', 12, { deep: { x: [1, 2] } }], after: [9] });

  it('finds every entry of the first list', () => {
    expect(finishedItems(full)).toEqual([{ text: 'One, {two}', tags: ['a', 'b'] }, { text: 'Say "hi"]' }, 'plain', 12, { deep: { x: [1, 2] } }]);
  });

  it('never shows an unfinished entry, and only ever grows', () => {
    const all = finishedItems(full);
    let before = 0;
    for (let i = 0; i <= full.length; i++) {
      const items = finishedItems(full.slice(0, i));
      expect(items).toEqual(all.slice(0, items.length));
      expect(items.length).toBeGreaterThanOrEqual(before);
      before = items.length;
    }
    expect(before).toBe(all.length);
  });

  it('copes with nothing yet', () => {
    expect(finishedItems('')).toEqual([]);
    expect(finishedItems('{"hooks":')).toEqual([]);
    expect(finishedItems('{"hooks":[]}')).toEqual([]);
  });
});
