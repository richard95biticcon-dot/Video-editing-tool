import { makeClip } from '@cutroom/core';
import { expect, it } from 'vitest';
import { inReadingOrder, toggleAccent } from './words';

it('puts titles in the order in which they are read', () => {
  const title = (id: string, start: number, y: number) => {
    const clip = makeClip('text', { id, start, duration: 50 });
    return { ...clip, transform: { ...clip.transform, y } };
  };
  const order = (...titles: Parameters<typeof inReadingOrder>[0]) => inReadingOrder(titles).map((c) => c.id).join(' ');
  expect(order(title('button', 0, 0.2), title('small', 5, 0), title('name', 10, -0.2))).toBe('name small button');
  expect(order(title('third', 90, -0.4), title('first', 0, 0.3), title('second', 40, 0))).toBe('first second third');
});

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
