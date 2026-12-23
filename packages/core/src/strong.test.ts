import { expect, it } from 'vitest';
import { chooseNumbers, chooseStrong } from './strong';

const captions = (...lines: string[]) => lines.map((line) => line.split(' ').map((text) => ({ text })));
const picked = (lines: ReturnType<typeof captions>, every: number, names?: string[]) => chooseStrong(lines, every, names).map((at, i) => at?.map((n) => lines[i]![n]!.text).join(' ') ?? null);

it('picks out numbers with what they count, prices and names before anything else', () => {
  const lines = captions('We tested 40 percent', 'of all the pans', 'for only $29.', 'Nobody told me', 'It lasts ten years', 'and Halden is free');
  expect(picked(lines, 1, ['Halden Pan'])).toEqual(['40 percent', null, '$29.', 'Nobody', 'ten years', 'Halden']);
  // The strongest ones win where they are close together.
  expect(picked(lines, 3)).toEqual([null, null, '$29.', null, null, 'free']);
});

it('leaves alone what stands out already, what is bleeped, and a word that was just shown', () => {
  const lines = captions('Stop it', 'right there', 'Stop it', 'now then', 'free');
  Object.assign(lines[4]![0]!, { bleep: true });
  expect(picked(lines, 2)).toEqual(['Stop', null, null, 'now', null]);
  Object.assign(lines[0]![1]!, { emphasis: true });
  expect(picked(lines, 2)).toEqual([null, null, 'Stop', null, null]);
});

it('finds every number, also in words, with what it counts in the next caption', () => {
  const numbers = (...lines: string[]) => { const said = captions(...lines); return chooseNumbers(said).map((at, i) => at?.map((n) => said[i]![n]!.text).join(' ') ?? null); };
  expect(numbers('an eighty-four', 'thousand pound question', 'because everyone', 'pays $29, always', 'from 5 to', 'ten minutes in 2019.')).toEqual(['eighty-four', 'thousand pound', null, '$29,', '5', 'ten minutes 2019.']);
  expect(numbers('two hundred and', 'fifty people', 'three point five percent', 'one of us', 'one hundred times')).toEqual(['two hundred and', 'fifty people', 'three point five percent', null, 'one hundred times']);
  // After the end of a sentence nothing is counted any more.
  expect(numbers('We sold 40.', 'Days went by')).toEqual(['40.', null]);
  expect(picked(captions('That was eighteen', 'eighty-four times'), 1)).toEqual(['eighteen', 'eighty-four times']);
});
