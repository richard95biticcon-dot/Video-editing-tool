import type { ClipCandidate } from '@cutroom/core';
import { CLIP_CRITERIA } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { fromPicked, lengthOf, linesOf, overlap, partsOf, rangesOf, replaces, snapToWord, stepEdge, stretchOf, totalScore, type Found, type Line, type Picked } from './moments';

const line = (start: number, end: number, more: Partial<Line> = {}): Line => ({ text: `Line at ${start}.`, start, end, speaker: undefined, words: 8, gap: 0.2, level: null, reaction: false, ...more });
const row = (count: number, each = 5): Line[] => Array.from({ length: count }, (_, i) => line(i * each, i * each + each - 0.3));
const picked = (more: Partial<Picked> = {}): Picked => ({ from: 2, to: 6, open_on: null, title: 'T', headline: 'H', why: 'W', scores: {}, warnings: [], ...more });
const limits = { minSeconds: 20, maxSeconds: 60 };

describe('linesOf', () => {
  const words = ['We', 'lost', 'it.', 'All', 'of', 'it.'].map((text, i) => ({ text, start: i * 0.5 + (i > 2 ? 2 : 0), end: i * 0.5 + 0.4 + (i > 2 ? 2 : 0) }));
  const project = { fixes: { 'a:1': 'sold' }, brand: { spellings: [] } } as never;

  it('uses corrected words and measures the silence before a line', () => {
    const lines = linesOf(project, 'a', words);
    expect(lines.map((l) => l.text)).toEqual(['We sold it.', 'All of it.']);
    expect(lines[1]!.gap).toBeCloseTo(2.1);
    expect(lines[0]!.level).toBeNull();
  });

  it('says who speaks by the name they were given', () => {
    const people = { maya: { id: 'maya', name: 'Maya', color: '#ffffff' } };
    const voices = { a: [{ start: 0, end: 60, person: 'maya' }] };
    expect(linesOf({ ...(project as object), people, voices } as never, 'a', words.map((w) => ({ ...w, speaker: 'Speaker 1' })))[0]!.speaker).toBe('Maya');
  });

  it('hears laughter where nobody speaks', () => {
    const data = new Uint8Array(500).fill(10);
    const fill = (from: number, to: number, v: number) => data.fill(v, from * 100, to * 100);
    fill(0, 1.4, 120);
    fill(3.5, 4.9, 120);
    expect(linesOf(project, 'a', words, { sampleRate: 48000, bucket: 480, data })[0]!.reaction).toBe(false);
    fill(1.5, 3.4, 200);
    expect(linesOf(project, 'a', words, { sampleRate: 48000, bucket: 480, data })[0]!.reaction).toBe(true);
  });
});

describe('partsOf', () => {
  it('leaves a short recording whole', () => expect(partsOf(row(100))).toEqual([{ from: 0, to: 99 }]));
  it('covers everything, with an overlap, and never cuts a stub off the end', () => {
    const lines = row(1000);
    const parts = partsOf(lines, { seconds: 1200, overlap: 60 });
    expect(parts[0]!.from).toBe(0);
    expect(parts.at(-1)!.to).toBe(999);
    for (let i = 1; i < parts.length; i++) {
      const shared = lines[parts[i - 1]!.to]!.end - lines[parts[i]!.from]!.start;
      expect(shared).toBeGreaterThan(40);
      expect(shared).toBeLessThan(80);
    }
    expect(lines.at(-1)!.end - lines[parts.at(-1)!.from]!.start).toBeGreaterThan(300);
  });
  it('ends a part at the longest rest near its border', () => {
    const lines = row(1000);
    lines[230]!.gap = 4;
    expect(partsOf(lines, { seconds: 1200 })[0]!.to).toBe(229);
  });
  it('splits by words when someone talks fast, and copes with nothing', () => {
    expect(partsOf(row(400).map((l) => ({ ...l, words: 50 })), { words: 5000 }).length).toBeGreaterThan(3);
    expect(partsOf([])).toEqual([]);
  });
});

