import { describe, expect, it } from 'vitest';
import { bezierOf, hzToX, placeOffset, pushOf, rampAt, speedToY, toneResponse, viewRange, withPush, xToHz, yToSpeed } from './maths';

const flat = { eqLow: 0, eqMid: 0, eqHigh: 0, highpass: 0 };

describe('colour wheels', () => {
  it('reads back the push it wrote and keeps what the channels have in common', () => {
    const wheel = { ...withPush({ r: 0.1, g: 0.1, b: 0.1, y: 0 }, 0.2, -0.05), y: 0 };
    expect(pushOf(wheel).x).toBeCloseTo(0.2, 9);
    expect(pushOf(wheel).y).toBeCloseTo(-0.05, 9);
    expect((wheel.r + wheel.g + wheel.b) / 3).toBeCloseTo(0.1, 9);
  });

  it('pushes to red at the top and to its opposite at the bottom', () => {
    const up = withPush({ r: 0, g: 0, b: 0, y: 0 }, 0, 0.3);
    expect(up.r).toBeCloseTo(0.3);
    expect(up.g).toBeCloseTo(-0.15);
    expect(up.b).toBeCloseTo(-0.15);
  });
});

describe('equaliser curve', () => {
  it('is flat when nothing is set and reaches each gain where its band sits', () => {
    expect(toneResponse(flat)(1000)).toBe(0);
    expect(toneResponse({ ...flat, eqMid: 6 })(1800)).toBeCloseTo(6, 3);
    expect(toneResponse({ ...flat, eqLow: -9 })(20)).toBeCloseTo(-9, 0);
    expect(toneResponse({ ...flat, eqHigh: 5 })(20000)).toBeCloseTo(5, 0);
    expect(toneResponse({ ...flat, eqLow: 6 })(120)).toBeCloseTo(3, 1);
  });

  it('cuts 3 dB at the corner of the high-pass and much more below it', () => {
    const cut = toneResponse({ ...flat, highpass: 100 });
    expect(cut(100)).toBeCloseTo(-3, 1);
    expect(cut(25)).toBeLessThan(-22);
    expect(cut(2000)).toBeCloseTo(0, 1);
  });
});

describe('scales', () => {
  it('goes there and back', () => {
    expect(xToHz(hzToX(440))).toBeCloseTo(440, 6);
    expect(speedToY(1)).toBeCloseTo(0.5);
    expect(yToSpeed(speedToY(2.5))).toBeCloseTo(2.5, 2);
  });

  it('reads a ramp between and beyond its points', () => {
    const ramp = [{ t: 0.2, speed: 1 }, { t: 0.6, speed: 3 }];
    expect([0, 0.2, 0.4, 0.6, 1].map((t) => rampAt(ramp, t))).toEqual([1, 1, expect.closeTo(2), 3, 3]);
  });

  it('shows a value that never changes in the middle of some room', () => {
    const [low, high] = viewRange([1, 1], { min: 0, max: 20, step: 0.01 });
    expect(low).toBeLessThan(1);
    expect(high).toBeGreaterThan(1);
    expect(viewRange([0, 1], { min: 0, max: 1, step: 0.01 })).toEqual([0, 1]);
  });

  it('starts a hand-made curve from the easing that was there', () => {
    expect(bezierOf('out')[1]).toBe(1);
    expect(bezierOf([0.1, 0.2, 0.3, 0.4])).toEqual([0.1, 0.2, 0.3, 0.4]);
  });
});

describe('quick places', () => {
  const canvas = { width: 1000, height: 2000 };
  const area = { top: 0.1, bottom: 0.2, left: 0.05, right: 0.12, placements: [] };
  const box = { cx: 500, cy: 1000, width: 200, height: 200, rotation: 0 };

  it('keeps small things clear of the buttons an app draws', () => {
    expect(placeOffset(box, canvas, area, 1, 1)).toEqual({ x: expect.closeTo(0.88 - 0.1 - 0.5), y: expect.closeTo(0.8 - 0.05 - 0.5) });
    expect(placeOffset(box, canvas, area, 0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('takes things that span the frame right to its edge', () => {
    const band = { cx: 500, cy: 1000, width: 1000, height: 1000, rotation: 0 };
    expect(placeOffset(band, canvas, area, 0, -1)).toEqual({ x: 0, y: -0.25 });
  });

  it('measures turned boxes by the room they take', () => {
    const turned = { ...box, height: 400, rotation: 90 };
    expect(placeOffset(turned, canvas, area, -1, 0).x).toBeCloseTo(0.05 + 0.2 - 0.5);
  });
});
