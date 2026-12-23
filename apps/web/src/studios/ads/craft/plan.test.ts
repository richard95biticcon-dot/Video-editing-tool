import { makeProject, type Project } from '@cutroom/core';
import { HOOKS } from '@cutroom/core/marketing';
import { expect, it } from 'vitest';
import { angleOfMost, judgePlan, leadingShape, LESSONS, shapesFor, shapesOf } from './plan';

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

it('makes pictures in the tallest shape that is ticked, or that is built', () => {
  const ads = (aspects?: string[], built: string[] = []) => {
    const project = makeProject('Ads', 'ad');
    const variants = built.map((aspect, i) => ({ id: `v${i}`, sequenceId: aspect === '2:3' ? 'deleted' : project.activeSequenceId, aspect, angleId: null, hookId: null, scriptId: null, name: '' }));
    return { ...project, ad: { ...project.ad, ...(aspects && { aspects }), variants } } as unknown as Project;
  };
  expect(leadingShape(ads())).toBe('9:16');
  expect(leadingShape(ads(['16:9']))).toBe('16:9');
  expect(leadingShape(ads(Object.freeze(['16:9', '1:1', '4:5']) as string[]))).toBe('4:5');
  expect(leadingShape(ads([]))).toBe('9:16');
  expect(shapesOf(ads(undefined, ['16:9', '2:3', '1:1', '16:9']))).toEqual(['16:9', '1:1']);
});

it('argues what most hooks of a test open, the stronger ones deciding when it is even', () => {
  const hook = (angleId: string | null, points: number) => ({ angleId, points });
  const most = (...hooks: ReturnType<typeof hook>[]) => angleOfMost(hooks, (h) => h.points);
  expect(most(hook('us-vs-them', 95), hook('mechanism', 60), hook('mechanism', 55))).toBe('mechanism');
  expect(most(hook('us-vs-them', 60), hook('mechanism', 80))).toBe('mechanism');
  expect(most(hook(null, 95), hook(null, 90), hook('mechanism', 50))).toBe('mechanism');
  expect(most(hook(null, 95))).toBeNull();
});
