import { describe, expect, it } from 'vitest';
import { Film } from './testing';

describe('a finished video', () => {
  it.each(['ad', 'clip', 'edit'] as const)('has nothing to complain about (%s)', (kind) => {
    expect(Film.finished(kind).check()).toEqual([]);
  });
});
