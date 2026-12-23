import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../../state/app');
const { getSequence, run, undo, useProjectStore } = await import('../../state/project');
const { swapEverywhere } = await import('./remake');
const { hasClicks } = await import('./Points');

const mug = makeAsset({ id: 'mug', kind: 'video', name: 'mug.mp4', duration: 20, width: 1280, height: 720, fps: 30, status: 'ready' });
const cut = (id: string, params: Record<string, unknown>) =>
  makeAsset({ id, kind: 'video', name: 'mug, cut out', duration: 20, width: 1280, height: 720, fps: 30, status: 'ready', hasAlpha: true, ai: { provider: 'local', model: 'local/thing-matte', capability: 'remove-video-background', params, sourceAssetIds: ['mug'] } });
const first = cut('first', { from: 1.5, to: 9.5, points: '2.5: 0.5,0.4' });
const second = cut('second', { from: 1.5, to: 9.5, points: '2.5: 0.5,0.4 | 7: 0.6,0.5' });

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { mug, first, second } }), history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({ jobs: {}, toasts: [] });
  for (const [at, from, to] of [[0, 2, 4], [2, 6, 9], [5, 12, 14]]) run('add_clip', { assetId: 'mug', at: at!, from: from!, to: to! });
});
const shown = () => getSequence().tracks.flatMap((t) => t.clips.map((c) => [c.assetId, c.sourceIn]));
const all = () => ({ from: 1.5, to: 9.5, fps: 30, on: getSequence().id });

describe('a cut-out of a recording', () => {
  it('goes into every clip that lies in the part that was cut out, as one step', () => {
    swapEverywhere(all(), mug, first);
    expect(shown()).toEqual([['first', 2], ['first', 6], ['mug', 12]]);
    expect(useApp.getState().toasts.at(-1)).toMatchObject({ title: '"mug, cut out" is in 2 clips now.' });
    undo();
    expect(shown()).toEqual([['mug', 2], ['mug', 6], ['mug', 12]]);
  });

  it('is put back everywhere with one press', () => {
    swapEverywhere(all(), mug, first);
    useApp.getState().toasts.at(-1)!.action!.run();
    expect(shown().map(([id]) => id)).toEqual(['mug', 'mug', 'mug']);
  });

  it('gives way to a corrected one, and stays with the clips as a take', () => {
    swapEverywhere(all(), mug, first);
    swapEverywhere(all(), first, second);
    expect(shown()).toEqual([['second', 2], ['second', 6], ['mug', 12]]);
    expect(getSequence().tracks.flatMap((t) => t.clips)[0]!.takes!.map((t) => t.assetId)).toEqual(['mug', 'first', 'second']);
  });
});

describe('clicks', () => {
  it('say enough when there is something in every picture that should stay', () => {
    expect(['', '0.5,0.5', '-0.5,0.5', '1: 0.5,0.5 | 2: -0.4,0.4', '1: 0.5,0.5; -0.1,0.1 | 2: 0.4,0.4'].map(hasClicks)).toEqual([false, true, false, false, true]);
  });
});
