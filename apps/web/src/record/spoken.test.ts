import { expect, it } from 'vitest';
import { onlyQuiet, spokenPart } from './spoken';

it('leaves out the quiet before the first and after the last word, but not the pauses between', () => {
  expect(spokenPart(8, [[0, 1.2], [3, 3.6], [6.5, 8]])).toEqual({ start: 1.08, end: 6.7 });
});
it('leaves out the clicks that started and stopped it as well', () => {
  expect(spokenPart(8, [[0.15, 1.2], [6.5, 7.85]])).toEqual({ start: 1.08, end: 6.7 });
  // A short word after a breath is no click.
  expect(spokenPart(8, [[0, 1.2], [7.4, 7.75]])).toEqual({ start: 1.08, end: 8 });
});
it('keeps a take that begins and ends with words', () => {
  expect(spokenPart(5, [[2, 2.5]])).toEqual({ start: 0, end: 5 });
});
it('never reaches beyond the file', () => {
  expect(spokenPart(3, [[0, 0.05], [2.95, 3]])).toEqual({ start: 0, end: 3 });
});
it('keeps all of a take without a voice', () => {
  expect(spokenPart(4, [[0, 4]])).toEqual({ start: 0, end: 4 });
  expect(spokenPart(4, [[0, 1.9], [2.1, 4]])).toEqual({ start: 0, end: 4 });
});
it('knows a take in which nobody says anything', () => {
  expect(onlyQuiet(4, [[0, 4]])).toBe(true);
  // The click of the mouse at the end is no word.
  expect(onlyQuiet(4, [[0, 3.8]])).toBe(true);
  expect(onlyQuiet(4, [[0, 1], [2, 4]])).toBe(false);
  expect(onlyQuiet(4, [])).toBe(false);
  expect(onlyQuiet(4)).toBe(false);
});
