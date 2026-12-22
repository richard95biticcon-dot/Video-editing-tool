import { describe, expect, it } from 'vitest';
import { cutAt, isSilent, LONGEST_PIECE, RATE, together, withoutLoops, wordsOf, type Heard } from './speech';

const tone = (seconds: number, quiet: [number, number][] = []) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => (quiet.some(([from, to]) => i / RATE >= from && i / RATE < to) ? 0.0005 : 0.2) * Math.sin(i / 7));
const word = (text: string, from: number, to: number | null): Heard['words'][number] => ({ text, timestamp: [from, to] });
const text = (words: { text: string }[]) => words.map((w) => w.text).join(' ');

describe('splitting', () => {
  it('cuts in the middle of a pause, the later one of two', () => {
    const at = cutAt(tone(LONGEST_PIECE, [[16, 16.6], [24, 24.5]])) / RATE;
    expect(at).toBeGreaterThan(24.05);
    expect(at).toBeLessThan(24.45);
  });

  it('still cuts when nobody pauses', () => {
    expect(cutAt(tone(LONGEST_PIECE)) / RATE).toBeGreaterThan(15);
  });

  it('knows silence from speech', () => {
    expect(isSilent(tone(3, [[0, 3]]))).toBe(true);
    expect(isSilent(tone(3, [[0, 2.8]]))).toBe(false);
  });
});

describe('putting together', () => {
  const heard = (words: Heard['words'], samples = tone(5)): Heard => ({ start: 100, samples, words });

  it('gives absolute times, keeps the order and joins loose punctuation', () => {
    const words = wordsOf(heard([word(' Hello', 0.2, 0.6), word(',', 0.6, 0.6), word(' world', 0.5, 1), word(' again', 1.1, null)]));
    expect(words).toEqual([{ text: 'Hello,', start: 100.2, end: 100.6 }, { text: 'world', start: 100.6, end: 101 }, { text: 'again', start: 101.1, end: 101.4 }].map((w) => ({ ...w, start: expect.closeTo(w.start, 5), end: expect.closeTo(w.end, 5) })));
  });

  it('drops what a model invents on noise, but keeps a real thank you', () => {
    const invented = [word(' Thank', 0, 1), word(' you.', 1, 2)];
    expect(wordsOf(heard(invented, tone(5, [[0, 4.8]])))).toEqual([]);
    expect(text(wordsOf(heard(invented)))).toBe('Thank you.');
    expect(wordsOf(heard([word(' [Music]', 0, 3)]))).toEqual([]);
  });

  it('keeps a loop once and leaves normal repetition alone', () => {
    const say = (sentence: string) => sentence.split(' ').map((t, i) => ({ text: t, start: i, end: i + 1 }));
    expect(text(withoutLoops(say('so I said so I said so I said so I said yes')))).toBe('so I said yes');
    expect(text(withoutLoops(say('no no no that is very very good')))).toBe('no no no that is very very good');
  });

  it('never lets words of two pieces overlap', () => {
    const words = together([[{ text: 'one', start: 1, end: 2.2 }], [{ text: 'two', start: 2, end: 3 }, { text: 'three', start: 3, end: 3.5 }]]);
    expect(words.every((w, i) => i === 0 || w.start >= words[i - 1]!.end)).toBe(true);
    expect(text(words)).toBe('one two three');
  });
});
