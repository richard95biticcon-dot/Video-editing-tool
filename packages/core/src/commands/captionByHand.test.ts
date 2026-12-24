import { beforeEach, describe, expect, it } from 'vitest';
import { wordsText } from '../captions';
import { clipEnd } from '../timeline';
import type { Clip, Transcript } from '../types';
import { clone } from '../util';
import { Editor } from './testing';

/** Nobody wrote down what is said from second 6 to second 9. */
const said = [['They think it is quiet.', 1], ['It is not quiet, it is honest.', 10]].flatMap(([line, from]) =>
  (line as string).split(' ').map((text, i) => ({ text, start: (from as number) + i * 0.4, end: (from as number) + i * 0.4 + 0.36 })));
const transcripts = { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: said } satisfies Transcript };

let e: Editor;
const captions = (): Clip[] => e.track('captions').clips;
const texts = (): string[] => captions().map((c) => wordsText(c.caption!.words));
const starts = (clip: Clip): number[] => clip.caption!.words.map((w) => Math.round(w.start * 100) / 100);
const last = (clip: Clip) => clip.caption!.words.at(-1)!;

beforeEach(() => {
  e = new Editor({ transcripts });
  e.run('add_clip', { assetId: 'ast_wide', to: 20 });
  e.run('add_captions', { preset: 'clean', maxWords: 5 });
});

describe('a caption that was copied to another place', () => {
  /** The first caption once more where the transcript has nothing, made longer and typed over. */
  const typedOver = (text: string): Clip => {
    e.run('duplicate_clips', { clipIds: [captions()[0]!.id], at: 6 });
    const copy = captions().find((c) => c.start === 180)!;
    e.run('trim_clip', { clipId: copy.id, end: 9 });
    e.run('edit_caption', { clipId: copy.id, text });
    return e.clip(copy.id);
  };

  it('writes nothing into the transcript when it is typed over', () => {
    const copy = typedOver('I do not know what to say.');
    expect(e.project.fixes).toEqual({});
    expect(copy.caption!.words.some((w) => w.ref || w.moved)).toBe(false);
    expect(texts()[0]).toBe('They think it is quiet.');
  });

  it('does not change with the words it was copied from afterwards', () => {
    const { id } = typedOver('I do not know what to say.');
    e.run('fix_words', { words: [{ assetId: 'ast_wide', index: 0, text: 'People' }] });
    expect(texts()[0]).toBe('People think it is quiet.');
    expect(wordsText(e.clip(id).caption!.words)).toBe('I do not know what to say.');
  });

  it('gives its words all of its time, also when one of them is the same', () => {
    for (const text of ['I do not know what to say.', 'Now it does not matter any more.']) {
      const copy = typedOver(text);
      expect(starts(copy)[0]).toBe(0);
      expect(last(copy).end).toBeCloseTo(3);
      expect(Math.max(...copy.caption!.words.map((w) => w.end - w.start))).toBeLessThan(0.8);
      e.run('delete_clips', { clipIds: [copy.id], ripple: 'none' });
    }
  });

  it('is left alone by a correction even when it was typed over before the app knew better', () => {
    const { id } = typedOver('I do not know.');
    e.project = clone(e.project);
    e.clip(id).caption!.words[0]!.ref = 'ast_wide:0';
    e.run('fix_words', { words: [{ assetId: 'ast_wide', index: 0, text: 'QUIET' }] });
    expect(wordsText(e.clip(id).caption!.words)).toBe('I do not know.');
  });
});

describe('a caption at its place', () => {
  it('still corrects the transcript', () => {
    e.run('edit_caption', { clipId: captions()[0]!.id, text: 'They thought it is quiet.' });
    expect(e.project.fixes).toEqual({ 'ast_wide:1': 'thought' });
    e.run('fix_words', { words: [{ assetId: 'ast_wide', index: 1, text: 'think' }] });
    expect(texts()[0]).toBe('They think it is quiet.');
  });

  it('gives words that were missed the time it was made longer by', () => {
    const [first] = captions();
    e.run('trim_clip', { clipId: first!.id, end: 5 });
    e.run('edit_caption', { clipId: first!.id, text: 'They think it is quiet. I do not know what to say.' });
    const { caption } = e.clip(first!.id);
    expect(starts(e.clip(first!.id)).slice(0, 5)).toEqual([0, 0.4, 0.8, 1.2, 1.6]);
    expect(caption!.words[5]!.start).toBeCloseTo(1.96);
    expect(last(e.clip(first!.id)).end).toBeCloseTo(4);
    // The words travel with the one before them, which is corrected as a whole later.
    expect(e.project.fixes['ast_wide:4']).toBe('quiet. I do not know what to say.');
    e.run('fix_words', { words: [{ assetId: 'ast_wide', index: 4, text: 'quiet.' }] });
    expect(texts()[0]).toBe('They think it is quiet.');
  });
});

