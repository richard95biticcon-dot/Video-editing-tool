import { describe, expect, it } from 'vitest';
import { cutAt, isSilent, LONGEST_PIECE, onTime, RATE, remark, together, withoutLoops, wordsOf, type Heard } from './speech';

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

  it('keeps a word with a hyphen in one piece, and the words of a language without spaces apart', () => {
    const samples = new Float32Array(4 * RATE).fill(0.1);
    const heard = (...texts: string[]) => wordsOf({ start: 10, samples, words: texts.map((text, i) => ({ text, timestamp: [i * 0.4, (i + 1) * 0.4] as [number, number] })) });
    expect(heard(' A', ' T', '-shirt', ' for', ' $1', ',290').map((w) => [w.text, w.start, w.end])).toEqual([['A', 10, 10.4], ['T-shirt', 10.4, 11.2], ['for', 11.2, 11.6], ['$1,290', 11.6, 12.4]]);
    expect(heard('今日', 'は', '寒い').map((w) => w.text)).toEqual(['今日', 'は', '寒い']);
  });

  it('gives every token its own moment, not that of the next one', () => {
    // Three tokens that were given, then: beginning, "ask", "not", "what", end.
    const late = Float32Array.from([0, 0, 0, 0, 2, 4, 5, 5]);
    onTime(late, 3);
    expect([...late]).toEqual([0, 0, 0, 0, 0, 2, 4, 5]);
    onTime(late, 3);
    expect([...late]).toEqual([0, 0, 0, 0, 0, 2, 4, 5]);
  });

  it('takes the pause out of the word it was counted into', () => {
    // The model says: Americans until 2.2, ask from there to 3.8, you until 4.9. Nobody speaks from 2 to 3.3 and from 4.2 to 4.86.
    const [americans, ask, you] = wordsOf(heard([word(' Americans', 1, 2.2), word(' ask', 2.2, 3.8), word(' you', 3.8, 4.9)], tone(5, [[2, 3.3], [4.2, 4.86]])));
    expect(americans!.end - 100).toBeCloseTo(2.08, 1);
    expect(ask!.start - 100).toBeCloseTo(3.25, 1);
    expect(ask!.end - 100).toBeCloseTo(3.8, 1);
    expect(you!.end - 100).toBeCloseTo(4.28, 1);
  });

  it('leaves words alone when music hides the pauses', () => {
    const loud = Float32Array.from(tone(5), (v, i) => (i / RATE > 2 && i / RATE < 3 ? v * 0.5 : v));
    expect(wordsOf(heard([word(' ask', 1.9, 3.8)], loud))[0]).toEqual({ text: 'ask', start: expect.closeTo(101.9, 5), end: expect.closeTo(103.8, 5) });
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

describe('something said to the app', () => {
  const tone = (seconds: number): Float32Array => Float32Array.from({ length: seconds * RATE }, (_, i) => 0.2 * Math.sin(i / 7));
  const listener = (language: string, heard: string[] = []) => ({
    language: async () => language,
    knows: (code: string) => code !== 'gsw',
    words: async (samples: Float32Array, spoken: string) => {
      heard.push(spoken);
      const length = samples.length / RATE;
      return [{ text: ' Cut', timestamp: [0, length / 2] as [number, number] }, { text: ' this.', timestamp: [length / 2, length] as [number, number] }];
    },
  });

  it('is taken for a language the person reads, unless it was long enough to be sure', async () => {
    const heard: string[] = [];
    expect((await remark(tone(2), listener('nn', heard), ['en', 'nl'])).map((w) => w.text)).toEqual(['Cut', 'this.']);
    await remark(tone(2), listener('nl', heard), ['en', 'nl']);
    await remark(tone(8), listener('fr', heard), ['en', 'nl']);
    await remark(tone(2), listener('nl', heard), ['gsw', 'de']);
    await remark(tone(2), listener('nl', heard), ['gsw']);
    expect(heard).toEqual(['en', 'nl', 'fr', 'de', 'nl']);
  });

  it('may be longer than the model hears at once, and nothing when nobody spoke', async () => {
    const words = await remark(tone(70), listener('en'), ['en']);
    expect(words.length).toBeGreaterThanOrEqual(6);
    expect(words.at(-1)!.end).toBeCloseTo(70, 0);
    expect(await remark(new Float32Array(3 * RATE), listener('en'), ['en'])).toEqual([]);
  });
});
