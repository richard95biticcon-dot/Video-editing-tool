import { afterEach, expect, it, vi } from 'vitest';
import { cheapest, quietPlace } from './quiet';

afterEach(() => vi.unstubAllGlobals());

const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height });
const placed = (...at: Parameters<typeof box>) => ({ getBoundingClientRect: () => box(...at) });
const stack = { ...placed(0, 0, 340, 60), dataset: {} } as unknown as HTMLElement;

it('puts messages as far to the right as nothing is covered, or where the least is', () => {
  expect(cheapest([0, 0, 0, 0, 0, 0], 3).at).toBe(3);
  // Buttons at the right: just left of them.
  expect(cheapest([0, 0, 0, 0, 10, 10], 3).at).toBe(1);
  expect(cheapest([10, 0, 0, 10, 10, 10], 3)).toEqual({ at: 1, cost: 10 });
  expect(cheapest([4, 1, 1, 5, 9, 9], 3)).toEqual({ at: 0, cost: 6 });
});

it('appears away from where somebody pressed last, and then stays where it is', () => {
  vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 600 });
  vi.stubGlobal('document', { elementFromPoint: () => null, querySelector: () => null });
  const corner = 1000 - 16 - 340;
  expect(quietPlace(stack, null)).toBe(corner);
  expect(quietPlace(stack, null, { x: 200, y: 560 })).toBe(corner);
  expect(quietPlace(stack, null, { x: 900, y: 560 }) + 340).toBeLessThan(900 - 60);
  // High above it, where the message does not reach.
  expect(quietPlace(stack, null, { x: 900, y: 200 })).toBe(corner);
  // Whoever goes to the message presses beside it, and it does not run away.
  expect(quietPlace(stack, corner, { x: 900, y: 560 })).toBe(corner);
});

it('knows the clips of the timeline by where they are, and asks only about what lies on it', () => {
  vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 600 });
  const asked: number[] = [];
  let [chosen, above]: object[][] = [[], []];
  const timeline = { ...placed(0, 400, 1000, 200), dataset: { dense: '180' }, querySelectorAll: () => chosen };
  vi.stubGlobal('document', { elementFromPoint: (x: number) => void asked.push(x), querySelector: () => timeline, querySelectorAll: () => above });
  const corner = 1000 - 16 - 340;
  expect(quietPlace(stack, null)).toBe(corner);
  // The column in front of the clips has buttons.
  expect(Math.max(...asked)).toBeLessThan(180);
  chosen = [placed(800, 500, 100, 60)];
  expect(quietPlace(stack, null) + 340).toBeLessThanOrEqual(800 + 24);
  // A menu that is open there can have buttons anywhere.
  above = [placed(600, 420, 200, 180)];
  asked.length = 0;
  quietPlace(stack, null);
  expect(asked.some((x) => x > 600)).toBe(true);
});
