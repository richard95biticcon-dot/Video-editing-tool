import { describe, expect, it } from 'vitest';
import { cutFlat, decide, problemWith, study } from './flat';
import type { Picture } from './pixels';

type Color = [number, number, number];
const SIZE = 240;

/** Draws with 4 × 4 samples per pixel, so edges are as soft as in a photo. A little fixed grain on top. */
function draw(color: (x: number, y: number) => Color, grain = 1): Picture {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  let seed = 7;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const sum = [0, 0, 0];
    for (let s = 0; s < 16; s++) color((i % SIZE) + (s % 4) / 4 + 0.125, Math.floor(i / SIZE) + Math.floor(s / 4) / 4 + 0.125).forEach((v, c) => (sum[c]! += v / 16));
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const noise = (seed / 2147483648 - 0.5) * 2 * grain;
    data.set([...sum.map((v) => v + noise), 255], i * 4);
  }
  return { width: SIZE, height: SIZE, data };
}

const alphaAt = (cut: Picture, x: number, y: number) => cut.data[(y * SIZE + x) * 4 + 3]!;
const away = (x: number, y: number, cx: number, cy: number) => Math.hypot(x - cx, y - cy);
/** Studio light: brighter in the middle, darker towards the top. */
const wall = (x: number, y: number): Color => {
  const light = 250 - 0.0006 * (x - 120) ** 2 - 0.08 * Math.max(0, 120 - y);
  return [light, light, light - 3];
};

describe('cutting off a plain backdrop', () => {
  const mug = (x: number, y: number): Color => {
    if (Math.abs(x - 100) < 40 && Math.abs(y - 130) < 50) return away(x, y, 100, 130) < 15 ? [250, 250, 248] : [40, 90, 170];
    if (Math.abs(away(x, y, 145, 130) - 24) < 6 && x > 135) return [40, 90, 170];
    const shadow = Math.max(0, 1 - away(x, (y - 180) * 3, 100, 0) / 70) * 90;
    return wall(x, y).map((v) => v - shadow) as Color;
  };
  const picture = draw(mug);
  const found = study(picture);
  const cut = cutFlat(picture, found);

  it('removes uneven light and a soft shadow, and keeps white parts inside the product', () => {
    expect(problemWith(found, decide(found))).toBeNull();
    for (const [x, y] of [[5, 5], [120, 20], [230, 235], [100, 200], [160, 190]] as const) expect(alphaAt(cut, x, y)).toBe(0);
    for (const [x, y] of [[70, 100], [100, 130], [105, 125], [130, 170]] as const) expect(alphaAt(cut, x, y)).toBe(255);
  });

  it('opens the handle by itself, but only when allowed to', () => {
    expect(alphaAt(cut, 150, 130)).toBe(0);
    expect(alphaAt(cutFlat(picture, found, { openings: false }), 150, 130)).toBe(255);
  });

  it('takes the backdrop out of the colour of edge pixels', () => {
    const mixed = Array.from({ length: SIZE * SIZE }, (_, i) => i * 4).filter((i) => cut.data[i + 3]! > 60 && cut.data[i + 3]! < 200);
    const red = mixed.reduce((sum, i) => sum + cut.data[i]!, 0) / mixed.length;
    expect(mixed.length).toBeGreaterThan(50);
    expect(red).toBeLessThan(60);
  });

  it('lets a click take out the white spot and another one bring it back', () => {
    const spot = { x: 100 / SIZE, y: 130 / SIZE };
    expect(alphaAt(cutFlat(picture, found, { points: [{ ...spot, keep: false }] }), 100, 130)).toBe(0);
    expect(alphaAt(cutFlat(picture, found, { points: [{ ...spot, keep: false }, { ...spot, keep: true }] }), 100, 130)).toBe(255);
  });

  it('can keep the shadow as see-through black', () => {
    const kept = cutFlat(picture, found, { shadow: true });
    expect(alphaAt(kept, 100, 184)).toBeGreaterThan(50);
    expect(kept.data[(184 * SIZE + 100) * 4]).toBe(0);
    expect(alphaAt(kept, 10, 10)).toBe(0);
  });

  it('gives half a pixel half the cover', () => {
    const half = draw((x, y) => (x > 60.5 && x < 180 && y > 60 && y < 180 ? [30, 30, 30] : [240, 240, 240]), 0);
    const result = cutFlat(half, study(half));
    expect(alphaAt(result, 60, 120)).toBeGreaterThan(100);
    expect(alphaAt(result, 60, 120)).toBeLessThan(155);
    expect(result.data[(120 * SIZE + 60) * 4]!).toBeLessThan(45);
  });
});

describe('refusing', () => {
  const problem = (color: (x: number, y: number) => Color, grain?: number) => {
    const found = study(draw(color, grain));
    return problemWith(found, decide(found))?.message ?? '';
  };

  it('names the floor when a wall and a floor meet', () => {
    expect(problem((x, y) => (away(x, y, 120, 130) < 40 ? [200, 30, 30] : y > 190 ? [90, 70, 50] : wall(x, y)))).toContain('along the bottom');
  });

  it('accepts shoulders that fill the lower side', () => {
    expect(problem((x, y) => (away(x, y, 120, 90) < 40 || y > 150 + Math.abs(x - 120) * 0.5 ? [60, 40, 40] : wall(x, y)))).toBe('');
  });

  it('refuses a busy backdrop and an empty picture', () => {
    expect(problem((x, y) => ((Math.floor(x / 16) + Math.floor(y / 16)) % 2 ? [240, 240, 240] : [90, 120, 60]))).not.toBe('');
    expect(problem(wall)).toContain('all of it would disappear');
  });
});
