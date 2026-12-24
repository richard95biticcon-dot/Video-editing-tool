import type { BeatTime, ScriptBeat } from '@cutroom/core';
import { expect, it } from 'vitest';
import { fitTo, readFit, wordFit } from './timing';

const beat = (id: string, words: number, seconds: number, recorded = false) => ({ beat: { id, vo: Array(words).fill('word').join(' '), seconds } as ScriptBeat, time: { id, start: 0, seconds, recorded, vo: Array(words).fill('word').join(' '), voAssetId: null } as BeatTime });
const both = (list: ReturnType<typeof beat>[]) => [list.map((b) => b.beat), list.map((b) => b.time)] as const;

it('measures only the lines that are not recorded', () => {
  const [, recorded] = both([beat('a', 40, 10, true), beat('b', 20, 5, true)]);
  expect(wordFit(recorded, 2.7)).toEqual({ words: 60, room: null, over: false });
  const [, mixed] = both([beat('a', 40, 10, true), beat('b', 10, 5)]);
  expect(wordFit(mixed, 2.7)).toEqual({ words: 50, room: 51, over: false });
  const [, tight] = both([beat('a', 40, 10, true), beat('b', 20, 5)]);
  expect(wordFit(tight, 2.7).over).toBe(true);
});

it('fits the beats that can still be planned around those that are recorded', () => {
  const [beats, times] = both([beat('a', 10, 6, true), beat('b', 3, 8), beat('c', 3, 8)]);
  const fitted = fitTo(beats, times, 15, 2.7);
  expect(fitted.map((f) => f.id)).toEqual(['b', 'c']);
  expect(fitted.reduce((n, f) => n + f.seconds, 6)).toBeCloseTo(15, 0);
});

it('offers nothing when recordings decide everything, or when the length is right already', () => {
  const [beats, times] = both([beat('a', 10, 6, true), beat('b', 10, 8, true)]);
  expect(fitTo(beats, times, 20, 2.7)).toEqual([]);
  const [right, now] = both([beat('a', 3, 10), beat('b', 3, 10)]);
  expect(fitTo(right, now, 20, 2.7)).toEqual([]);
});

it('counts what has to be read where nobody speaks, beat by beat', () => {
  const read = (...beats: [words: number, seconds: number][]) => beats.map(([words, seconds], i): BeatTime => ({ id: String(i), start: 0, seconds, recorded: false, vo: '', overlay: Array(words).fill('word').join(' '), voAssetId: null }));
  expect(readFit(read([9, 4], [3, 3]))).toEqual({ words: 12, room: 15, over: false });
  // Time that is left in another beat does not help.
  expect(readFit(read([9, 2.5], [3, 10])).over).toBe(true);
  const [beats, times] = [[{ id: 'a', vo: '', overlay: Array(9).fill('word').join(' '), seconds: 2 }, { id: 'b', vo: '', overlay: 'Two words', seconds: 8 }] as ScriptBeat[], read([9, 2], [2, 8])];
  expect(fitTo(beats, times, 6, 2.7)).toEqual([{ id: 'a', seconds: 4 }, { id: 'b', seconds: 2 }]);
});
