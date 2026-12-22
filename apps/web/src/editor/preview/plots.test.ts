import { describe, expect, it } from 'vitest';
import { SCOPES, VECTORS, vectorAt, type Plot } from './plots';

const frame = (width: number, height: number, at: (x: number, y: number) => readonly [number, number, number]) => {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...at(i % width, Math.floor(i / width)), 255], i * 4);
  return { width, height, data };
};
/** Where there is light in a column, as a level from 0 at the bottom to 1 at the top. */
const levels = ({ width, height, data }: Plot, x: number): number[] =>
  Array.from({ length: height }, (_, row) => row).filter((row) => data[(row * width + x) * 4 + 3]! > 100).map((row) => 1 - row / (height - 1));

describe('scopes', () => {
  // Dark orange on the left, white on the right.
  const halves = frame(64, 36, (x) => (x < 32 ? [128, 64, 0] : [255, 255, 255]));

  it('waveform: brightness stands above its place in the picture', () => {
    const plot = SCOPES.waveform.plot(halves);
    expect(levels(plot, 10)).toEqual([expect.closeTo((128 * 0.2126 + 64 * 0.7152) / 255, 1)]);
    expect(levels(plot, 50)).toEqual([1]);
    expect(plot.note).toBe('28% to 100%');
  });

  it('parade: red, green and blue beside each other', () => {
    const plot = SCOPES.parade.plot(halves);
    const third = plot.width / 3;
    expect([0, 1, 2].map((c) => levels(plot, Math.round(c * third) + 3)[0]!)).toEqual([expect.closeTo(0.5, 1), expect.closeTo(0.25, 1), 0]);
  });

  it('vectorscope: grey in the middle, red up, blue to the right, and skin of every tone along one line', () => {
    const lit = SCOPES.vectors.plot(frame(32, 18, () => [90, 90, 90]));
    const spots = Array.from({ length: VECTORS ** 2 }, (_, i) => i).filter((i) => lit.data[i * 4 + 3]!);
    expect(spots.map((i) => [i % VECTORS, Math.floor(i / VECTORS)])).toEqual([[VECTORS / 2, VECTORS / 2]]);
    expect(vectorAt(1, 0, 0)[1]).toBeLessThan(VECTORS * 0.05);
    expect(vectorAt(0, 0, 1)[0]).toBeGreaterThan(VECTORS * 0.95);
    for (const [r, g, b] of [[232, 190, 172], [198, 134, 99], [141, 85, 54], [82, 52, 38]] as const) {
      const [x, y] = vectorAt(r / 255, g / 255, b / 255);
      expect((Math.atan2(VECTORS / 2 - y, x - VECTORS / 2) * 180) / Math.PI).toBeGreaterThan(115);
      expect((Math.atan2(VECTORS / 2 - y, x - VECTORS / 2) * 180) / Math.PI).toBeLessThan(133);
    }
  });

  it('histogram: what is cut off at the ends is said and does not hide the rest', () => {
    const plot = SCOPES.histogram.plot(frame(100, 100, (x, y) => (y < 60 ? [0, 0, 0] : y < 62 ? [255, 255, 255] : [60 + x, 60 + x, 60 + x])));
    expect(plot.note).toBe('60% pure black, 2% pure white');
    expect(levels(plot, 50).length).toBeGreaterThan(plot.height * 0.8);
    expect(levels(plot, 100)).toEqual([]);
  });
});
