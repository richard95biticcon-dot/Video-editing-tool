import { neutralGrade, resolveGrade } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { curve, isNeutral } from './grade';

const steps = Array.from({ length: 101 }, (_, i) => i / 100);

describe('curve', () => {
  it('is a straight line for the points it starts with', () => {
    const f = curve([[0, 0], [1, 1]]);
    for (const x of steps) expect(f(x)).toBeCloseTo(x, 9);
  });

  it('goes through its points, never past them, and never turns back', () => {
    const f = curve([[1, 1], [0.2, 0.05], [0, 0], [0.5, 0.9], [0.8, 0.92]]);
    expect([f(0.2), f(0.5), f(0.8)]).toEqual([0.05, 0.9, 0.92]);
    const values = steps.map(f);
    values.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(i ? values[i - 1]! - 1e-9 : 0));
    expect(Math.max(...values)).toBe(1);
  });

  it('holds its ends and copes with points on top of each other', () => {
    const f = curve([[0.2, 0.1], [0.2, 0.7], [0.8, 0.9]]);
    expect([f(0), f(1)]).toEqual([0.1, 0.9]);
    expect(curve([])(0.3)).toBe(0.3);
    expect(curve([[0.5, 0.4]])(0.9)).toBe(0.4);
  });
});

describe('isNeutral', () => {
  it('knows a grade that changes nothing', () => {
    expect(isNeutral(neutralGrade())).toBe(true);
    expect(isNeutral({ ...neutralGrade(), exposure: 0.1 })).toBe(false);
    expect(isNeutral({ ...neutralGrade(), bands: [{ id: 'green', hue: 120, range: 40, hueShift: 0, saturation: -1, luminance: 0 }] })).toBe(false);
    expect(isNeutral(resolveGrade({ ...neutralGrade(), lut: 'noir' }))).toBe(false);
  });
});
