import { describe, expect, it } from 'vitest';
import type { Lut } from '../contract';
import { cubeLut } from './cube';

const corners = ['0 0 0', '1 0 0', '0 1 0', '1 1 0', '0 0 1', '1 0 1', '0 1 1', '1 1 1'];
const colour = ({ size, data }: Lut, r: number, g: number, b: number) => [...data.slice(((b * size + g) * size + r) * 3, ((b * size + g) * size + r) * 3 + 3)];

describe('cubeLut', () => {
  it('reads a 3D table with a title, comments and Windows line ends', () => {
    const lut = cubeLut(['\uFEFF# made by hand', 'TITLE "Two by two"', '', 'LUT_3D_SIZE 2 # smallest there is', ...corners].join('\r\n'));
    expect(lut.size).toBe(2);
    expect(colour(lut, 1, 0, 0)).toEqual([1, 0, 0]);
    expect(colour(lut, 0, 1, 1)).toEqual([0, 1, 1]);
  });

  it('keeps colours between 0 and 1', () => {
    const lut = cubeLut(['LUT_3D_SIZE 2', '-0.2 0 0', ...corners.slice(1, 7), '1.4 1 1'].join('\n'));
    expect(colour(lut, 0, 0, 0)).toEqual([0, 0, 0]);
    expect(colour(lut, 1, 1, 1)).toEqual([1, 1, 1]);
  });

  it('turns a 1D table into a cube that treats each channel alone', () => {
    const lut = cubeLut(['LUT_1D_SIZE 3', '0 0 1', '0.25 0.5 0.5', '1 1 0'].join('\n'));
    const middle = (lut.size - 1) / 2;
    expect(colour(lut, middle, middle, middle)).toEqual([0.25, 0.5, 0.5]);
    expect(colour(lut, lut.size - 1, 0, lut.size - 1)).toEqual([1, 0, 0]);
    expect(colour(lut, middle / 2, 0, 0)[0]).toBeCloseTo(0.125, 6);
  });

  it('follows the declared input range', () => {
    const lut = cubeLut(['DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 2 2 2', 'LUT_3D_SIZE 3', ...Array.from({ length: 27 }, (_, i) => `${(i % 3) / 2} ${(Math.floor(i / 3) % 3) / 2} ${Math.floor(i / 9) / 2}`)].join('\n'));
    // An input of 1 is only half way up a table that goes to 2.
    expect(colour(lut, 2, 1, 0)).toEqual([0.5, 0.25, 0]);
  });

  it.each([
    ['', 'does not look like a .cube file'],
    ['<!DOCTYPE html><html></html>', 'does not look like a .cube file'],
    ['0 0 0\n1 1 1', 'no LUT_3D_SIZE'],
    ['LUT_3D_SIZE 1\n0 0 0', 'whole number from 2'],
    ['LUT_3D_SIZE two', 'whole number from 2'],
    [['LUT_3D_SIZE 2', ...corners.slice(0, 7)].join('\n'), 'should hold 8 colours but has 7'],
    [['LUT_3D_SIZE 2', ...corners.slice(0, 7), '1 1'].join('\n'), 'Line 9'],
    [['LUT_3D_SIZE 2', ...corners.slice(0, 7), '1 1 x'].join('\n'), 'three numbers'],
    [['DOMAIN_MAX 0 1 1', 'LUT_3D_SIZE 2', ...corners].join('\n'), 'DOMAIN_MAX'],
    [['LUT_1D_SIZE 2', 'LUT_3D_SIZE 2', '0 0 0', '1 1 1', ...corners].join('\n'), 'two tables'],
  ])('explains what is wrong with %j', (text, message) => {
    expect(() => cubeLut(text)).toThrow(message);
  });
});
