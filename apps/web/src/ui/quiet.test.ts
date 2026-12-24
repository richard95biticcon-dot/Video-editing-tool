import { afterEach, expect, it, vi } from 'vitest';
import { cheapest, quietPlace } from './quiet';

afterEach(() => vi.unstubAllGlobals());

it('puts messages as far to the right as nothing is covered, or where the least is', () => {
  expect(cheapest([0, 0, 0, 0, 0, 0], 3).at).toBe(3);
  // Buttons at the right: just left of them.
  expect(cheapest([0, 0, 0, 0, 10, 10], 3).at).toBe(1);
  expect(cheapest([10, 0, 0, 10, 10, 10], 3)).toEqual({ at: 1, cost: 10 });
  expect(cheapest([4, 1, 1, 5, 9, 9], 3)).toEqual({ at: 0, cost: 6 });
});

it('appears away from where somebody pressed last, and then stays where it is', () => {
  vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 600 });
  vi.stubGlobal('document', { elementsFromPoint: () => [] });
  const stack = { getBoundingClientRect: () => ({ width: 340, height: 60 }), contains: () => false } as unknown as HTMLElement;
  const corner = 1000 - 16 - 340;
  expect(quietPlace(stack, null)).toBe(corner);
  expect(quietPlace(stack, null, { x: 200, y: 560 })).toBe(corner);
  expect(quietPlace(stack, null, { x: 900, y: 560 }) + 340).toBeLessThan(900 - 60);
  // High above it, where the message does not reach.
  expect(quietPlace(stack, null, { x: 900, y: 200 })).toBe(corner);
  // Whoever goes to the message presses beside it, and it does not run away.
  expect(quietPlace(stack, corner, { x: 900, y: 560 })).toBe(corner);
});
