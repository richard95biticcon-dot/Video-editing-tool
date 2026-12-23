import type { Section } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { paceOf, stretchesOf, todosOf, Watch, type Known } from './pace';

const PIXELS = 400 * 700;
const section = (key: string, from = 0, rich = true): Section => ({ key, from, to: from + 60, rich });
const known = (ready: string[] = [], tried: Record<string, boolean> = {}): Known => ({ ready: new Set(ready), stuck: new Set(['stuck']), tried: Object.fromEntries(Object.entries(tried).map(([key, light]) => [key, { light, pixels: PIXELS }])) });

describe('the pace of a section', () => {
  it('is known once somebody has tried, and does not matter where there is a film', () => {
    const pace = (key: string, rich = true, pixels = PIXELS) => paceOf(section(key, 0, rich), known(['a'], { a: false, b: false, c: true }), pixels);
    expect(['a', 'b', 'c', 'd', 'stuck'].map((key) => pace(key))).toEqual(['ready', 'heavy', 'light', 'unknown', 'stuck']);
    // One picture with words over it plays by itself, unless it was seen to stutter.
    expect([pace('d', false), pace('b', false)]).toEqual(['light', 'heavy']);
    // On the whole screen it may be another matter. What was heavy in a small picture is heavy in every one.
    expect([pace('c', true, PIXELS * 4), pace('c', true, PIXELS / 4), pace('b', true, PIXELS / 4)]).toEqual(['unknown', 'light', 'heavy']);
  });

  it('decides what is done next, from the playhead on', () => {
    const sections = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((key, i) => section(key, i * 60));
    const order = (now: Known, playhead: number) => todosOf(sections, now, PIXELS, playhead).map(({ section: { key }, what }) => `${what} ${key}`);
    expect(order(known(), 130)).toEqual(['c', 'd', 'e', 'f', 'g', 'h', 'a', 'b'].map((key) => `try ${key}`));
    // What is known to stutter does not wait until all others were tried.
    expect(order(known([], { a: false, b: false, c: true }), 0)).toEqual(['try d', 'draw a', 'try e', 'draw b', 'try f', 'try g', 'try h']);
    expect(order(known(['a', 'b'], { c: false, d: true, e: true, f: true, g: true, h: false }), 100_000)).toEqual(['draw c', 'draw h']);
    expect(todosOf([section('a'), section('stuck', 60)], known(['a']), PIXELS, 0)).toEqual([]);
  });

  it('is shown for neighbours together, but not across a gap', () => {
    const sections = [section('a', 0), section('b', 60), section('c', 120), section('d', 180), section('e', 300)];
    expect(stretchesOf(sections, known(['a', 'b'], { c: false, d: true, e: true }), PIXELS)).toEqual([
      { from: 0, to: 120, pace: 'ready' }, { from: 120, to: 180, pace: 'heavy' }, { from: 180, to: 240, pace: 'light' }, { from: 300, to: 360, pace: 'light' },
    ]);
  });
});

describe('watching what plays', () => {
  const played = (...runs: [key: string, frames: number[]][]) => {
    const learned: string[] = [];
    const watch = new Watch((key, light) => learned.push(`${key} ${light ? 'smooth' : 'stutters'}`));
    watch.start(0);
    for (const [key, frames] of runs) for (const frame of frames) watch.frame(frame, key);
    watch.end();
    return learned;
  };
  const run = (from: number, to: number, step = 1) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);

  it('tells which sections stutter and which do not', () => {
    expect(played(['a', run(0, 60)], ['b', run(60, 120, 2)], ['c', run(120, 180)])).toEqual(['a smooth', 'b stutters', 'c smooth']);
    // A single hitch is no stutter, but it is not smooth either.
    expect(played(['a', [...run(0, 20), ...run(26, 60)]])).toEqual([]);
  });

  it('says nothing about a glimpse, and nothing about the first moments, in which files are opened', () => {
    expect(played(['a', run(0, 30, 3)])).toEqual([]);
    expect(played(['a', [0, 8, ...run(12, 60)]])).toEqual(['a smooth']);
  });

  it('counts anew after a jump back', () => {
    expect(played(['a', [...run(12, 24, 3), ...run(12, 60)]])).toEqual(['a smooth']);
  });
});
