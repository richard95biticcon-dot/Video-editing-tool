import { describe, expect, it } from 'vitest';
import { Editor, seeded } from './commands/testing';
import { hasSubtitles, subtitleCues, subtitleLines } from './subtitleLines';
import type { Cue } from './subtitles';
import type { TranscriptWord } from './types';

/** Words at an ordinary pace. "Maya: Yes." gives them a speaker, "(1.5)" is a silence of so many seconds. */
function said(text: string, pace = 0.3): TranscriptWord[] {
  let at = 0;
  return text.split('\n').flatMap((line) => {
    const [, speaker, words] = /^(?:(\w+): )?(.*)$/.exec(line)!;
    return words!.split(' ').flatMap((word): TranscriptWord[] => {
      const silence = Number(/^\(([\d.]+)\)$/.exec(word)?.[1] ?? 0);
      at += silence || pace;
      return silence ? [] : [{ text: word, start: at - pace, end: at, ...(speaker ? { speaker } : {}) }];
    });
  });
}
const texts = (cues: Cue[]): string[] => cues.map((c) => c.text);
const wordsIn = (cues: Cue[]): string => texts(cues).map((t) => t.replace(/^- /gm, '').replace('\n', ' ')).join(' ');

const STORY = 'Two years ago I had eleven pounds in the bank and four people waiting to be paid. I sat all four of them down at six in the morning and I said, there is no money, and I don\'t know if there will be any on Friday. And nobody left.';

/** 60 seconds of film with these words, all of it on the timeline. */
function film(text: string, pace = 0.3): Editor {
  const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: said(text, pace) } } });
  e.run('add_clip', { assetId: 'ast_wide', to: 40 });
  return e;
}
const file = (e: Editor, within?: { start: number; end: number }): Cue[] => subtitleCues(e.project, e.seq, e.options.transcripts!, within);

describe('subtitles for a file', () => {
  it('are whole lines, broken where one takes a breath', () => {
    expect(texts(subtitleLines(said(STORY), 60))).toEqual([
      'Two years ago I had eleven pounds in the\nbank and four people waiting to be paid.',
      'I sat all four of them down at six in\nthe morning and I said, there is no money,',
      'and I don\'t know if there will be any\non Friday. And nobody left.',
    ]);
  });

  it('keep to two lines of 42 letters and one to six seconds, lose no word and never lie over each other', () => {
    const random = seeded(41);
    const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
    const vocabulary = ['I', 'the', 'bread', 'because', 'customers', 'and', 'we', 'sold', 'everything', 'extraordinarily', 'a', 'to', 'of', 'morning', 'Friday', 'queue', 'around', 'it', 'nobody', 'internationally'];
    for (let round = 0; round < 40; round++) {
      let [at, speaker] = [random() * 2, 'Maya'];
      const words = Array.from({ length: 1 + Math.floor(random() * 120) }, (): TranscriptWord => {
        const text = pick(vocabulary) + pick(['', '', '', '', '', '', ',', '.', '?']);
        // People need longer for longer words, and stop now and then.
        const [start, end] = [at, at + 0.12 + text.length * 0.045];
        at = end + (random() < 0.12 ? random() * 3 : random() * 0.1);
        const word = { text, start, end, speaker };
        if (/[.?]$/.test(text) && random() < 0.4) speaker = speaker === 'Maya' ? 'Tom' : 'Maya';
        return word;
      });
      const until = at + 0.2;
      const cues = subtitleLines(words, until);
      expect(wordsIn(cues)).toBe(words.map((w) => w.text).join(' '));
      cues.forEach(({ start, end, text }, i) => {
        const lines = text.split('\n');
        expect(lines.length).toBeLessThanOrEqual(2);
        for (const line of lines) expect(line.length).toBeLessThanOrEqual(42);
        if (until > 1) expect(end - start).toBeGreaterThan(0.999);
        expect(end - start).toBeLessThan(6.001);
        if (i) expect(start).toBeGreaterThan(cues[i - 1]!.end);
      });
      expect(cues.at(-1)!.end).toBeLessThanOrEqual(until);
    }
  });

  it('go when the voice has stopped, and stay until the next one when that follows soon', () => {
    const [first, second, third] = subtitleLines(said('That is the worst advice that anybody ever gave me. (0.4) Every single book about it gives you that advice. (4) Nobody follows it.'), 60);
    expect([first!.start, first!.end]).toEqual([0, expect.closeTo(3.4 - 0.08)]);
    expect([second!.start, second!.end]).toEqual([expect.closeTo(3.4), expect.closeTo(6.1 + 0.3)]);
    expect(third!.start).toBeCloseTo(10.1);
  });

  it('give a word that is over at once a whole second, and the last one too', () => {
    const [one, two] = subtitleLines([{ text: 'No.', start: 3, end: 3.2 }, { text: 'Never.', start: 9.7, end: 9.9 }], 10);
    expect([one!.start, one!.end]).toEqual([3, 4]);
    expect([two!.start, two!.end]).toEqual([9, 10]);
  });

  it('never put two people into one line', () => {
    expect(texts(subtitleLines(said('Maya: So how did it start?\nTom: With one loaf of bread and a borrowed oven.'), 60))).toEqual(['So how did it start?', 'With one loaf of bread and a borrowed oven.'.replace(' and', '\nand')]);
    // A quick word and an answer have to share the time there is.
    expect(texts(subtitleLines(said('Maya: Really?\nTom: Yes. (3)', 0.4), 60))).toEqual(['- Really?\n- Yes.']);
  });

  it('let somebody finish who is talked over', () => {
    const long = said('Tom: We went from forty things on the shelf to six and sales doubled');
    const cues = subtitleLines([...long, { text: 'Doubled?', start: 1.5, end: 2, speaker: 'Maya' }], 60);
    expect(cues[0]!.end).toBeCloseTo(long.at(-1)!.end - 0.08);
    expect(cues[1]).toMatchObject({ text: 'Doubled?', speaker: 'Maya', start: expect.closeTo(long.at(-1)!.end) });
  });

  it('write scripts without spaces without any, and count their signs double', () => {
    const words = ['我们', '从', '四十', '种', '产品', '减少', '到', '六', '种,', '九', '个', '星期', '以后', '销售额', '翻了', '一', '倍.'].map((text, i): TranscriptWord => ({ text, start: i * 0.3, end: i * 0.3 + 0.3 }));
    const [cue] = subtitleLines(words, 60);
    expect(cue!.text.replace('\n', '')).toBe('我们从四十种产品减少到六种,九个星期以后销售额翻了一倍.');
    for (const line of cue!.text.split('\n')) expect(line.length).toBeLessThanOrEqual(21);
  });
});

