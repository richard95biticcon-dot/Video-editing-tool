import { beforeEach, describe, expect, it } from 'vitest';
import { wordsText } from '../captions';
import { describeClip } from '../describe';
import type { CaptionWord, Clip, Transcript } from '../types';
import { Editor } from './testing';

const said = 'We put the price up on a Monday. Nobody said a word about it.'.split(' ').map((text, i) => ({ text, start: 1 + i * 0.4, end: 1.4 + i * 0.4 }));
const transcripts = { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: said } satisfies Transcript };

let e: Editor;
const pages = (): Clip[] => e.seq.tracks.find((t) => t.role === 'captions')!.clips;
/** Every caption word at its place on the timeline. */
const lit = (): (CaptionWord & { at: number })[] => pages().flatMap((c) => c.caption!.words.map((w) => ({ ...w, at: Math.round((c.start / 30 + w.start) * 1000) / 1000 })));
const texts = (): string[] => pages().map((c) => wordsText(c.caption!.words));

beforeEach(() => {
  e = new Editor({ transcripts });
  e.run('add_clip', { assetId: 'ast_wide', to: 8 });
  e.run('add_captions', { preset: 'clean', maxWords: 4 });
});

describe('set_word_times', () => {
  it('moves the moment a word lights up, and the word before goes on until then', () => {
    const [first] = pages();
    const { words } = e.run('set_word_times', { clipId: first!.id, words: [{ word: 1, start: 1.55 }] }) as { words: { text: string; start: number }[] };
    expect(words.slice(0, 3)).toEqual([{ word: 0, text: 'We', start: 1 }, { word: 1, text: 'put', start: 1.55 }, { word: 2, text: 'the', start: 1.8 }]);
    const [we, put] = e.clip(first!.id).caption!.words;
    expect(we!.end).toBeCloseTo(0.55);
    expect(put).toMatchObject({ moved: 0.15 });
    expect(describeClip(e.clip(first!.id), 30).caption).toMatchObject({ wordStarts: [1, 1.55, 1.8, 2.2] });
    e.run('set_word_times', { clipId: first!.id, words: [{ word: 1, start: 1.4 }] });
    expect(e.clip(first!.id).caption!.words[1]).not.toHaveProperty('moved');
  });

  it('stops at the neighbours and says so', () => {
    const [first] = pages();
    e.run('set_word_times', { clipId: first!.id, words: [{ word: 1, start: 5 }] });
    expect(lit()[1]!.at).toBeCloseTo(1.76);
    expect(e.lastNotes).toEqual(['One word stopped at its neighbour or at the edge of its caption.']);
    e.run('set_word_times', { clipId: first!.id, words: [{ word: 0, start: 0 }] });
    expect(lit()[0]!.at).toBe(1);
  });

  it('takes all of them at once, as when they are tapped in', () => {
    const [first] = pages();
    e.run('set_word_times', { clipId: first!.id, words: [1.1, 1.9, 2, 2.4].map((start, word) => ({ word, start })) });
    expect(lit().slice(0, 4).map((w) => w.at)).toEqual([1.1, 1.9, 2, 2.4]);
    expect(e.lastNotes).toEqual([]);
    expect(() => e.run('set_word_times', { clipId: first!.id, words: [{ word: 9, start: 2 }] })).toThrow('This caption has no word 9.');
  });
});

describe('captions on other pages', () => {
  const decide = () => {
    const [first] = pages();
    e.run('set_word_times', { clipId: first!.id, words: [{ word: 1, start: 1.55 }] });
    e.run('edit_caption', { clipId: first!.id, emphasize: [3] });
    e.run('set_caption_emoji', { captions: [{ clipId: first!.id, word: 3, emoji: '💸' }] });
  };
  const decided = () => {
    expect(lit()[1]).toMatchObject({ text: 'put', at: 1.55, moved: 0.15 });
    expect(lit()[3]).toMatchObject({ text: 'price', emphasis: true, emoji: '💸' });
  };

  it('lays them out again for another number of words, and loses nothing', () => {
    decide();
    const before = lit().map(({ text, at }) => [text, at]);
    e.run('set_caption_style', { style: { maxWords: 2 } });
    expect(texts().every((t) => t.split(' ').length <= 2)).toBe(true);
    expect(lit().map(({ text, at }) => [text, at])).toEqual(before);
    expect(e.lastNotes[0]).toBe('7 captions instead of 4, with up to 2 words at once.');
    decided();
  });

  it('puts as many words on a line as its letters leave room for', () => {
    const most = (font: string): number => {
      e.run('set_caption_style', { preset: 'slab', style: { font, maxWords: 4 } });
      e.run('add_captions', {});
      return Math.max(...texts().map((t) => t.length));
    };
    expect(most('Anton')).toBeGreaterThan(14);
    expect(most('Archivo Black')).toBeLessThanOrEqual(12);
  });

  it('does the same for a look that shows another number, also when nobody speaks', () => {
    e.run('write_captions', { lines: [{ text: 'Subimos el precio un lunes.', start: 3, end: 6 }, { text: 'Nadie dijo nada.', start: 6, end: 8 }] });
    const [first] = pages();
    e.run('set_word_times', { clipId: first!.id, words: [{ word: 2, start: 4.2 }] });
    e.run('set_caption_style', { clipIds: [first!.id], style: { fill: '#ff0000' } });
    e.run('set_caption_style', { style: { maxWords: 1 } });
    expect(texts()).toEqual(['Subimos', 'el', 'precio', 'un', 'lunes.', 'Nadie', 'dijo', 'nada.']);
    expect(lit()[2]!.at).toBeCloseTo(4.2, 2);
    expect(pages().map((c) => c.caption!.style.fill)).toEqual([...Array(5).fill('#ff0000'), ...Array(3).fill(undefined)]);
  });

  it('leaves the pages alone when only colours change', () => {
    const ids = pages().map((c) => c.id);
    e.run('set_caption_style', { style: { fill: '#ffee00' } });
    expect(pages().map((c) => c.id)).toEqual(ids);
  });

  it('keeps what was decided when they are made from the recording again', () => {
    decide();
    e.run('split_clip', { at: 5 });
    e.run('add_captions', { maxWords: 5 });
    decided();
  });
});
