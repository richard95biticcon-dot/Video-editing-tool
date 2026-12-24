import { emptyHistory, makeAsset, makeProject, sequenceDuration, type Project } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../../table/TableDialog', () => ({ openTable: vi.fn() }));
vi.mock('../../inspector/Graphic', () => ({ showGraphic() {} }));
const pickAssets = vi.fn(async () => ['ast_photo']);
vi.mock('../../../kit', () => ({ pickAssets }));
vi.mock('../../splitScreen', () => ({ askTogether() {} }));

const { getProject, getSequence, run, select, undo, useProjectStore } = await import('../../../state/project');
const { useApp } = await import('../../../state/app');
const { openTable } = await import('../../table/TableDialog');
const { COMBINATIONS } = await import('./build');
const { add } = await import('./apply');

const ad = COMBINATIONS.find((e) => e.id === 'product-ad')!;
const texts = () => getSequence().tracks.flatMap((t) => t.clips).flatMap((c) => c.text?.text ?? []);

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Brisk', 'edit'), history: emptyHistory(), selection: [], transcripts: {}, focus: null });
  run('add_assets', { assets: [makeAsset({ id: 'ast_photo', kind: 'image', name: 'orange.jpg', width: 1000, height: 1200 })] });
  run('set_product', { name: 'Orange', price: '$4.50' });
  pickAssets.mockClear();
  useApp.setState({ toasts: [] });
});

it('fills an empty timeline with a whole ad, and asks for the picture when none is known', async () => {
  const { id } = getSequence();
  await add(ad);
  expect(pickAssets).toHaveBeenCalledOnce();
  expect([getSequence().id, getSequence().runsAs, sequenceDuration(getSequence()) / getSequence().fps]).toEqual([id, 'ad', 8]);
  expect(texts()).toEqual(expect.arrayContaining(['Orange', '*$4.50*', 'Shop now']));
  // The first words are ready to be written, and the way to one for every product is offered.
  expect(useProjectStore.getState().selection).toHaveLength(1);
  useApp.getState().toasts[0]!.action!.run();
  expect(openTable).toHaveBeenCalledWith(id);
});

it('takes the photo that is selected on the timeline', async () => {
  const { clipId } = run('add_clip', { assetId: 'ast_photo', at: 0, duration: 4 })!.output;
  select([clipId]);
  await add(ad);
  expect(pickAssets).not.toHaveBeenCalled();
  expect(getSequence().tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'image').map((c) => c.assetId)).toEqual(['ast_photo']);
});

it('is a video of its own beside one that is there, in the same shape, and one undo takes it back', async () => {
  run('set_product', { imageAssetIds: ['ast_photo'] });
  run('set_sequence', { name: 'Holiday', width: 1080, height: 1350 });
  run('add_clip', { assetId: 'ast_photo', at: 0, duration: 4 });
  const before: Project = getProject();
  await add(ad);
  await add(ad);
  expect(pickAssets).not.toHaveBeenCalled();
  expect(Object.values(getProject().sequences).map((s) => [s.name, s.width, s.height])).toEqual([['Holiday', 1080, 1350], ['Orange ad', 1080, 1350], ['Orange ad 2', 1080, 1350]]);
  expect(getSequence().name).toBe('Orange ad 2');
  undo();
  undo();
  expect(getProject().sequences).toEqual(before.sequences);
});

it('makes room where it is dropped', async () => {
  run('set_product', { imageAssetIds: ['ast_photo'] });
  for (const at of [0, 4]) run('add_clip', { assetId: 'ast_photo', at, duration: 4 });
  await add(ad, { at: 4, mode: 'insert' });
  expect(Object.keys(getProject().sequences)).toHaveLength(1);
  expect(getSequence().tracks.find((t) => t.role === 'main')!.clips.map((c) => [c.kind, c.start / 30])).toEqual([['image', 0], ['solid', 4], ['solid', 8.8], ['image', 12]]);
});
