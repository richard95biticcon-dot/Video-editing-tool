import { describe, expect, it } from 'vitest';
import { Editor, seeded } from './commands/testing';
import { undo } from './history';
import { carryWords } from './sameSound';
import { mergeRanges, pauseRanges, pausesOn, subtractRanges, type Range } from './transcripts';
import type { Transcript } from './types';

const said = (list: [string, number, number][]): Transcript['words'] => list.map(([text, start, end]) => ({ text, start, end }));
/** The silence after "cried." lasts two seconds, and the one after "phone" as long. */
const transcript = (reactions?: Transcript['reactions']): Transcript => ({
  assetId: 'ast_wide', language: 'en', provider: 'test', ...(reactions ? { reactions } : {}),
  words: said([['I', 1, 1.2], ['counted', 1.2, 1.7], ['them', 1.7, 1.9], ['and', 1.9, 2.1], ['cried.', 2.1, 2.6], ['Then', 4.6, 4.8], ['the', 4.8, 4.9], ['phone', 4.9, 5.4], ['rang', 7.4, 7.8], ['twice.', 7.8, 8.4]]),
});
const talk = (reactions?: Transcript['reactions']) => {
  const e = new Editor({ transcripts: { ast_wide: transcript(reactions) } });
  e.run('add_clip', { assetId: 'ast_wide', from: 1, to: 8.4 });
  return e;
};
interface Tightened { pauses: number; kept: number; removedSeconds: number }
const shorten = (e: Editor, more: Record<string, unknown> = {}) => e.run<Tightened>('tighten_speech', { fillers: false, maxPause: 0.8, keep: 0.1, ...more });
const all = (e: Editor, options: { reactions?: boolean } = {}) => pausesOn(e.project, e.seq, e.options.transcripts!, { minSeconds: 0.8, padding: 0.1, ...options }).map(({ start, end, meant }) => [Math.round(start * 10) / 10, Math.round(end * 10) / 10, meant]);

describe('a pause that is meant', () => {
  it('stays when the others are shortened, however often', () => {
    const e = talk();
    expect(all(e)).toEqual([[1.7, 3.5, false], [4.5, 6.3, false]]);
    expect(e.run('keep_pauses', { at: [2.6] })).toEqual({ pauses: 1, seconds: 2 });
    expect(all(e)).toEqual([[1.7, 3.5, true], [4.5, 6.3, false]]);
    expect(shorten(e)).toMatchObject({ pauses: 1, kept: 1, removedSeconds: 1.8 });
    expect(all(e)).toEqual([[1.7, 3.5, true]]);
    expect(shorten(e)).toMatchObject({ pauses: 0, kept: 1, removedSeconds: 0 });
    expect(e.lastNotes).toEqual(['Nothing to remove; the pauses that are left are meant.']);
  });

  it('is found again by any second inside it, and let go of', () => {
    const e = talk();
    e.run('keep_pauses', { at: [1.7, 6.2] });
    e.run('keep_pauses', { at: [3.5], keep: false });
    expect(all(e).map(([, , meant]) => meant)).toEqual([false, true]);
    e.run('keep_pauses', { at: [4.5], keep: false });
    expect(e.project.pauses).toEqual({});
    expect(pauseRanges(e.project, e.seq, e.options.transcripts!, { minSeconds: 0.8 })).toHaveLength(2);
  });

  it('can be undone', () => {
    const e = talk();
    e.run('keep_pauses', { at: [2.6] });
    const { project } = undo(e.project, e.history)!;
    expect(project.pauses).toBeUndefined();
  });

  it('is meant on every timeline, also where the sound goes on under another camera', () => {
    const e = talk();
    e.run('keep_pauses', { at: [2.6] });
    e.run('create_sequence', { name: 'A clip of it', aspect: '9:16', activate: true });
    e.run('add_clip', { assetId: 'ast_wide', from: 1.9, to: 5.4 });
    e.run('split_clip', { at: 1.2 });
    expect(all(e)).toEqual([[0.8, 2.6, true]]);
  });

  it('counts as a whole when it is cut in pieces, and each piece says so afterwards', () => {
    const e = talk();
    e.run('split_clip', { at: 2.5 });
    e.run('keep_pauses', { at: [2.5] });
    e.run('delete_ranges', { ranges: [{ start: 2, end: 3 }] });
    expect(all(e)).toEqual([[1.7, 2.5, true], [3.5, 5.3, false]]);
    e.run('keep_pauses', { at: [2], keep: false });
    expect(all(e).some(([, , meant]) => meant)).toBe(false);
  });

  it('holds with a laugh in it, whether laughs count as pauses or not', () => {
    const e = talk([{ start: 3.1, end: 4 }]);
    e.run('keep_pauses', { at: [2.6] });
    expect(all(e, { reactions: true })).toEqual([[1.7, 3.5, true], [4.5, 6.3, false]]);
    expect(shorten(e, { reactions: true })).toMatchObject({ pauses: 1, kept: 1 });
    // A laugh is no pause otherwise, but the breath behind it belongs to what was kept.
    expect(pausesOn(e.project, e.seq, e.options.transcripts!, { minSeconds: 0.05, padding: 0 }).map(({ meant }) => meant)).toEqual([true, false]);
  });

  it('says where nobody pauses', () => {
    const e = talk();
    expect(() => e.run('keep_pauses', { at: [0.5] })).toThrow('Nobody pauses at 0.5 seconds.');
  });

  it('is meant in a cleaned version of the recording as well', () => {
    const e = talk();
    e.run('keep_pauses', { at: [2.6] });
    const before = e.project.assets['ast_wide']!;
    const take = { ...before, id: 'ast_clean', ai: { provider: 'x', model: 'x/clean', capability: 'clean-voice' as const, sourceAssetIds: ['ast_wide'] } };
    const project = { ...e.project, pauses: { ...e.project.pauses }, assets: { ...e.project.assets, ast_clean: take } };
    expect(carryWords(project as never, e.options.transcripts!, before, take as never)).not.toBeNull();
    expect(project.pauses['ast_clean']).toEqual(e.project.pauses!['ast_wide']);
  });
});

it('leaves what lies between the stretches that are taken out, however many there are and in whatever order they come', () => {
  expect(subtractRanges([{ start: 4, end: 10 }, { start: 0, end: 3 }], [{ start: 9, end: 12 }, { start: 1.5, end: 5 }, { start: 1, end: 2 }])).toEqual([{ start: 0, end: 1 }, { start: 5, end: 9 }]);
  const luck = seeded(7);
  const some = (count: number): Range[] => Array.from({ length: count }, () => { const start = Math.floor(luck() * 60); return { start, end: start + 1 + Math.floor(luck() * 6) }; });
  const seconds = (ranges: readonly Range[]) => Array.from({ length: 70 }, (_, s) => s).filter((s) => ranges.some((r) => r.start <= s && r.end > s));
  for (let i = 0; i < 300; i++) {
    const [from, remove] = [some(1 + i % 8), some(i % 11)];
    const gone = new Set(seconds(remove));
    const left = subtractRanges(from, remove);
    expect(seconds(left)).toEqual(seconds(from).filter((s) => !gone.has(s)));
    expect(left).toEqual(mergeRanges(left));
  }
});