describe('add_caption', () => {
  it('writes a line where there is none, in the look of the others', () => {
    const { clipId } = e.run('add_caption', { text: 'I do not know what to say.', at: 6 });
    const clip = e.clip(clipId);
    expect([clip.start, clip.duration, clip.kind]).toEqual([180, 84, 'caption']);
    expect(clip.caption).toMatchObject({ style: {} });
    expect(last(clip).end).toBeCloseTo(2.8);
    expect(texts()).toEqual(['They think it is quiet.', 'I do not know what to say.', 'It is not quiet,', 'it is honest.']);
    expect(e.project.fixes).toEqual({});
  });

  it('ends where the next one begins, and says so when it was wanted longer', () => {
    e.run('add_caption', { text: 'I do not know what to say about any of this.', at: 8.5 });
    expect(clipEnd(captions()[1]!)).toBe(300);
    expect(e.lastNotes).toEqual([]);
    e.run('delete_clips', { clipIds: [captions()[1]!.id], ripple: 'none' });
    e.run('add_caption', { text: 'Well', at: 9, duration: 3 });
    expect(e.lastNotes).toEqual(['It ends at 0:10.0, where the next caption begins.']);
  });

  it('takes the place of one that only stays to be read, and never that of words', () => {
    const [first] = captions();
    const over = last(first!).end + 1;
    e.run('add_caption', { text: 'Well', at: over + 0.1 });
    expect(clipEnd(e.clip(first!.id))).toBe(captions()[1]!.start);
    expect(() => e.run('add_caption', { text: 'Well', at: 1.5 })).toThrow('"They think it is quiet." is on the screen at 0:01.5.');
    expect(() => e.run('add_caption', { text: 'Well', at: 9.9 })).toThrow('right after');
  });

  it('begins the captions of a video in which nobody speaks', () => {
    e = new Editor();
    e.run('add_clip', { assetId: 'ast_still', to: 5 });
    e.run('add_caption', { text: 'Every day from four', at: 1 });
    expect(e.track('captions').captionStyle).toBeDefined();
    expect(texts()).toEqual(['Every day from four']);
  });

  it('keeps its words in step with its length until somebody puts them on a voice', () => {
    const { clipId } = e.run('add_caption', { text: 'one two', at: 5, duration: 2 });
    expect(starts(e.clip(clipId))).toEqual([0, 1]);
    e.run('trim_clip', { clipId, end: 9 });
    expect(starts(e.clip(clipId))).toEqual([0, 2]);
    e.run('set_word_times', { clipId, words: [{ word: 1, start: 5.5 }] });
    e.run('trim_clip', { clipId, end: 8 });
    expect(starts(e.clip(clipId))).toEqual([0, 0.5]);
  });

  it('stays as long as its words take to be read when they change, until it is given another length', () => {
    const { clipId } = e.run('add_caption', { text: 'Well', at: 5 });
    const length = (text: string) => {
      e.run('edit_caption', { clipId, text });
      return e.clip(clipId).duration;
    };
    expect(length('I do not know what to say.')).toBe(84);
    // The next one begins at 0:10.
    expect(length('I do not know what to say to any of you, not now and not later.')).toBe(150);
    expect(length('Well')).toBe(30);
    e.run('trim_clip', { clipId, end: 8 });
    expect(length('I do not know what to say.')).toBe(90);
  });

  it('outlives new captions where no word is known, and gives way where one is', () => {
    const { clipId } = e.run('add_caption', { text: 'I do not know what to say.', at: 6 });
    e.run('delete_clips', { clipIds: [captions()[0]!.id], ripple: 'none' });
    e.run('add_caption', { text: 'Something else', at: 1, duration: 2 });
    e.run('add_captions', {});
    expect(e.clip(clipId)).toBeDefined();
    expect(texts()).toEqual(['They think it is quiet.', 'I do not know what to say.', 'It is not quiet,', 'it is honest.']);
  });
});
