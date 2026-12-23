import { describe, expect, it } from 'vitest';
import { makeClip } from './defaults';
import { boxContains, clipSize, croppedBox, fitSize, layerBox } from './layout';
import { STILL } from './motion';
import { DEFAULT_TEXT_STYLE } from './textStyles';

const canvas = { width: 1080, height: 1920 };
const clip = (fields = {}) => makeClip('video', { id: 'c', start: 0, duration: 30, ...fields });

describe('layout', () => {
  it('covers, contains and centres', () => {
    expect(fitSize('cover', { width: 1920, height: 1080 }, canvas)).toEqual({ width: 1920 * (1920 / 1080), height: 1920 });
    expect(fitSize('contain', { width: 1920, height: 1080 }, canvas).width).toBe(1080);
    const box = layerBox({ clip: clip(), motion: STILL }, { width: 1080, height: 1920 }, canvas);
    expect(box).toEqual({ cx: 540, cy: 960, width: 1080, height: 1920, rotation: 0 });
  });
  it('pivots on the anchor', () => {
    const c = clip();
    c.transform = { ...c.transform, anchorX: 0, anchorY: 0, scale: 0.5 };
    const box = layerBox({ clip: c, motion: STILL }, { width: 200, height: 100 }, canvas);
    // The top-left corner stays where it was.
    expect([box.cx - box.width / 2, box.cy - box.height / 2]).toEqual([440, 910]);
    c.transform = { ...c.transform, scale: 1, rotation: 90 };
    const turned = layerBox({ clip: c, motion: STILL }, { width: 200, height: 100 }, canvas);
    expect(turned.cx).toBeCloseTo(440 - 50);
    expect(turned.cy).toBeCloseTo(910 + 100);
    expect(boxContains(turned, 440 - 50, 910 + 199)).toBe(true);
    expect(boxContains(turned, 440 + 10, 910 + 10)).toBe(false);
  });
  it('hangs a text on its pin, however long it gets', () => {
    const c = makeClip('text', { id: 't', start: 0, duration: 30, text: { text: 'Words', width: 0.8, pin: [0, 1], style: DEFAULT_TEXT_STYLE } });
    c.transform = { ...c.transform, x: -0.4, y: 0.2 };
    for (const size of [{ width: 200, height: 100 }, { width: 700, height: 300 }]) {
      const box = layerBox({ clip: c, motion: STILL }, size, canvas);
      expect([box.cx - box.width / 2, box.cy + box.height / 2]).toEqual([expect.closeTo(108), expect.closeTo(1344)]);
    }
  });
  it('sizes shapes from the canvas and crops without refitting', () => {
    const shape = makeClip('shape', { id: 's', start: 0, duration: 1, shape: { shape: 'rect', width: 0.5, height: 0.1, fill: '#fff', stroke: { color: '#000', width: 0 }, radius: 0 } });
    expect(clipSize(shape, null, canvas)).toEqual({ width: 540, height: 192 });
    expect(croppedBox({ cx: 100, cy: 100, width: 100, height: 100, rotation: 0 }, { left: 0.5, right: 0, top: 0, bottom: 0 })).toMatchObject({ cx: 125, width: 50 });
  });
});
