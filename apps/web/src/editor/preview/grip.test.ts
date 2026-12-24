import { describe, expect, it } from 'vitest';
import { around, edgeOf, pulled, roomAround, showsAt } from './grip';

const box = (width: number, height: number, rotation = 0) => ({ cx: 100, cy: 200, width, height, rotation });
const upright = { flipX: false, flipY: false };

describe('handles', () => {
  it('stand outside of a small logo, so that its middle can be dragged', () => {
    expect(roomAround(box(30, 12))).toEqual(box(66, 46));
    expect(roomAround(box(70, 18))).toEqual(box(92, 46));
    expect(roomAround(box(240, 12))).toEqual(box(240, 46));
    expect(roomAround(box(240, 400))).toEqual(box(240, 400));
  });

  it('leave the first and last letters of a text free', () => {
    expect(roomAround(box(120, 60), true)).toEqual(box(142, 68));
  });

  it('know what several things take up together', () => {
    expect(around([box(40, 20)])).toEqual(box(40, 20));
    const { cx, cy, width, height } = around([{ ...box(40, 20), cx: 50 }, { ...box(60, 100, 90), cx: 200, cy: 260 }]);
    // The second one lies on its side.
    expect([cx, cy, width, height].map(Math.round)).toEqual([140, 240, 220, 100]);
  });

  it('are found on a turned box', () => {
    expect(edgeOf(box(40, 20), [1, -1])).toEqual({ x: 120, y: 190 });
    const right = edgeOf(box(40, 20, 90), [1, 0]);
    expect([right.x, right.y].map(Math.round)).toEqual([100, 220]);
  });
});

it('goes straight down when it is pulled straight down, though its letters are not quite even on both sides', () => {
  const middle = (shift: number) => ({ shift, line: 200 });
  expect([pulled(0, middle(-0.8)), pulled(3, middle(-2.4))]).toEqual([0, 0]);
  // From elsewhere it does stick to the line, and without one it follows the pointer.
  expect(pulled(40, middle(4))).toBe(44);
  expect(pulled(1, { shift: 0, line: null })).toBe(1);
});

describe('a cut-out with empty edges', () => {
  const bottle = { x: 0.4, y: 0.1, width: 0.2, height: 0.8 };

  it('can be taken hold of where something of it is seen, and a little beside it', () => {
    expect(showsAt(box(200, 200), bottle, upright, { x: 100, y: 200 })).toBe(true);
    expect(showsAt(box(200, 200), bottle, upright, { x: 124, y: 200 })).toBe(true);
    expect(showsAt(box(200, 200), bottle, upright, { x: 150, y: 200 })).toBe(false);
  });

  it('knows its sides when it is mirrored', () => {
    const left = { x: 0, y: 0, width: 0.3, height: 1 };
    expect(showsAt(box(200, 200), left, upright, { x: 20, y: 200 })).toBe(true);
    expect(showsAt(box(200, 200), left, { flipX: true, flipY: false }, { x: 20, y: 200 })).toBe(false);
    expect(showsAt(box(200, 200), left, { flipX: true, flipY: false }, { x: 180, y: 200 })).toBe(true);
  });
});
