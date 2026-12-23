import { expect, it } from 'vitest';
import { colorAt } from './pixels';

const picture = (width: number, height: number, at: (x: number, y: number) => [number, number, number]) =>
  ({ width, height, data: Uint8ClampedArray.from(Array.from({ length: width * height }, (_, i) => [...at(i % width, Math.floor(i / width)), 255]).flat()) });

it('averages the grain of footage', () => {
  const grainy = picture(20, 20, (x, y) => [200 + ((x + y) % 2 ? 6 : -6), 100, 50]);
  expect(colorAt(grainy, 0.5, 0.5, 0)).toBe('#c26432');
  expect(colorAt(grainy, 0.5, 0.5, 2)).toMatch(/^#c[78]6432$/);
});

it('never mixes both sides of an edge, and copes with the rim of the picture', () => {
  const edge = picture(20, 20, (x) => (x < 10 ? [250, 240, 0] : [0, 0, 250]));
  expect([colorAt(edge, 0.49, 0.5, 3), colorAt(edge, 0.51, 0.5, 3), colorAt(edge, 1, 1, 3), colorAt(edge, -0.1, 0, 3)]).toEqual(['#faf000', '#0000fa', '#0000fa', '#faf000']);
});
