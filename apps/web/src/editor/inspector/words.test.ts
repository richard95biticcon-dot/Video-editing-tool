import { expect, it } from 'vitest';
import { toggleAccent } from './words';

it('marks the selected words and leaves the spaces around them alone', () => {
  expect(toggleAccent('buy two get one', 3, 8)).toEqual({ text: 'buy *two* get one', from: 4, to: 9 });
});

it('marks the word at the caret when nothing is selected', () => {
  expect(toggleAccent('buy two', 5, 5).text).toBe('buy *two*');
  expect(toggleAccent('buy  two', 4, 4).text).toBe('buy  two');
});

it('takes the marks off again, whether they were selected or not', () => {
  expect(toggleAccent('buy *two* get', 5, 8).text).toBe('buy two get');
  expect(toggleAccent('buy *two* get', 4, 9).text).toBe('buy two get');
  expect(toggleAccent('buy *two* get', 6, 6).text).toBe('buy two get');
});

it('does not nest marks', () => {
  expect(toggleAccent('buy *two* get one', 0, 17).text).toBe('*buy two get one*');
});
