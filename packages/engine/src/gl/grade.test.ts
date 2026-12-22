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
});
