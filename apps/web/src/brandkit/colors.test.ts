import { contrast, readableOn } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { brandPalette, mainColors } from './colors';

type Rgba = [number, number, number, number];

/** A picture painted by a function, for logos small enough to reason about. */
function paint(size: number, colour: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(colour(x, y), (y * size + x) * 4);
  return { data, width: size, height: size };
}

const RED: Rgba = [220, 38, 38, 255];
const NAVY: Rgba = [15, 23, 60, 255];
const WHITE: Rgba = [255, 255, 255, 255];
const NONE: Rgba = [0, 0, 0, 0];
const inside = (x: number, y: number, a: number, b: number) => x >= a && x < b && y >= a && y < b;

describe('mainColors', () => {
  it('reads the flat colours of a see-through logo, most used first', () => {
    expect(mainColors(paint(60, (x, y) => (inside(x, y, 20, 30) ? RED : inside(x, y, 10, 50) ? NAVY : NONE)))).toEqual(['#0f173c', '#dc2626']);
  });

  it('leaves out the paper a logo was scanned or saved on', () => {
    expect(mainColors(paint(60, (x, y) => (inside(x, y, 15, 45) ? RED : WHITE)))).toEqual(['#dc2626']);
  });

  it('keeps the paper colour when there is nothing else', () => {
    expect(mainColors(paint(20, () => WHITE))).toEqual(['#ffffff']);
  });

  it('ignores the blended colours of smoothed edges', () => {
    const edge: Rgba = [118, 31, 49, 255];
    const logo = paint(60, (x, y) => (inside(x, y, 20, 40) ? RED : inside(x, y, 19, 41) ? edge : inside(x, y, 5, 55) ? NAVY : NONE));
    expect(mainColors(logo)).toEqual(['#0f173c', '#dc2626']);
  });

  it('still finds a colour in a logo made of thin lines', () => {
    expect(mainColors(paint(60, (x, y) => (x === y ? RED : NONE)))).toEqual(['#dc2626']);
  });

  it('finds nothing in an empty picture', () => {
    expect(mainColors(paint(20, () => NONE))).toEqual([]);
  });
});

describe('brandPalette', () => {
  const current = ['#ffffff', '#111111', '#d7f64a'];

  it('makes the most colourful one the accent and the darkest one the background', () => {
    expect(brandPalette(['#0f173c', '#dc2626'], current)).toEqual(['#ffffff', '#0f173c', '#dc2626']);
  });

  it('puts a brand of one dark colour on light ground', () => {
    expect(brandPalette(['#173d2b'], current)).toEqual(['#173d2b', '#ffffff', '#173d2b']);
    expect(brandPalette(['#173d2b', '#f7f4ec'], current)).toEqual(['#173d2b', '#f7f4ec', '#173d2b']);
  });

  it('fills in readable text and background when the logo has one colour', () => {
    const [text, background, accent] = brandPalette(['#dc2626'], current);
    expect(accent).toBe('#dc2626');
    expect(contrast(text!, background!)).toBeGreaterThan(7);
  });

  it('keeps the accent there was when the logo is black and white', () => {
    expect(brandPalette(['#000000', '#fafafa'], current)).toEqual(['#fafafa', '#000000', '#d7f64a']);
  });

  it('keeps further colours after the three that matter', () => {
    expect(brandPalette(['#0f173c', '#dc2626', '#f2a900'], current)).toHaveLength(4);
  });

  it('changes nothing when no colour was found', () => {
    expect(brandPalette([], current)).toBe(current);
  });
});

it('puts dark type on light colours and light type on dark ones', () => {
  expect(readableOn('#d7f64a')).toBe('#101010');
  expect(readableOn('#0f173c')).toBe('#ffffff');
});
