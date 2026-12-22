import { cutOf } from '@cutroom/core';
import { expect, it } from 'vitest';
import { pauseOf } from './cut';
import type { SpokenWord } from './text';

const word = (clipId: string, start: number, end: number, index = 0): SpokenWord => ({ text: 'x', start, end, clipId, assetId: 'ast_a', index });
const clips = new Map([['a', { start: 0, end: 5 }], ['b', { start: 5, end: 20 }]]);
//              0                  1                2                  3                4                  5
const words = [word('a', 0.4, 0.8), word('a', 1, 1.5), word('a', 2.5, 4.2), word('b', 5.3, 6), word('b', 6.2, 7), word('b', 12, 13)];

it('takes the pause after the words along and leaves the one before', () => {
  expect(cutOf(words, { from: 1, to: 1 }, clips)).toEqual({ start: 0.94, end: 2.44 });
});

it('leaves no silent remains at the ends of a clip', () => {
  expect(cutOf(words, { from: 0, to: 0 }, clips).start).toBe(0);
  expect(cutOf(words, { from: 2, to: 2 }, clips)).toEqual({ start: 2.44, end: 5 });
  expect(cutOf(words, { from: 0, to: 2 }, clips)).toEqual({ start: 0, end: 5 });
});

it('cuts across clips in one piece', () => {
  const { start, end } = cutOf(words, { from: 2, to: 3 }, clips);
  expect(start).toBeCloseTo(2.44);
  expect(end).toBeCloseTo(6.14);
});

it('keeps a long silence, because something is shown there', () => {
  expect(cutOf(words, { from: 4, to: 4 }, clips).end).toBe(7);
  expect(cutOf(words, { from: 5, to: 5 }, clips)).toEqual({ start: 11.94, end: 13 });
});

it('shortens a pause and leaves a breath on both sides', () => {
  const { start, end } = pauseOf(words, 1);
  expect(start).toBeCloseTo(1.6);
  expect(end).toBeCloseTo(2.4);
});
