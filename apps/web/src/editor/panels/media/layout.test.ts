import { describe, expect, it } from 'vitest';
import { boxOf, gridOf, inRect, inView, scrollFor, stepFrom } from './layout';

const grid = gridOf(320, 3, 200, 'grid', 100);

describe('library layout', () => {
  it('fills the width and never overlaps', () => {
    expect(grid.columns).toBe(3);
    expect(grid.columns * grid.tile + (grid.columns - 1) * grid.gap).toBeLessThanOrEqual(320);
    for (let i = 1; i < 60; i++) for (let j = 0; j < i; j++) {
      const [a, b] = [boxOf(grid, i), boxOf(grid, j)];
      expect(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height).toBe(true);
    }
    expect(boxOf(grid, 202).y + boxOf(grid, 202).height).toBe(grid.height);
  });

  it('keeps at least one column when there is almost no room', () => {
    for (const layout of ['grid', 'list'] as const) expect(gridOf(40, 2, 5, layout, 200).columns).toBe(1);
  });

  it('draws only what can be seen, and everything that can be seen', () => {
    const shown = inView(grid, 3000, 3400, 0);
    expect(shown.length).toBeLessThan(20);
    const all = Array.from({ length: 203 }, (_, i) => i).filter((i) => {
      const box = boxOf(grid, i);
      return box.y < 3400 && box.y + box.height > 3000;
    });
    expect(shown).toEqual(expect.arrayContaining(all));
    expect(inView(gridOf(320, 0, 0, 'grid', 100), 0, 500)).toEqual([]);
  });

  it('selects what a rectangle touches', () => {
    const [a, b] = [boxOf(grid, 4), boxOf(grid, 7)];
    expect(inRect(grid, { x: a.x + 5, y: a.y + 5, width: 4, height: b.y - a.y })).toEqual([4, 7]);
    expect(inRect(grid, { x: 0, y: grid.height + 50, width: 100, height: 100 })).toEqual([]);
  });

  it('moves with the arrow keys, also from folders to files and back', () => {
    expect(stepFrom(grid, 4, 'down', 400)).toBe(7);
    expect(stepFrom(grid, 7, 'up', 400)).toBe(4);
    expect(stepFrom(grid, 0, 'left', 400)).toBe(0);
    expect(stepFrom(grid, 202, 'right', 400)).toBe(202);
    expect(stepFrom(grid, 202, 'down', 400)).toBe(202);
    // Two folders a row: the third stands alone in the second row.
    expect(stepFrom(grid, 0, 'down', 400)).toBe(2);
    expect(stepFrom(grid, 2, 'down', 400)).toBe(3);
    expect(stepFrom(grid, 3, 'up', 400)).toBe(2);
    expect(stepFrom(grid, -1, 'down', 400)).toBe(0);
    expect(stepFrom(gridOf(320, 0, 0, 'list', 100), -1, 'down', 400)).toBe(-1);
  });

  it('jumps about a page at a time', () => {
    const next = stepFrom(grid, 4, 'pagedown', 400);
    expect(boxOf(grid, next).y - boxOf(grid, 4).y).toBeGreaterThan(250);
    expect(stepFrom(grid, next, 'pageup', 400)).toBeLessThan(next);
  });

  it('scrolls only when something is out of sight', () => {
    const box = { x: 0, y: 500, width: 10, height: 50 };
    expect(scrollFor(box, 400, 300)).toBe(400);
    expect(scrollFor(box, 520, 300)).toBe(492);
    expect(scrollFor(box, 0, 300)).toBe(258);
  });
});
