import { describe, expect, it } from 'vitest';
import { lineAt, linesOf, offsetAt, secondsToSay, startsOf, step } from './prompt';

describe('the lines of a prompter', () => {
  it('begin with every sentence and every line break', () => {
    expect(linesOf('Your pan is lying to you. Eggs slide off!\nWant proof?  "Watch this." 30 days, no stick.')).toEqual(['Your pan is lying to you.', 'Eggs slide off!', 'Want proof?', '"Watch this."', '30 days, no stick.']);
  });
  it('do not break prices, abbreviations or short titles', () => {
    expect(linesOf('It costs $49.99 today. Ask Dr. Lee about it, e.g. on a call.')).toEqual(['It costs $49.99 today.', 'Ask Dr. Lee about it, e.g. on a call.']);
  });
  it('keep the letters of any language', () => {
    expect(linesOf('Das ist neu. Äpfel kleben nicht. ¿Quieres verlo? ¡Mira!')).toEqual(['Das ist neu.', 'Äpfel kleben nicht.', '¿Quieres verlo?', '¡Mira!']);
  });
  it('are found where a language leaves no space between sentences', () => {
    expect(linesOf('这口锅不粘。三年了！「真的吗？」是的。')).toEqual(['这口锅不粘。', '三年了！', '「真的吗？」', '是的。']);
    expect(startsOf(['这口锅真的不粘。', '…'])).toEqual([0, 4, 5]);
  });
  it('are none for an empty text', () => {
    expect(linesOf(' \n ')).toEqual([]);
    expect(offsetAt(startsOf([]), [0], 5)).toBe(0);
  });
});

describe('the movement of a prompter', () => {
  const starts = startsOf(['one two three four', 'five six', 'seven eight nine ten']);
  const tops = [0, 80, 120, 200];
  it('counts words', () => {
    expect(starts).toEqual([0, 4, 6, 10]);
    expect([0, 3.9, 4, 5, 6, 99].map((read) => lineAt(starts, read))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('is slower where a line has more words for the same height', () => {
    expect([0, 2, 4, 5, 6, 8, 10].map((read) => offsetAt(starts, tops, read))).toEqual([0, 40, 80, 100, 120, 160, 200]);
  });
  it('stays at the end', () => {
    expect(offsetAt(starts, tops, 50)).toBe(200);
  });
  it('goes line by line, and back to the beginning of a line first', () => {
    expect(step(starts, 0, 1)).toBe(4);
    expect(step(starts, 9, 1)).toBe(10);
    expect(step(starts, 9, -1)).toBe(6);
    expect(step(starts, 6, -1)).toBe(4);
    expect(step(starts, 0, -1)).toBe(0);
  });
  it('knows how long the text takes', () => {
    expect(secondsToSay('one two three four five', 150)).toBe(2);
  });
});
