import { describe, expect, it } from 'vitest';
import { tonesIn, tonesOf } from './tones';

type Rgba = readonly [number, number, number, number];
const NONE: Rgba = [0, 0, 0, 0];
const CREAM: Rgba = [245, 238, 222, 255];
const BLACK: Rgba = [16, 16, 16, 255];

function paint(width: number, height: number, color: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(color(x, y), (y * width + x) * 4);
  return { data, width, height };
}
const bottle = (x: number, y: number) => x >= 48 && x < 112 && y >= 40 && y < 180;

describe('the look of a picture', () => {
  it('finds what stands on a plain ground, and the colour of that ground', () => {
    const tones = tonesOf(paint(160, 200, (x, y) => (bottle(x, y) ? BLACK : CREAM)));
    expect(tones.ground).toBe('#f5eede');
    expect(tones.subject).toEqual({ x: 0.3, y: 0.2, width: 0.4, height: 0.7 });
    expect(tones.rim).toBeUndefined();
  });

  it('is not led astray by noise and dust', () => {
    const noisy = tonesOf(paint(160, 200, (x, y) => (bottle(x, y) ? BLACK : (x === 3 && y === 90) || (x === 20 && y === 20) ? BLACK : (CREAM.map((v, i) => (i < 3 ? v - ((x * 7 + y * 13) % 5) : v)) as unknown as Rgba))));
    expect(noisy.ground).toBeTruthy();
    expect(noisy.subject).toEqual({ x: 0.3, y: 0.2, width: 0.4, height: 0.7 });
  });

  it('knows no ground where something reaches the edge, or where it is one tone here and another there', () => {
    expect(tonesOf(paint(160, 200, (x, y) => (x >= 48 && x < 112 && y >= 40 ? BLACK : CREAM))).ground).toBeUndefined();
    expect(tonesOf(paint(160, 200, (_, y) => [y, y, y, 255])).ground).toBeUndefined();
  });

  it('goes by what can be seen of a cut-out, and by its outline', () => {
    const tones = tonesOf(paint(160, 200, (x, y) => (bottle(x, y) ? (x < 80 ? BLACK : CREAM) : NONE)));
    expect(tones.subject).toEqual({ x: 0.3, y: 0.2, width: 0.4, height: 0.7 });
    expect(tones.ground).toBeUndefined();
    expect(tones.rim!.map((r) => r.color).sort()).toEqual(['#101010', '#f5eede']);
    expect(tones.rim!.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1, 1);
  });

  it('says what there is in a part of it', () => {
    const picture = tonesOf(paint(160, 160, (x, y) => (y < 80 ? CREAM : (x + y) % 2 ? BLACK : [250, 250, 250, 255])));
    expect(tonesIn(picture, { x: 0, y: 0, width: 1, height: 0.4 })).toEqual({ shares: { '#f5eede': 1 }, busy: 0, open: 0 });
    // Fine black and white averages to grey, and only the other number tells.
    expect(tonesIn(picture, { x: 0.1, y: 0.6, width: 0.5, height: 0.3 }).busy).toBeGreaterThan(7);
    const cut = tonesOf(paint(160, 200, (x, y) => (bottle(x, y) ? BLACK : NONE)));
    expect(tonesIn(cut, { x: 0, y: 0, width: 1, height: 0.1 })).toEqual({ shares: {}, busy: 0, open: 1 });
  });
});
