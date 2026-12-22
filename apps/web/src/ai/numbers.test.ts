import { neutralGrade } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { changedWords, numbersOf } from './numbers';

/** 200 by 100 pixels. Null is see-through. */
const picture = (at: (x: number, y: number) => [number, number, number] | null) => {
  const data = new Uint8ClampedArray(200 * 100 * 4);
  for (let y = 0; y < 100; y++) for (let x = 0; x < 200; x++) data.set([...(at(x / 199, y / 99) ?? [0, 0, 0]), at(x / 199, y / 99) ? 255 : 0], (y * 200 + x) * 4);
  return { data };
};
const grey = (v: number): [number, number, number] => [v, v, v];

describe('what a frame measures, in words', () => {
  it('tells darkest, middle and brightest, and what is burnt out', () => {
    const words = numbersOf(picture((x) => grey(x < 0.1 ? 0 : x > 0.8 ? 255 : 128)));
    expect(words).toMatch(/^Brightness 0 \/ 50 \/ 100 of 100/);
    expect(words).toMatch(/10% pure black; 20% pure white/);
    expect(words).toMatch(/middle neutral/);
    expect(words).not.toMatch(/skin/);
  });

  it('names a cast', () => {
    expect(numbersOf(picture((x) => [60 + 120 * x, 70 + 120 * x, 100 + 120 * x]))).toMatch(/middle \d+ towards blue/);
    expect(numbersOf(picture((x) => [90 + 120 * x, 70 + 120 * x, 50 + 120 * x]))).toMatch(/middle \d+ towards yellow and \d+ towards red/);
  });

  it('leaves out bars, or a film in a tall frame would always be dark', () => {
    const words = numbersOf(picture((_, y) => (Math.abs(y - 0.5) < 0.16 ? grey(200) : null)));
    expect(words).toMatch(/^Brightness 78 \/ 78 \/ 78/);
    expect(words).toMatch(/pictures cover 32% of the frame/);
    expect(numbersOf(picture(() => null))).toBe('Nothing is on screen');
  });

  it('says which way skin is off', () => {
    const face = (skin: [number, number, number]) => numbersOf(picture((x) => (x < 0.4 ? skin : grey(90))));
    expect(face([205, 158, 132])).toMatch(/40% skin-like, on the skin line/);
    expect(face([205, 150, 145])).toMatch(/degrees from the skin line towards red/);
    expect(face([200, 165, 110])).toMatch(/degrees from the skin line towards yellow/);
  });
});

it('says what became different, and nothing when nothing did', () => {
  const was = neutralGrade();
  expect(changedWords(was, was)).toBe('');
  expect(changedWords(was, { ...was, exposure: 0.5, temperature: -0.1, saturation: 0.3 })).toBe('0.5 stops brighter, a little cooler, more colourful');
});
