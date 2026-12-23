import { expect, it } from 'vitest';
import { chooseStrong } from './strong';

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
