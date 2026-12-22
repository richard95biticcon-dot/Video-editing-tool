import type { SpendEntry } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { levelOf, linesOf, monthOf, purposeName, roundUp, sharesOf } from './spending';

const NOW = new Date(2026, 4, 20, 15);
const at = (day: number, hour = 12, minute = 0) => new Date(2026, 4, day, hour, minute).getTime();
const charge = (when: number, usd: number, more: Partial<SpendEntry> = {}): SpendEntry => ({ id: `${when}-${usd}`, at: when, projectId: 'prj_a', provider: 'anthropic', modelId: 'claude-opus-5-6', purpose: 'copilot', usd, exact: false, ...more });

describe('monthOf', () => {
  it('adds up each day, and leaves the days to come open', () => {
    const { days, since } = monthOf([charge(at(20), 1), charge(at(3, 18), 0.5), charge(at(3, 9), 0.25)], 1.75, NOW);
    expect(since).toBeNull();
    expect(days).toHaveLength(31);
    expect([days[0], days[2], days[19], days[20]]).toEqual([0, 0.75, 1, null]);
  });

  it('does not count charges of the month before', () => {
    expect(monthOf([charge(at(2), 1), charge(new Date(2026, 3, 30, 23).getTime(), 9)], 1, NOW).days.reduce<number>((sum, d) => sum + (d ?? 0), 0)).toBe(1);
  });

  it('starts on the first day that is certainly complete when older charges are missing', () => {
    const { days, since } = monthOf([charge(at(20), 1), charge(at(12), 2), charge(at(11, 23), 0.1)], 40, NOW);
    expect(since).toBe(12);
    expect([days[10], days[11], days[19]]).toEqual([null, 2, 1]);
  });

  it('is empty, but known, when nothing was spent', () => {
    const { days, since } = monthOf([], 0, NOW);
    expect(since).toBeNull();
    expect(days.slice(0, 20).every((d) => d === 0)).toBe(true);
  });
});

describe('linesOf', () => {
  it('puts the answers of one conversation on one line', () => {
    const lines = linesOf([charge(at(20, 12, 20), 0.03), charge(at(20, 12, 10), 0.02), charge(at(20, 9), 0.01)]);
    expect(lines.map((l) => [l.count, Number(l.usd.toFixed(2))])).toEqual([[2, 0.05], [1, 0.01]]);
  });

  it('keeps every generated file on a line of its own, and projects apart', () => {
    const video = { provider: 'fal', modelId: 'fal/kling', purpose: 'text-to-video' } as const;
    expect(linesOf([charge(at(20), 1, { ...video, jobId: 'job_1' }), charge(at(20), 1, { ...video, jobId: 'job_2' })])).toHaveLength(2);
    expect(linesOf([charge(at(20), 1), charge(at(20), 1, { projectId: 'prj_b' })])).toHaveLength(2);
  });

  it('is only exact when every part is', () => {
    expect(linesOf([charge(at(20), 1, { exact: true }), charge(at(20), 1)])[0]!.exact).toBe(false);
  });
});

describe('sharesOf', () => {
  it('sorts by amount and puts the small ones together', () => {
    const amounts = { a: 1, b: 5, c: 0, d: 2, e: 0.5, f: 0.25 };
    expect(sharesOf(amounts, (id) => id.toUpperCase(), 4)).toEqual([
      { id: 'b', name: 'B', usd: 5 }, { id: 'd', name: 'D', usd: 2 }, { id: 'a', name: 'A', usd: 1 }, { id: 'rest', name: '2 others', usd: 0.75 },
    ]);
  });
});

it('names what was paid for in words', () => {
  const names = { 'text-to-video': 'Video' } as Parameters<typeof purposeName>[1];
  expect(['text-to-video', 'clip-moments', 'ads-script', 'stock-ideas', 'copilot'].map((p) => purposeName(p, names))).toEqual(['Video', 'Clips: moments', 'Ads: script', 'Stock ideas', 'Copilot']);
});

it('says when the limit is close or reached', () => {
  expect([10, 40, 50, 60].map((spent) => levelOf(spent, 50))).toEqual(['ok', 'close', 'over', 'over']);
  expect(levelOf(0, 0)).toBe('over');
});

it('rounds the scale up to a number people read easily', () => {
  expect([0.03, 0.7, 1, 1.2, 3.4, 8, 14].map(roundUp)).toEqual([0.05, 1, 1, 2, 5, 10, 20]);
});
