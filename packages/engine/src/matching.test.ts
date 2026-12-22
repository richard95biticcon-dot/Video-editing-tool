import { neutralGrade, resolveGrade, type ColorGrade } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { balanced, gradeColors, matched, measureColors, type Colors } from './matching';

/** Greyish things, skin, sky and a few colours. A share of it can be one red wall. */
function scene({ wall = 0, light = 1 } = {}): Colors {
  let seed = 1;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Float32Array.from(Array.from({ length: 2000 }, () => {
    const y = Math.min(0.97, Math.max(0.02, 0.45 + 0.38 * (random() + random() + random() - 1.5))) * light;
    const [kind, by] = [random(), 0.7 + 0.6 * random()];
    if (random() < wall) return [1.3 * y, 0.4 * y, 0.35 * y];
    if (kind < 0.5) return [y * (1.03 - 0.03 * by), y, y * (0.97 + 0.03 * by)];
    if (kind < 0.65) return [y * (1 + 0.2 * by), y * (1 - 0.05 * by), y * (1 - 0.28 * by)];
    if (kind < 0.8) return [y * 0.7, y * 0.95, y * 1.35];
    return [0, 2.1, 4.2].map((p) => y * (1 + 0.4 * by * Math.cos(kind * 60 + p)));
  }).flat());
}
/** What another camera makes of it. */
const cold = (colors: Colors): Colors => colors.map((v, i) => Math.min(1, (0.08 + 0.8 * v ** 1.2) * [0.82, 0.95, 1.1][i % 3]!));
const apart = (a: Colors, b: Colors): number => (a.reduce((sum, v, i) => sum + Math.abs(v - b[i]!), 0) / a.length) * 255;

describe('matched', () => {
  const picture = scene();

  it('gives a shot from another camera the colours of this one', () => {
    const other = cold(picture);
    const grade = matched(other, measureColors(picture), neutralGrade(), resolveGrade);
    expect(apart(other, picture)).toBeGreaterThan(15);
    expect(apart(gradeColors(grade, other), picture)).toBeLessThan(2.5);
  });

  it('leaves alone what is alike already, and counts the look that is on it', () => {
    const look = { ...neutralGrade(), lut: 'golden', lutMix: 1 };
    const grade = matched(picture, measureColors(gradeColors(resolveGrade(look), picture)), look, resolveGrade);
    expect(resolveGrade(look)).not.toEqual(look);
    expect(grade).toEqual(look);
  });
});

describe('balanced', () => {
  const after = (colors: Colors): ColorGrade => ({ ...neutralGrade(), ...balanced(colors) });
  /** How far a grey card is from grey after it, in the dark, the middle and the bright. */
  const casts = (grade: ColorGrade): number[] =>
    [0.2, 0.4, 0.6].map((y) => {
      const card = gradeColors(grade, cold(Float32Array.of(y, y, y)));
      return (Math.max(...card) - Math.min(...card)) * 255;
    });

  it('takes a cast away, and a red wall is not one', () => {
    for (const picture of [scene(), scene({ wall: 0.4 })]) {
      const grade = after(cold(picture));
      expect(Math.min(...casts(neutralGrade()))).toBeGreaterThan(10);
      expect(Math.max(...casts(grade))).toBeLessThan(4);
      const { tones } = measureColors(gradeColors(grade, cold(picture)));
      expect(tones[0]!).toBeLessThan(0.06);
      expect(tones[8]!).toBeGreaterThan(0.8);
    }
    const { temperature, tint } = balanced(scene({ wall: 1 }));
    expect([temperature, tint]).toEqual([0, 0]);
  });

  it('leaves the light of a good picture, and a night dark', () => {
    const { temperature, tint, exposure } = balanced(scene());
    expect(Math.max(Math.abs(temperature), Math.abs(tint))).toBeLessThan(0.06);
    expect(Math.abs(exposure)).toBeLessThan(0.3);
    const night = scene({ light: 0.2 });
    expect(measureColors(gradeColors(after(night), night)).tones[4]).toBeLessThan(0.2);
  });
});
