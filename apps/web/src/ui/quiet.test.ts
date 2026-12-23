import { expect, it } from 'vitest';
import { cheapest } from './quiet';

it('puts messages as far to the right as nothing is covered, or where the least is', () => {
  expect(cheapest([0, 0, 0, 0, 0, 0], 3).at).toBe(3);
  // Buttons at the right: just left of them.
  expect(cheapest([0, 0, 0, 0, 10, 10], 3).at).toBe(1);
  expect(cheapest([10, 0, 0, 10, 10, 10], 3)).toEqual({ at: 1, cost: 10 });
  expect(cheapest([4, 1, 1, 5, 9, 9], 3)).toEqual({ at: 0, cost: 6 });
});
