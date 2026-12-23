import { describe, expect, it } from 'vitest';
import { goWithPicture, pageWords, type CaptionPage } from './captions';
import type { TranscriptWord } from './types';

/** Words that follow each other without a pause, a third of a second each. */
const says = (speaker: string, from: number, text: string, step = 0.33): TranscriptWord[] =>
  text.split(' ').map((word, i) => ({ text: word, start: from + i * step, end: from + (i + 0.95) * step, speaker }));
const mixed = (...all: TranscriptWord[][]): TranscriptWord[] => all.flat().sort((a, b) => a.start - b.start);
const shown = (pages: CaptionPage[]) => pages.map((p) => `${p.words[0]!.speaker}: ${p.words.map((w) => w.text).join(' ')}`);
const long = (pages: CaptionPage[]) => Math.min(...pages.map((p) => p.end - p.start));

describe('captions of people who talk at once', () => {
  it('keep a remark apart from the sentence it falls into', () => {
    const pages = pageWords(mixed(says('Ann', 0, 'so we cut the pauses out and that was it'), says('Ben', 1.1, 'yeah')), { maxWords: 3 });
    expect(shown(pages)).toEqual(['Ann: so we cut', 'Ann: the pauses out', 'Ben: yeah', 'Ann: and that was', 'Ann: it']);
    // The remark waits until what it falls into can be read, stays for half a second, and after that everything is on time again.
    expect(pages[2]!.start).toBeGreaterThan(1.5);
    expect(long(pages.slice(0, -1))).toBeGreaterThanOrEqual(0.49);
    expect(pages[4]!.start - pages[4]!.words[0]!.start).toBeLessThan(0.2);
  });

  it('do not break up when one begins before the other has finished', () => {
    const pages = pageWords(mixed(says('Ann', 0, 'what do you think of it?'), says('Ben', 1.7, 'well I would not')), { maxWords: 6 });
    expect(shown(pages)).toEqual(['Ann: what do you think of it?', 'Ben: well I would not']);
    expect(pages[1]!.start).toBeCloseTo(0.33 * 5.95, 1);
    expect(pages[0]!.end).toBe(pages[1]!.start);
  });

  it('take turns while both go on, and never fall far behind', () => {
    const chat = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen';
    for (const maxWords of [1, 3, 5]) {
      const pages = pageWords(mixed(says('Ann', 0, chat), says('Ben', 0.2, chat), says('Ann', 9, chat)), { maxWords });
      const late = pages.map((p) => p.start - p.words[0]!.start);
      expect(Math.max(...late)).toBeLessThanOrEqual(1.2);
      expect(late[late.length - 1]).toBeLessThan(0.05);
      expect(long(pages)).toBeGreaterThan(maxWords > 1 ? 0.45 : 0.14);
      for (let i = 1; i < pages.length; i++) expect(pages[i]!.start).toBeGreaterThanOrEqual(pages[i - 1]!.end - 1e-9);
      expect(pages.flatMap((p) => p.words)).toHaveLength(54);
    }
  });

  it('stay as they are when nobody interrupts', () => {
    const quick = mixed(says('Ann', 0, 'really'), says('Ben', 0.35, 'yes'), says('Ann', 0.7, 'wow'));
    expect(shown(pageWords(quick, { maxWords: 4 }))).toEqual(['Ann: really', 'Ben: yes', 'Ann: wow']);
    expect(pageWords(quick, { maxWords: 4 }).map((p) => p.start)).toEqual([0, 0.35, 0.7]);
    const alone = says('Ann', 0, 'only one person speaks here');
    expect(pageWords(alone, { maxWords: 1 }).map((p) => p.start)).toEqual(alone.map((w) => w.start));
  });
});

describe('captions beside a cut', () => {
  const times = (words: TranscriptWord[], cuts: number[]) => {
    const pages = pageWords(words, { maxWords: 3 });
    goWithPicture(pages, cuts);
    return pages.map((p) => [p.start, p.end].map((t) => Math.round(t * 100) / 100));
  };

  it('end with the picture instead of hanging over the next one, and come with the new one', () => {
    // Tom ends at 0.95, the camera shows Maya from 1.0, and she begins at 1.1.
    const talk = [...says('Tom', 0, 'eighteen hour weeks'), ...says('Maya', 1.1, 'were you tired?')];
    expect(times(talk, [])).toEqual([[0, 1.1], [1.1, 2.42]]);
    expect(times(talk, [1])).toEqual([[0, 1], [1, 2.42]]);
  });

  it('go on when the words do, and stay long enough to be read', () => {
    const talk = says('Tom', 0, 'eighteen hour weeks');
    expect(times(talk, [0.7])).toEqual([[0, 1.32]]);
    // The end of a word is never exact.
    expect(times(talk, [0.95])).toEqual([[0, 0.95]]);
    // "No." is said in a moment.
    expect(times([{ text: 'No.', start: 4, end: 4.1, speaker: 'Tom' }], [4.12])).toEqual([[4, 4.45]]);
    expect(times([{ text: 'No.', start: 4, end: 4.1, speaker: 'Tom' }], [4.12, 4.35])).toEqual([[4, 4.35]]);
  });

  it('never begin before the one before has ended', () => {
    const talk = [...says('Tom', 0, 'eighteen hour weeks'), ...says('Tom', 1.05, 'on my feet')];
    const [first, second] = times(talk, [0.9]);
    expect(first![1]).toBeLessThanOrEqual(second![0]!);
    expect(second![0]).toBeCloseTo(1.05);
  });
});
