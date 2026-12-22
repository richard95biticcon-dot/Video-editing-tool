import type { TranscriptWord } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { cutUp, join } from './transcribe';

describe('a long recording', () => {
  it('is cut into pieces that overlap and cover everything', () => {
    expect(cutUp(100, 200)).toEqual([{ from: 0, to: 100 }]);
    expect(cutUp(100)).toEqual([{ from: 0, to: 100 }]);
    for (const [duration, longest] of [[201, 200], [1000, 200], [385, 200], [386, 200], [36_000, 1400]] as const) {
      const pieces = cutUp(duration, longest);
      expect(pieces[0]!.from).toBe(0);
      expect(pieces.at(-1)!.to).toBe(duration);
      for (const [i, { from, to }] of pieces.entries()) {
        expect(to - from).toBeLessThanOrEqual(longest);
        if (i) expect(pieces[i - 1]!.to - from).toBe(15);
      }
    }
  });

  /** Two people talking in turns of eight words, with a pause between the turns. */
  const talk: TranscriptWord[] = Array.from({ length: 400 }, (_, i) => {
    const start = i * 0.5 + Math.floor(i / 8) * 0.8;
    return { text: `word${i}`, start, end: start + 0.4, speaker: Math.floor(i / 8) % 2 ? 'Ben' : 'Ana' };
  });
  const duration = talk.at(-1)!.end;
  /** What a vendor hears of one piece: times from its start, speakers numbered from one, words at the edges cut. */
  const hear = ({ from, to }: { from: number; to: number }, late = 0) => {
    const words = talk.filter((w) => w.start >= from && w.end <= to);
    const labels = [...new Set(words.map((w) => w.speaker))];
    return { language: 'en', words: words.map((w) => ({ text: w.text, start: w.start - from + late, end: w.end - from + late, speaker: `Speaker ${labels.indexOf(w.speaker) + 1}` })) };
  };

  it('is put together without a gap, a repeat or a mix-up of who speaks', () => {
    const pieces = cutUp(duration, 60);
    expect(pieces.length).toBeGreaterThan(3);
    const { words, language } = join(pieces.map((p, i) => hear(p, i * 0.05)), pieces);
    expect(language).toBe('en');
    expect(words.map((w) => w.text)).toEqual(talk.map((w) => w.text));
    expect(words.map((w) => w.speaker)).toEqual(talk.map((w) => (w.speaker === 'Ana' ? 'Speaker 1' : 'Speaker 2')));
    words.forEach((w, i) => expect(Math.abs(w.start - talk[i]!.start)).toBeLessThan(0.3));
  });

  it('gives somebody who joins later a number of their own', () => {
    const pieces = [{ from: 0, to: 20 }, { from: 5, to: 25 }];
    const say = (text: string, start: number, speaker: string) => ({ text, start, end: start + 0.4, speaker });
    const joined = join([{ language: 'en', words: [say('hello', 1, 'Speaker 1'), say('there', 7, 'Speaker 2')] }, { language: 'en', words: [say('there', 2.1, 'Speaker 1'), say('new', 18, 'Speaker 2')] }], pieces);
    expect(joined.words.map((w) => [w.text, w.speaker])).toEqual([['hello', 'Speaker 1'], ['there', 'Speaker 2'], ['new', 'Speaker 3']]);
  });

  it('names nobody when there is only one voice', () => {
    const { words } = join([{ language: 'de', words: [{ text: 'Hallo', start: 0, end: 1 }] }], [{ from: 0, to: 2 }]);
    expect(words).toEqual([{ text: 'Hallo', start: 0, end: 1 }]);
  });

  it('takes the language from the first piece with speech in it', () => expect(join([{ language: 'und', words: [] }, { language: 'fr', words: [{ text: 'Oui', start: 16, end: 17 }] }], [{ from: 0, to: 60 }, { from: 45, to: 100 }]).language).toBe('fr'));
});
