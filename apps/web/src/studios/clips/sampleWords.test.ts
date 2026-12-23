import { describe, expect, it } from 'vitest';
import { beginning } from './sampleWords';

describe('the words of a sample', () => {
  it('are as many as can be read on two lines', () => {
    expect(beginning('I told them the *truth*')).toBe('I told them\nthe truth');
    expect(beginning('Sleep')).toBe('Sleep');
    expect(beginning('Extraordinarily overcomplicated')).toBe('Extraordinarily\novercomplicated');
  });

  it('do not end on a little word when more would follow', () => {
    expect(beginning('Nobody warned my mother of it')).toBe('Nobody warned\nmy mother');
    expect(beginning('We quit on a Monday morning')).toBe('We quit on\na Monday');
    expect(beginning('What I did')).toBe('What\nI did');
  });

  it('end on one when there is nothing else', () => expect(beginning('Eleven pounds was all we had left')).toBe('Eleven pounds\nwas all we'));

  it('stand for a headline when there is none', () => expect(beginning('  ')).toBe('What it\nis about'));
});
