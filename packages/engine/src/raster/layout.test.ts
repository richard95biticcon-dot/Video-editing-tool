import { describe, expect, it } from 'vitest';
import { breakLines, spaced, tokenize } from './layout';

/** "word" or "[word]" when it is in the accent colour, with "/" where a new line is forced. */
const read = (text: string, uppercase = false) => tokenize(text, uppercase).map((t) => (t.breaks ? '/' : '') + t.pieces.map((p) => (p.accent ? `[${p.text}]` : p.text)).join('')).join(' ');

describe('tokenize', () => {
  it('marks words between asterisks and hides the asterisks', () => {
    expect(read('stop *scrolling* now')).toBe('stop [scrolling] now');
    expect(read('*two words* here')).toBe('[two] [words] here');
    expect(read('un*believ*able!')).toBe('un[believ]able!');
    expect(read('*first\nsecond* third')).toBe('[first] /[second] third');
  });

  it('leaves an asterisk alone when it marks nothing', () => {
    expect(read('5* hotel')).toBe('5* hotel');
    expect(read('*Terms apply')).toBe('*Terms apply');
    expect(read('2 * 3 * 4')).toBe('2 * 3 * 4');
    expect(read('**')).toBe('**');
  });

  it('keeps line breaks, empty lines included', () => {
    expect(read('one\r\ntwo\n\nthree')).toBe('one /two / /three');
    expect(read('  padded   out  ')).toBe('padded out');
  });

  it('sets capitals before it measures', () => {
    expect(read('straße *jetzt*', true)).toBe('STRASSE [JETZT]');
  });

  it('can break scripts that have no spaces, but not before closing punctuation', () => {
    const words = tokenize('朝の時間が変わりました。', false);
    expect(words.length).toBeGreaterThan(2);
    expect(words.every((w) => !w.gap)).toBe(true);
    expect(words[words.length - 1]!.pieces.map((p) => p.text).join('')).not.toBe('。');
    expect([spaced('hello', 'you'), spaced('朝', 'の'), spaced('朝', 'serum')]).toEqual([true, false, true]);
  });
});

describe('breakLines', () => {
  const set = (text: string, max: number) => {
    const words = text.split(' ');
    const starts = breakLines(words.map((w) => w.length), words, words.map((_, i) => (i ? 1 : 0)), max);
    return starts.map((from, i) => words.slice(from, starts[i + 1]).join(' '));
  };

  it('keeps one line while it fits', () => {
    expect(set('made for you', 12)).toEqual(['made for you']);
  });

  it('evens lines out instead of leaving a short word behind', () => {
    expect(set('this changed my whole life ok', 26)).toEqual(['this changed', 'my whole life ok']);
    expect(set('things I wish I knew about skin', 27)).toEqual(['things I wish', 'I knew about skin']);
  });

  it('moves a word like "to" down to the line it belongs with, unless that makes the lines much less even', () => {
    // Breaking after "to" would give 14 and 12 letters, a little more even than 11 and 15.
    expect(set('I went back to a better day', 24)).toEqual(['I went back', 'to a better day']);
    // Here it would be 7 against 23.
    expect(set('look at the difference it makes', 24)).toEqual(['look at the', 'difference it makes']);
  });

  it('never uses more lines than needed and never runs over', () => {
    const lines = set('one simple trick that dermatologists use every single morning before work', 24);
    expect(lines.length).toBe(4);
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(24);
  });

  it('gives a word that is too long a line of its own', () => {
    expect(set('a supercalifragilistic day', 10)).toEqual(['a', 'supercalifragilistic', 'day']);
  });
});
