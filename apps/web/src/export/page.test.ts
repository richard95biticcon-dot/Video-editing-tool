import { PAGE_LIMIT, type PageChoice } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { inTurn, newestOf, orderOf, pick, stopOf, weigh } from './page';

const MB = 1e6;
const choice = (jobId: string, sizeBytes: number, more: Partial<PageChoice> = {}): PageChoice => ({
  jobId, sequenceId: 'seq_a', fileName: `${jobId} 9x16.mp4`, url: '', at: 1, seconds: 30, width: 1080, height: 1920, sizeBytes, smallBytes: Math.min(sizeBytes, 7 * MB), plays: true, ...more,
});
const stop = (choices: PageChoice[], small: boolean, title = 'First round') => {
  const picks = choices.map((c) => ({ ...pick(c), small }));
  return stopOf(orderOf(choices, picks, title, ''), weigh(choices, picks));
};

describe('the videos to choose from', () => {
  const minute = 60_000;
  const at = (jobId: string, sequenceId: string, minutes: number) => choice(jobId, MB, { sequenceId, at: minutes * minute });

  it('begin with the last export, and in it lie like the timelines', () => {
    const first = [at('A1', 'a', 10), at('B1', 'b', 12), at('C1', 'c', 15)];
    const second = [at('B2', 'b', 100), at('A2', 'a', 103), at('gone', 'x', 104), at('C2', 'c', 111)];
    expect(inTurn([...first, ...second].reverse(), ['a', 'b', 'c']).map((c) => c.jobId)).toEqual(['A2', 'B2', 'C2', 'gone', 'A1', 'B1', 'C1']);
  });

  it('have the newer of two files of one timeline in front', () => {
    expect(inTurn([at('A2', 'a', 14), at('B', 'b', 12), at('A1', 'a', 10)], ['a', 'b']).map((c) => c.jobId)).toEqual(['A2', 'A1', 'B']);
  });

  it('give a second round the newest of each, as the timelines lie, also when only some were exported again', () => {
    const round = (...choices: PageChoice[]) => newestOf(choices, ['a', 'b', 'c']).map((c) => c.jobId);
    expect(round(at('A1', 'a', 10), at('B1', 'b', 12), at('C1', 'c', 15), at('C2', 'c', 100), at('B2', 'b', 103))).toEqual(['A1', 'B2', 'C2']);
    expect(round()).toEqual([]);
  });
});

describe('a page to show to someone', () => {
  it('takes light files as they are, and small copies of heavy ones and of what does not play everywhere', () => {
    expect(pick(choice('Ad', 3 * MB))).toEqual({ jobId: 'Ad', name: 'Ad 9x16', small: false });
    expect(pick(choice('Ad', 30 * MB)).small).toBe(true);
    expect(pick(choice('Ad', 3 * MB, { fileName: 'Ad.v2.mov', plays: false }))).toMatchObject({ name: 'Ad.v2', small: true });
  });

  it('says how large it gets, a third more than the files, and what small copies would save', () => {
    const choices = [choice('one', 30 * MB), choice('two', 3 * MB)];
    const whole = weigh(choices, choices.map((c) => ({ ...pick(c), small: false })));
    expect(whole.bytes / MB).toBeCloseTo((33 * 4) / 3, 0);
    expect(whole).toMatchObject({ most: false, tooLarge: false, heavy: true });
    expect(whole.light! / MB).toBeCloseTo((10 * 4) / 3, 0);
    // The heavy one is small already, and the other would hardly get smaller.
    expect(weigh(choices, choices.map(pick))).toMatchObject({ most: true, heavy: false, light: null });
    expect(weigh(choices, [])).toMatchObject({ most: false, light: null, tooLarge: false, heavy: false });
  });

  it('says why it cannot be made, and what to do', () => {
    const large = choice('long', PAGE_LIMIT);
    expect(stop([], false)).toBe('Tick at least one video.');
    expect(stop([choice('Ad', MB)], false, '  ')).toBe('Give it a title.');
    expect(stop([choice('Ad', MB)], false)).toBeNull();
    expect(stop([large], false)).toMatch(/^Too large: 280 MB, and a page takes up to 210 MB\. Take small copies\.$/);
    expect(stop([large], true)).toBeNull();
    expect(stop([choice('film', PAGE_LIMIT, { smallBytes: PAGE_LIMIT * 0.9 })], true)).toMatch(/Make two pages of it\.$/);
    expect(stop(Array.from({ length: 41 }, (_, i) => choice(`${i}`, 1000)), false)).toMatch(/up to 40 videos/);
  });

  it('leaves out what was deleted meanwhile, keeps the order, and never sends an empty name', () => {
    const [a, b] = [choice('a', MB), choice('b', MB)];
    const order = orderOf([a, b], [{ ...pick(b), name: ' Second ' }, { jobId: 'gone', name: 'x', small: true }, { ...pick(a), name: '  ' }], ' Round 1 ', ' Hi \n');
    expect(order).toEqual({ title: 'Round 1', words: 'Hi', videos: [{ jobId: 'b', name: 'Second', small: false }, { jobId: 'a', name: 'a 9x16', small: false }] });
  });
});
