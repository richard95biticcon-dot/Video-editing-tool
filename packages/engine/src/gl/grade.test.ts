import { neutralGrade, resolveGrade } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { isNeutral } from './grade';

describe('isNeutral', () => {
  it('knows a grade that changes nothing', () => {
    expect(isNeutral(neutralGrade())).toBe(true);
    expect(isNeutral({ ...neutralGrade(), exposure: 0.1 })).toBe(false);
    expect(isNeutral({ ...neutralGrade(), bands: [{ id: 'green', hue: 120, range: 40, hueShift: 0, saturation: -1, luminance: 0 }] })).toBe(false);
    expect(isNeutral(resolveGrade({ ...neutralGrade(), lut: 'noir' }))).toBe(false);
  });

  it('knows that a kept colour alone changes nothing, but one with a true colour does', () => {
    const kept = { color: '#e8622c', range: 0.35, softness: 0.5 };
    expect(isNeutral({ ...neutralGrade(), keep: [kept] })).toBe(true);
    expect(isNeutral({ ...neutralGrade(), keep: [{ ...kept, as: '#e4002b' }] })).toBe(false);
  });
});
