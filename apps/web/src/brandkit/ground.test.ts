import { emptyBrand, makeProject } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { groundFor, lookOf } from './ground';

type Rgba = [number, number, number, number];

/** A picture painted by a function, for logos small enough to reason about. */
function paint(size: number, color: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(color(x, y), (y * size + x) * 4);
  return { data, width: size, height: size };
}
const NONE: Rgba = [0, 0, 0, 0];
const WHITE: Rgba = [255, 255, 255, 255];
const NAVY: Rgba = [20, 33, 61, 255];
const RED: Rgba = [217, 72, 15, 255];
const disc = (x: number, y: number, r: number) => Math.hypot(x - 29.5, y - 29.5) < r;

const project = { ...makeProject('x', 'edit'), brand: { ...emptyBrand(), colors: ['#ffffff', '#14213d', '#fca311'] } };
const ground = (picture: ReturnType<typeof paint>, wanted: string) => groundFor(lookOf(picture), wanted, project);

describe('the colour behind a logo', () => {
  it('is the wanted one when the logo shows on it', () => {
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? WHITE : NONE)), '#14213d')).toBe('#14213d');
  });

  it('is another one of the brand when it does not', () => {
    // White on orange, and navy on navy.
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? WHITE : NONE)), '#fca311')).toBe('#14213d');
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? NAVY : NONE)), '#14213d')).toBe('#ffffff');
  });

  it('goes by the outline: what is inside of a logo may have the colour of the ground', () => {
    expect(ground(paint(60, (x, y) => (disc(x, y, 14) ? WHITE : disc(x, y, 24) ? RED : NONE)), '#ffffff')).toBe('#ffffff');
  });

  it('is the paper a logo was saved on, or that would stand there as a box', () => {
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? RED : [250, 249, 246, 255])), '#14213d')).toBe('#faf9f6');
  });

  it('sees the outline of a logo that fills its file to the edge', () => {
    expect(lookOf(paint(40, (x, y) => (x + y < 40 ? NAVY : NONE))).rim.map((r) => r.color)).toEqual(['#14213d']);
  });

  it('is the best there is for a logo in many colours', () => {
    const many = paint(60, (x, y) => (!disc(x, y, 24) ? NONE : x < 30 ? WHITE : NAVY));
    expect(['#fca311', '#14213d', '#ffffff']).toContain(ground(many, '#14213d'));
  });
});
