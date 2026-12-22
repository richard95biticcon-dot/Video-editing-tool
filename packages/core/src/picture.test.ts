import { describe, expect, it } from 'vitest';
import { makeAsset, makeClip, makeTrack } from './defaults';
import { makeLayer } from './evaluate';
import { chainMaps, invertMap, pictureInBox, pictureOnCanvas, spotFromCanvas, spotOnCanvas, applyMap, type Spot } from './picture';
import { packShake } from './steady';
import type { Clip } from './types';

const canvas = { width: 1080, height: 1920 };
const asset = makeAsset({ id: 'a', kind: 'video', name: 'a', width: 1920, height: 1080, duration: 10, fps: 30 });
const track = makeTrack('video');
const spot: Spot = { x: 0.6, y: 0.3, width: 0.1, height: 0.2, turn: 12 };

const clip = (fields: Partial<Clip> = {}, transform: Partial<Clip['transform']> = {}): Clip => {
  const made = makeClip('video', { id: 'c', assetId: 'a', start: 0, duration: 60, ...fields });
  return { ...made, transform: { ...made.transform, ...transform } };
};
const mapOf = (c: Clip, frame = 0) => pictureOnCanvas(makeLayer(c, track, frame, 30), asset, canvas);

describe('where a place in the picture is shown', () => {
  it('knows the middle and the corners of a clip that fills the frame', () => {
    const map = mapOf(clip());
    expect(applyMap(map, 0.5, 0.5)).toEqual([540, 960]);
    const [x, y] = applyMap(map, 0, 0);
    // 1920x1080 made tall enough for 1920 is 3413 wide.
    expect(x).toBeCloseTo(540 - 3413.33 / 2, 1);
    expect(y).toBeCloseTo(0, 6);
  });

  it('mirrors, turns and moves with the clip', () => {
    const [x] = applyMap(mapOf(clip({}, { flipX: true })), 0.6, 0.5);
    expect(x).toBeCloseTo(540 - 341.33, 1);
    const [tx, ty] = applyMap(mapOf(clip({ fit: 'contain' }, { rotation: 90, x: 0.25 })), 1, 0.5);
    expect(tx).toBeCloseTo(540 + 270, 6);
    expect(ty).toBeCloseTo(960 + 540, 6);
  });

  it('finds the way back from the canvas, however the clip lies', () => {
    for (const transform of [{}, { flipX: true }, { flipY: true }, { flipX: true, flipY: true, rotation: 30 }, { rotation: -70, scale: 1.4, x: 0.1, y: -0.2 }, { flipX: true, rotation: 200 }]) {
      const map = mapOf(clip({}, transform));
      const box = spotOnCanvas(map, spot);
      const back = spotFromCanvas(map, box);
      for (const key of ['x', 'y', 'width', 'height', 'turn'] as const) expect(back[key], `${key} of ${JSON.stringify(transform)}`).toBeCloseTo(spot[key], 6);
    }
  });

  it('turns the other way in a mirrored picture', () => {
    expect(spotOnCanvas(mapOf(clip({}, { flipX: true })), spot).rotation).toBeCloseTo(-12, 6);
    expect(spotOnCanvas(mapOf(clip({}, { flipY: true })), spot).rotation).toBeCloseTo(-12, 6);
    expect(spotOnCanvas(mapOf(clip({}, { rotation: 20 })), spot).rotation).toBeCloseTo(32, 6);
  });
});

describe('a steadied picture', () => {
  // One jolt to the right by a tenth of the width, back in the next frame.
  const shake = packShake(16 / 9, Array.from({ length: 60 }, (_, i) => ({ t: i / 30, x: i === 30 ? 0.1 : i === 31 ? -0.1 : 0, y: 0, turn: 0 })));
  const steady = { enabled: true, strength: 1, zoom: 1.25, assetId: 'a', shake };

  it('is moved back by what it jumped, and enlarged around the middle', () => {
    const [x, y] = applyMap(pictureInBox(clip({ steady }), 30.5 / 30), 0.5, 0.5);
    expect(y).toBeCloseTo(0.5, 6);
    // The jolted frame goes back almost all the way.
    expect(x).toBeLessThan(0.5 - 1.25 * 0.095);
    const [left] = applyMap(pictureInBox(clip({ steady }), 0), 0, 0);
    expect(left).toBeCloseTo(0.5 - 0.5 * 1.25, 2);
  });

  it('is left alone when it is off, or when the clip shows another file', () => {
    const plain = pictureInBox(clip(), 1);
    expect(pictureInBox(clip({ steady: { ...steady, enabled: false } }), 1)).toEqual(plain);
    expect(pictureInBox(clip({ steady, assetId: 'b' }), 1)).toEqual(plain);
  });

  it('mirrors after steadying, so a place stays on the same thing', () => {
    const [x] = applyMap(pictureInBox(clip({ steady }), 1), 0.6, 0.5);
    const [mirrored] = applyMap(pictureInBox(clip({ steady }, { flipX: true }), 1), 0.6, 0.5);
    expect(mirrored).toBeCloseTo(1 - x, 9);
  });
});

it('undoes a map with its inverse', () => {
  const map = { x: [1.2, 0.3, 5] as [number, number, number], y: [-0.4, 0.9, -2] as [number, number, number] };
  const same = chainMaps(map, invertMap(map));
  [...same.x, ...same.y].forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0, 0, 1, 0][i]!, 9));
});
