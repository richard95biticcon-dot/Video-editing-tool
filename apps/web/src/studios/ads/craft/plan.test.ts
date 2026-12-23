import { HOOKS } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { angleOfMost, judgePlan, LESSONS, shapesFor } from './plan';

const hooks = (...patterns: (string | null)[]) => patterns.map((patternId, i) => ({ id: `h${i}`, patternId }));

it('has a lesson for every kind of hook', () => {
  for (const family of new Set(HOOKS.map((h) => h.family))) expect(LESSONS[family], family).toBeTruthy();
});

it('warns about tests that cannot be read', () => {
  expect(judgePlan([], 1, 1).title).toBe('No hooks picked');
  expect(judgePlan(hooks('which-one'), 1, 1).tone).toBe('warn');
  expect(judgePlan(hooks('dont-buy-yet', 'stop-the-habit', 'sent-it-back'), 1, 1).title).toBe('All of them open the same way');
  expect(judgePlan(hooks(null, null, null, null, null, null, null), 1, 1).title).toContain('a lot at once');
  expect(judgePlan(hooks('which-one', 'dont-buy-yet'), 2, 1).title).toContain('two things');
});

it('is happy with several kinds of hook on one script', () => {
  expect(judgePlan(hooks('which-one', 'dont-buy-yet', 'price-reveal', null), 1, 1)).toMatchObject({ tone: 'good' });
});

it('puts the vertical master first for the short-video feeds', () => {
  const shapes = shapesFor(['meta', 'tiktok']);
  expect(shapes[0]).toMatchObject({ aspect: '9:16', needed: true });
  expect(shapes[0]!.places).toContain('Reels ads');
  expect(shapesFor(['linkedin'])[0]!.places.length).toBeGreaterThan(0);
});

it('argues what most hooks of a test open, the stronger ones deciding when it is even', () => {
  const hook = (angleId: string | null, points: number) => ({ angleId, points });
  const most = (...hooks: ReturnType<typeof hook>[]) => angleOfMost(hooks, (h) => h.points);
  expect(most(hook('us-vs-them', 95), hook('mechanism', 60), hook('mechanism', 55))).toBe('mechanism');
  expect(most(hook('us-vs-them', 60), hook('mechanism', 80))).toBe('mechanism');
  expect(most(hook(null, 95), hook(null, 90), hook('mechanism', 50))).toBe('mechanism');
  expect(most(hook(null, 95))).toBeNull();
});
