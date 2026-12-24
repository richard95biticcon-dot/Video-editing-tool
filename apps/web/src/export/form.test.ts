import { beforeEach, describe, expect, it, vi } from 'vitest';
import { presetOf } from './presets';

// Just enough of a browser for the parts that listen to the window when they are loaded.
vi.hoisted(() => Object.assign(globalThis, {
  window: globalThis, innerWidth: 1440, innerHeight: 900, addEventListener() {}, requestAnimationFrame: (run: () => void) => run(), FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } },
  location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
}));
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { changedFrom, keepPattern, patternFor, pickPreset, useChoice } = await import('./form');

const change = (changes: object) => useChoice.setState((s) => ({ changes: { ...s.changes, ...changes } }));
const now = () => [useChoice.getState().preset, useChoice.getState().changes];

beforeEach(() => useChoice.setState({ preset: 'post', changes: {}, left: {}, pattern: null, patterns: {} }));

it('keeps the names that a client wants with their project', () => {
  const names = (projectId: string) => patternFor(useChoice.getState(), projectId);
  keepPattern('brisk', 'BRSK_JAN_{sequence}_v1');
  expect([names('brisk'), names('acme')]).toEqual(['BRSK_JAN_{sequence}_v1', null]);
  // One without words of its own is a habit, and follows into the next project, but not into one that has its own.
  keepPattern('acme', '{date}_{sequence}');
  expect([names('brisk'), names('acme'), names('new')]).toEqual(['BRSK_JAN_{sequence}_v1', '{date}_{sequence}', '{date}_{sequence}']);
  keepPattern('brisk', null);
  expect(names('brisk')).toBeNull();
  // What was remembered for all of them before.
  useChoice.setState({ pattern: 'BRSK_JAN_{sequence}_v1', patterns: {} });
  expect(names('acme')).toBeNull();
});

describe('what was changed from a preset', () => {
  it('is there again after another one was used', () => {
    change({ side: 360 });
    pickPreset('sound');
    expect(now()).toEqual(['sound', {}]);
    change({ format: 'wav' });
    pickPreset('post');
    expect(now()).toEqual(['post', { side: 360 }]);
    pickPreset('sound');
    expect(now()).toEqual(['sound', { format: 'wav' }]);
  });

  it('stays when the one in use is clicked, which is also the way back from another page', () => {
    change({ side: 720 });
    pickPreset('post');
    expect(now()).toEqual(['post', { side: 720 }]);
  });

  it('is only a change when it differs from what the preset says', () => {
    const post = presetOf('post');
    expect([changedFrom(post, {}), changedFrom(post, { side: 360 }), changedFrom(post, { side: post.settings.side }), changedFrom(post, { side: undefined } as never)]).toEqual([false, true, false, false]);
    expect(changedFrom(presetOf('draft'), { side: 540 })).toBe(false);
  });
});
