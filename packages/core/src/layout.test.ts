import { describe, expect, it } from 'vitest';
import { makeClip } from './defaults';
import { boxContains, clipSize, croppedBox, fitSize, layerBox } from './layout';
import { motionState, STILL } from './motion';
import { DEFAULT_TEXT_STYLE } from './textStyles';
import type { Clip } from './types';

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
  describe('a pan', () => {
    const [LONG, WIDE, UPRIGHT] = [30 * 20, { width: 1920, height: 1080 }, { width: 1080, height: 1920 }];
    /** Edges of a picture in lengths of the frame, at the first and the last frame of a clip. 0 is the frame's own edge. */
    const ends = (id: string, natural: { width: number; height: number }, frame: { width: number; height: number }, fields: Partial<Clip> = {}, duration = LONG) => {
      const moved = clip({ duration, motionLoop: { id, duration, strength: 1 }, ...fields });
      return [0, duration - 1].map((at) => {
        const { cx, cy, width, height } = layerBox({ clip: moved, motion: motionState(moved, at) }, clipSize(moved, natural, frame), frame);
        return id.startsWith('pan') ? [(cx - width / 2) / frame.width, (cx + width / 2) / frame.width - 1] : [(cy - height / 2) / frame.height, (cy + height / 2) / frame.height - 1];
      });
    };
    it('crosses a wide shot in an upright frame from one edge to the other, the way it is called', () => {
      const [first, last] = ends('pan-right', WIDE, UPRIGHT);
      expect([first![0], last![1]]).toEqual([expect.closeTo(0), expect.closeTo(0)]);
      expect(ends('pan-left', WIDE, UPRIGHT).map(([left, right]) => [left, right])).toEqual([last, first]);
      const [bottom, top] = ends('tilt-up', UPRIGHT, WIDE);
      expect([bottom![1], top![0]]).toEqual([expect.closeTo(0), expect.closeTo(0)]);
      expect(ends('tilt-down', UPRIGHT, WIDE)).toEqual([top, bottom]);
    });
    it('goes no faster than one can follow, around the place that was chosen', () => {
      const [first, last] = ends('pan-right', WIDE, UPRIGHT, { transform: { ...clip().transform, x: 0.4 } }, 60);
      expect(first![0]! - last![0]!).toBeCloseTo(0.6);
      // Half a frame further to the left than the middle of the picture, and half of the way on either side.
      expect((first![0]! + last![0]!) / 2).toBeCloseTo((1 - (1.09 * 1920 * 1920) / 1080 / 1080) / 2 + 0.4);
      // Close to the edge there is less room on one side, so the whole way moves.
      const [, right] = ends('pan-right', WIDE, UPRIGHT, { transform: { ...clip().transform, x: -1 } }, 60);
      expect(right![1]).toBeCloseTo(0);
    });
    it('drifts by a few percent over a picture that is nearly all in sight', () => {
      for (const natural of [UPRIGHT, { width: 3000, height: 4000 }]) {
        const [first, last] = ends('pan-right', natural, UPRIGHT);
        expect(first![0]! - last![0]!).toBeCloseTo(0.08);
      }
    });
    it('never shows what is behind a picture that was levelled or cropped', () => {
      const { transform } = clip();
      for (const fields of [{ transform: { ...transform, rotation: 3, scale: 1.12 } }, { transform: { ...transform, rotation: 90, scale: 3.2 } }, { crop: { left: 0.3, right: 0, top: 0, bottom: 0 } }]) {
        const moved = clip({ duration: LONG, motionLoop: { id: 'pan-right', duration: LONG, strength: 1 }, ...fields });
        for (const at of [0, 100, LONG - 1]) {
          const box = croppedBox(layerBox({ clip: moved, motion: motionState(moved, at) }, clipSize(moved, WIDE, UPRIGHT), UPRIGHT), moved.crop);
          for (const [x, y] of [[1, 1], [1079, 1], [1, 1919], [1079, 1919]] as const) expect(boxContains(box, x, y), `${JSON.stringify(fields)} ${at} ${x} ${y}`).toBe(true);
        }
      }
    });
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
