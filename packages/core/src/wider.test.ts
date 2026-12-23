import { describe, expect, it } from 'vitest';
import { makeClip } from './defaults';
import { beyond, hasPlaces, lieFull, shapeAround } from './wider';
import type { Clip } from './types';

const UPRIGHT = { width: 1080, height: 1920 };
const FEED = { width: 1080, height: 1350 };
const WIDE = { width: 1920, height: 1080 };
/** What the two services offer. */
const SIX = ['3:4', '4:3', '1:1', '9:16', '16:9', '21:9'];
const FIVE = ['1:1', '4:5', '5:4', '9:16', '16:9'];

describe('what is missing around a picture', () => {
  it('is above and below a wide one, and beside an upright one', () => {
    expect(beyond(WIDE, UPRIGHT)).toEqual({ sides: 'above and below', share: expect.closeTo(1 - (9 / 16) ** 2, 6) });
    expect(beyond(UPRIGHT, WIDE)).toEqual({ sides: 'left and right', share: expect.closeTo(1 - (9 / 16) ** 2, 6) });
  });

  it('is nothing where the shapes are the same, but for a hair', () => {
    expect(beyond({ width: 720, height: 1280 }, UPRIGHT)).toBeNull();
    expect(beyond({ width: 718, height: 1280 }, UPRIGHT)).toBeNull();
    expect(beyond({ width: 0, height: 0 }, UPRIGHT)).toBeNull();
  });
});

describe('the shape to ask for', () => {
  it('is the one of the frame where that is on offer', () => {
    expect(shapeAround(SIX, WIDE, UPRIGHT)).toBe('9:16');
    expect(shapeAround(FIVE, WIDE, FEED)).toBe('4:5');
    expect(shapeAround(SIX, UPRIGHT, WIDE)).toBe('16:9');
  });

  it('is otherwise one from which only painted parts are cut off', () => {
    // A square lies as near to 4:5 as 3:4 does, but a wide film would lose its sides in it.
    expect(shapeAround(['1:1', '3:4', '9:16'], WIDE, FEED)).toBe('3:4');
    expect(shapeAround(SIX, UPRIGHT, FEED)).toBe('1:1');
  });

  it('is the nearest one where none is far enough, and none where nothing is on offer', () => {
    expect(shapeAround(SIX, WIDE, { width: 1000, height: 2200 })).toBe('9:16');
    expect(shapeAround(['auto'], WIDE, UPRIGHT)).toBeNull();
  });
});

describe('a painted picture in its frame', () => {
  const clip = (more: Partial<Clip>): Clip => makeClip('video', { id: 'c', start: 0, duration: 90, ...more });

  it('lies in the middle, neither enlarged nor cut', () => {
    expect(lieFull(clip({}), UPRIGHT, UPRIGHT)).toMatchObject({ x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, crop: { left: 0, top: 0, right: 0, bottom: 0 } });
  });

  it('keeps the way it fits when it has the shape of the frame, and fills the frame when it has not', () => {
    expect(lieFull(clip({ fit: 'contain' }), { width: 720, height: 1280 }, UPRIGHT).fit).toBe('contain');
    expect(lieFull(clip({ fit: 'none' }), { width: 720, height: 1280 }, UPRIGHT).fit).toBe('contain');
    expect(lieFull(clip({ fit: 'contain' }), { width: 960, height: 1280 }, FEED).fit).toBe('cover');
  });

  it('cannot keep what belongs to one place of the picture', () => {
    expect(hasPlaces(clip({}))).toBe(false);
    expect(hasPlaces(clip({ mask: { ...clip({}).mask, shape: 'ellipse' } }))).toBe(true);
    expect(hasPlaces(clip({ effects: [{ id: 'e', type: 'spot', enabled: true, params: {} }] }))).toBe(true);
    expect(hasPlaces(clip({ effects: [{ id: 'e', type: 'grain', enabled: true, params: {} }] }))).toBe(false);
  });
});
