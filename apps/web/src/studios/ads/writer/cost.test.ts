import { makeProject, type AdHook, type Settings } from '@cutroom/core';
import { STRUCTURES } from '@cutroom/core/marketing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useApp } from '../../../state/app';
import { hooksCost, verdictsCost, type HookWish } from './hooks';
import { postsCost } from './post';
import { scriptCost } from './script';

vi.mock('../../../state/project', () => ({ getProject: vi.fn() }));

const project = makeProject('Test', 'ad');
const wish: HookWish = { project, angle: null, awareness: 'problem', count: 8, existing: [] };
const script = (id: string) => scriptCost({ project, angle: null, awareness: 'problem', pace: 2.5, seconds: 30, hooks: [] as AdHook[], structure: STRUCTURES.find((s) => s.id === id)! });
const choose = (claudeModel: string) => useApp.setState({ settings: { claudeModel } as Settings });

afterEach(() => useApp.setState({ settings: null }));

describe('what Claude costs, before it writes', () => {
  it('is nothing when nothing is asked', () => {
    expect([hooksCost([]), verdictsCost([]), postsCost([])]).toEqual([0, 0, 0]);
  });
  it('is a few cents, and less for every angle after the first', () => {
    const [one, two] = [hooksCost([wish]), hooksCost([wish, wish])];
    expect(one).toBeGreaterThan(0.02);
    expect(one).toBeLessThan(0.5);
    expect(two).toBeGreaterThan(one);
    expect(two - one).toBeLessThan(one);
  });
  it('grows with what is wanted', () => {
    expect(hooksCost([{ ...wish, count: 16 }])).toBeGreaterThan(hooksCost([wish]));
    const [short, long] = [...STRUCTURES].sort((a, b) => a.beats.length - b.beats.length).filter((_, i, all) => i === 0 || i === all.length - 1);
    expect(script(long!.id)).toBeGreaterThan(script(short!.id));
  });
  it('follows the model that is chosen', () => {
    choose('claude-opus-5-6');
    const strong = hooksCost([wish]);
    choose('claude-haiku-5-5');
    expect(hooksCost([wish])).toBeLessThan(strong / 2);
  });
});