describe('fromPicked', () => {
  const lines = row(40);
  it('turns line numbers into the times of those lines', () => {
    expect(fromPicked(picked(), lines, limits)).toMatchObject({ start: 5, end: 29.7, hookLine: 'Line at 5.', opening: null });
  });
  it('refuses numbers that do not exist or run backwards, and lengths nobody asked for', () => {
    for (const bad of [{ from: 0 }, { to: 99 }, { from: 6, to: 2 }, { from: 2, to: 2 }, { from: 1, to: 40 }]) expect(fromPicked(picked(bad), lines, limits)).toBeNull();
  });
  it('takes a later line as the teaser, but not the first one or one outside', () => {
    expect(fromPicked(picked({ open_on: 4 }), lines, limits)!.opening).toEqual({ start: 15, end: 19.7 });
    expect(fromPicked(picked({ open_on: 2 }), lines, limits)!.opening).toBeNull();
    expect(fromPicked(picked({ open_on: 9 }), lines, limits)!.opening).toBeNull();
  });
  it('holds marks to 0..10 and ignores criteria nobody defined', () => {
    const found = fromPicked(picked({ scores: { hook: 14, payoff: -2, charm: 9 } }), lines, limits)!;
    expect(found.scores).toEqual({ hook: 10, payoff: 0 });
  });
});

describe('totalScore', () => {
  it('is 100 for full marks and 0 for none', () => {
    expect(totalScore(Object.fromEntries(CLIP_CRITERIA.map((c) => [c.id, 10])))).toBe(100);
    expect(totalScore({})).toBe(0);
  });
  it('counts only what was judged', () => expect(totalScore({ hook: 6, payoff: 6 })).toBe(60));
});

describe('replaces', () => {
  const there = (more: Partial<ClipCandidate>): ClipCandidate => ({ id: 'c1', start: 10, end: 40, score: 50, status: 'suggested', ...more }) as ClipCandidate;
  const found = { start: 12, end: 42, score: 60 } as Found;
  it('takes the place of a weaker suggestion of the same stretch', () => expect(replaces(found, [there({}), there({ id: 'c2', start: 100, end: 130 })])).toEqual(['c1']));
  it('stays out where something better is', () => expect(replaces(found, [there({ score: 80 })])).toBeNull());
  it('never overrules a person', () => {
    expect(replaces(found, [there({ status: 'kept' })])).toBeNull();
    expect(replaces(found, [there({ status: 'rejected' })])).toBeNull();
  });
  it('is simply added where nothing is', () => expect(replaces(found, [])).toEqual([]));
});

it('measures overlap against the shorter one', () => {
  expect(overlap({ start: 0, end: 100 }, { start: 10, end: 20 })).toBe(1);
  expect(overlap({ start: 0, end: 10 }, { start: 5, end: 25 })).toBe(0.5);
  expect(overlap({ start: 0, end: 10 }, { start: 10, end: 20 })).toBe(0);
});

it('finds the lines of a stretch of time', () => {
  expect(stretchOf(row(10), { start: 5, end: 14.8 })).toEqual({ from: 1, to: 2 });
  expect(stretchOf(row(10), { start: 500, end: 600 })).toBeNull();
});

describe('edges', () => {
  const words = [[1, 1.4], [1.5, 2], [4, 4.6]].map(([start, end]) => ({ text: 'x', start: start!, end: end! }));
  it('snaps to the beginning or the end of a word', () => {
    expect(snapToWord(words, 'start', 1.9)).toBe(1.5);
    expect(snapToWord(words, 'end', 1.9)).toBe(2);
    expect(snapToWord([], 'end', 1.9)).toBe(1.9);
  });
  it('steps from word to word and stops at the last', () => {
    expect(stepEdge(words, 'start', 1.5, 1)).toBe(4);
    expect(stepEdge(words, 'end', 2, -1)).toBe(1.4);
    expect(stepEdge(words, 'end', 4.6, 1)).toBe(4.6);
  });
});

it('plays the teaser before the moment', () => {
  const moment = { start: 10, end: 40, opening: { start: 30, end: 33 } };
  expect(rangesOf(moment)).toEqual([{ start: 30, end: 33 }, { start: 10, end: 40 }]);
  expect(lengthOf(moment)).toBe(33);
});
