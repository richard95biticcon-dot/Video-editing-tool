import type { TranscriptWord } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { estimateWords, nameSpeakers, splitWords, spokenText, withPunctuation, withoutDirections, wordsFromAlignment } from './words';

/** Ten characters a second. */
const aligned = (text: string) => {
  const characters = [...text];
  return { characters, character_start_times_seconds: characters.map((_, i) => i / 10), character_end_times_seconds: characters.map((_, i) => (i + 1) / 10) };
};
const texts = (words: TranscriptWord[]) => words.map((w) => w.text);
const inOrder = (words: TranscriptWord[]) => words.every((w, i) => w.end >= w.start && (i === 0 || w.start >= words[i - 1]!.end - 1e-9));

describe('the words of a script', () => {
  it('are what is spoken, without directions', () => {
    expect(spokenText('[whispers] Stop  scrolling. <break time="1s"/> Look <#0.4#> here.')).toBe('Stop scrolling. Look here.');
    expect(withoutDirections('[excited] Buy one, [laughs] get one.')).toBe('Buy one, get one.');
    // A price is not a direction.
    expect(spokenText('Under 5 < 6 dollars')).toBe('Under 5 < 6 dollars');
  });

  it.each([
    ['It costs $4.99 – today only!', ['It', 'costs', '$4.99 –', 'today', 'only!']],
    ['Wait ... what?', ['Wait ...', 'what?']],
    ['“Really?” she said.', ['“Really?”', 'she', 'said.']],
    ['这个锅很轻。', ['这个', '锅', '很', '轻。']],
    ['', []],
  ])('are split as a caption needs them: %s', (text, words) => expect(splitWords(text)).toEqual(words));
});

describe('character times', () => {
  it('become word times', () => {
    expect(wordsFromAlignment(aligned('This pan, right?'))).toEqual([
      { text: 'This', start: 0, end: 0.4 },
      { text: 'pan,', start: 0.5, end: 0.9 },
      { text: 'right?', start: 1, end: 1.6 },
    ]);
  });

  it('leave directions out, but not a bracket that never closes', () => {
    expect(wordsFromAlignment(aligned('[laughs] Hi [soft]there'))).toMatchObject([{ text: 'Hi', start: 0.9 }, { text: 'there', start: 1.8 }]);
    expect(texts(wordsFromAlignment(aligned('see [this')))).toEqual(['see', '[this']);
  });

  it('keep a free-standing dash with the word before it', () => expect(texts(wordsFromAlignment(aligned('Light – and strong')))).toEqual(['Light –', 'and', 'strong']));

  it('are split into words where the language writes none', () => {
    const words = wordsFromAlignment(aligned('这个锅很轻。'));
    expect(texts(words)).toEqual(['这个', '锅', '很', '轻。']);
    expect(words[0]).toMatchObject({ start: 0, end: 0.2 });
    expect(words[3]).toMatchObject({ start: 0.4, end: 0.6 });
  });

  it('survive holes and empty answers', () => {
    expect(wordsFromAlignment({ characters: [], character_start_times_seconds: [], character_end_times_seconds: [] })).toEqual([]);
    expect(wordsFromAlignment({ characters: ['a', 'b'], character_start_times_seconds: [1], character_end_times_seconds: [] })).toEqual([{ text: 'ab', start: 1, end: 1 }]);
  });
});

it('puts the punctuation of a text back onto bare words', () => {
  const words = ['this', 'pan', 'costs', '4.99', 'right', 'yes'].map((text, i) => ({ text, start: i, end: i + 1 }));
  expect(texts(withPunctuation('This pan costs $4.99, right? “Yes!”', words))).toEqual(['This', 'pan', 'costs', '4.99,', 'right?', '“Yes!”']);
  // A word that is not in the text stays as it was heard, and does not carry the others away.
  expect(texts(withPunctuation('One, two.', ['one', 'um', 'two'].map((text, i) => ({ text, start: i, end: i + 1 }))))).toEqual(['One,', 'um', 'two.']);
});

it('names speakers in the order they speak, and not at all when there is only one', () => {
  const say = (speaker: string, text: string) => ({ text, start: 0, end: 1, speaker });
  expect(nameSpeakers([say('b7', 'Hi'), say('a1', 'Hello'), say('b7', 'So')]).map((w) => w.speaker)).toEqual(['Speaker 1', 'Speaker 2', 'Speaker 1']);
  expect(nameSpeakers([say('x', 'Hi')])).toEqual([{ text: 'Hi', start: 0, end: 1 }]);
});

describe('estimated times', () => {
  const script = 'Stop scrolling. This pan weighs half as much, and it never sticks. Want one?';

  it('fill the recording from the first sound to the last', () => {
    const words = estimateWords(script, 6, [[0, 0.3], [5.6, 6]]);
    expect(texts(words)).toEqual(splitWords(script));
    expect(words[0]!.start).toBeCloseTo(0.3);
    expect(words.at(-1)!.end).toBeCloseTo(5.6);
    expect(inOrder(words)).toBe(true);
  });

  it('put the pauses that were measured where the sentences end', () => {
    const words = estimateWords(script, 6, [[0, 0.2], [1.1, 1.6], [4.5, 5], [5.8, 6]]);
    expect(words[1]).toMatchObject({ text: 'scrolling.', end: 1.1 });
    expect(words[2]).toMatchObject({ text: 'This', start: 1.6 });
    expect(words.find((w) => w.text === 'sticks.')).toMatchObject({ end: 4.5 });
    expect(words.find((w) => w.text === 'Want')).toMatchObject({ start: 5 });
  });

  it('do not take a breath in the middle of a sentence for its end', () => {
    const words = estimateWords('One two three four five six seven eight. Nine ten.', 5, [[1.9, 2.1], [3.9, 4.3]]);
    expect(words[7]).toMatchObject({ text: 'eight.', end: 3.9 });
    expect(words[8]).toMatchObject({ text: 'Nine', start: 4.3 });
  });

  it('give long words more time than short ones', () => {
    const [a, b] = estimateWords('a extraordinarily', 2);
    expect(b!.end - b!.start).toBeGreaterThan(3 * (a!.end - a!.start));
  });

  it('are nothing without words or without a recording', () => {
    expect(estimateWords('[sigh]', 3)).toEqual([]);
    expect(estimateWords('Hello', 0)).toEqual([]);
  });

  it('stay quick for an hour of text with many pauses', () => {
    const long = `${script} `.repeat(600);
    const silences = Array.from({ length: 1800 }, (_, i): [number, number] => [i * 2 + 1.7, i * 2 + 2]);
    const from = performance.now();
    expect(inOrder(estimateWords(long, 3600, silences))).toBe(true);
    expect(performance.now() - from).toBeLessThan(3000);
  });
});