describe('the subtitles of a timeline', () => {
  it('are the same with captions of three words in the picture and without any', () => {
    const e = film(STORY);
    const without = file(e);
    expect(without).toHaveLength(3);
    e.run('add_captions', { maxWords: 3 });
    expect(e.track('captions').clips.length).toBeGreaterThan(12);
    expect(texts(file(e))).toEqual(texts(without));
    file(e).forEach((cue, i) => expect(cue.start).toBeCloseTo(without[i]!.start, 1));
  });

  it('have the words as somebody corrected them, and as the bleep writes them', () => {
    const e = film(STORY);
    e.run('fix_words', { words: [{ assetId: 'ast_wide', index: 12, text: 'employees' }] });
    e.run('bleep_words', { also: ['bank'] });
    const right = STORY.replace('people', 'employees').replace('bank', 'b*nk');
    expect(wordsIn(file(e))).toBe(right);
    e.run('add_captions', { maxWords: 3 });
    expect(wordsIn(file(e))).toBe(right);
  });

  it('are only what can be heard, counted from the beginning of a stretch', () => {
    const e = film(STORY);
    const [cue] = file(e, { start: 5, end: 9 });
    expect(cue!.start).toBeCloseTo(0.1);
    expect(cue!.text).toMatch(/^I sat all four/);
    expect(file(e, { start: 5, end: 9 }).at(-1)!.end).toBeLessThanOrEqual(4);
    expect(hasSubtitles(e.project, e.seq, e.options.transcripts!)).toBe(true);
    e.run('set_track', { trackId: e.track('main').id, muted: true });
    expect(file(e)).toEqual([]);
    expect(hasSubtitles(e.project, e.seq, e.options.transcripts!)).toBe(false);
  });

  it('stay divided the way a subtitle file had them', () => {
    const e = film(STORY);
    const lines = [
      { start: 0.5, end: 2, text: 'Zwei Jahre später hatte ich noch elf Pfund' },
      { start: 2, end: 2.7, text: 'Nein.' },
      { start: 3, end: 10, text: 'auf der Bank, und vier Leute warteten auf ihr Geld, das ich nicht hatte.' },
    ];
    e.run('write_captions', { lines });
    const cues = file(e);
    expect(cues.map((c) => [c.start, c.end].map((s) => Math.round(s * 10) / 10))).toEqual([[0.5, 2], [2, 2.7], [3, 10]]);
    expect(texts(cues)).toEqual([lines[0]!.text, 'Nein.', 'auf der Bank, und vier Leute warteten\nauf ihr Geld, das ich nicht hatte.']);
  });

  it('are nothing where nobody speaks', () => {
    const e = new Editor();
    expect(file(e)).toEqual([]);
    expect(hasSubtitles(e.project, e.seq, {})).toBe(false);
  });
});
