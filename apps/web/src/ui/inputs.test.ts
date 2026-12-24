import { describe, expect, it } from 'vitest';
import { countFrom, evaluate } from './evaluate';

describe('typing sums into number fields', () => {
  it('works out arithmetic and refuses everything else', () => {
    expect(evaluate('1080/2')).toBe(540);
    expect(evaluate('-3.5')).toBe(-3.5);
    expect(evaluate('(2+3)*4 px')).toBe(20);
    expect(evaluate('1,5')).toBe(1.5);
    expect(evaluate('50%')).toBe(50);
    expect(evaluate('')).toBeNull();
    expect(evaluate('4)')).toBeNull();
    expect(evaluate('1 2 @')).toBeNull();
    expect(evaluate('1/0')).toBeNull();
  });
});

it('counts from a number, from what is typed where there is none, and otherwise from nothing', () => {
  expect(countFrom(0.5, '80', 100)).toBe(0.5);
  expect(countFrom(null, '80', 100)).toBe(0.8);
  expect(countFrom(null, '')).toBeNull();
  expect(countFrom(null, null)).toBeNull();
  expect(countFrom(null, '-')).toBeNull();
  expect(countFrom(0, '')).toBe(0);
});
