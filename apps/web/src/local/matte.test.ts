import { describe, expect, it } from 'vitest';
import { applyLines, linesOf, settle, windowAround } from './matte';

const W = 64;
const H = 36;
const box = (left: number, top: number, right: number, bottom: number) => Float32Array.from({ length: W * H }, (_, i) => (i % W >= left && i % W < right && i / W >= top && i / W < bottom ? 1 : 0));

describe('people mattes', () => {
  it('holds small changes back and lets large ones through', () => {
    const [still, moved] = settle(Float32Array.from([0.5, 0]), Float32Array.from([0.55, 1]));
    expect(still).toBeCloseTo(0.52, 2);
    expect(moved).toBe(1);
  });

  it('looks around the person down to the lower edge, and at everything when nobody is there or somebody leaves the view', () => {
    const window = windowAround(box(28, 12, 36, 30), W, H, null)!;
    expect(window.x).toBeGreaterThan(0.3);
    expect(window.y + window.h).toBe(1);
    expect(windowAround(new Float32Array(W * H), W, H, window)).toBeNull();
    expect(windowAround(box(Math.floor(window.x * W), 12, 36, 30), W, H, window)).toBeNull();
  });

  it('moves the edge of a rough mask to the edge of the picture and writes video levels', () => {
    const light = box(20, 0, 64, 36).map((v) => 0.2 + v * 0.6);
    const lines = linesOf(box(23, 0, 64, 36), light, W, H, 4, 0.05);
    const out = new Uint8Array(W * H);
    applyLines(lines, Uint8Array.from(light, (v) => v * 255), W, W, H, out);
    const row = out.subarray(18 * W, 19 * W);
    expect(row[5]).toBe(16);
    expect(row[60]).toBe(235);
    expect(row[21]! - row[18]!).toBeGreaterThan(100);
  });
});
