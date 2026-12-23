import type { Asset } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeRequest } from './generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const removeBackground = vi.fn<(assetId: string, request: Partial<MakeRequest>) => Promise<Asset | null>>();
vi.mock('./actions', () => ({ removeBackground }));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../state/app');
const { getProject, getSequence, importAssets, run, undo, useProjectStore } = await import('../state/project');
const { clickedOut, clicksOn, cutOutClip, nextName, partFor } = await import('./cutOut');

const mug = makeAsset({ id: 'mug', kind: 'video', name: 'mug.mp4', duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready' });
const photo = makeAsset({ id: 'photo', kind: 'image', name: 'photo.png', width: 1000, height: 1000, status: 'ready' });
const cut = (id: string, params: Record<string, unknown>, source = 'mug') =>
  makeAsset({ id, kind: 'video', name: id, duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready', hasAlpha: true, ai: { provider: 'local', model: 'local/thing-matte', capability: 'remove-video-background', params, sourceAssetIds: [source] } });
const model = (id: string, capability: string, more = {}) => ({ id, capability, provider: id.split('/')[0], name: id, about: '', tier: 'standard', available: true, needsPrompt: false, params: [], price: null, free: false, inputs: { required: [], optional: [] }, ...more });

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { mug, photo } }), history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({
    jobs: {}, toasts: [],
    models: [model('fal/cut', 'remove-video-background', { isDefault: true }), model('local/thing-matte', 'remove-video-background', { inBrowser: true, params: [{ key: 'points', default: '' }] }), model('local/magic-cut', 'remove-background', { inBrowser: true })] as never,
  });
  let made = 0;
  removeBackground.mockReset().mockImplementation(async (id, { params }) => {
    const result = cut(`made ${++made}`, params ?? {}, id);
    importAssets([result], []);
    return result;
  });
});
const place = (assetId: string, at: number, from: number, to: number): string => run('add_clip', { assetId, at, from, to, fit: 'cover' })!.output.clipId;
const shown = () => getSequence().tracks.flatMap((t) => t.clips.map((c) => c.assetId));
const click = (at: number, x: number, y: number, keep = true) => ({ at, x, y, keep });

it('a click on the frame is one on the picture of the file, wherever that lies', () => {
  const clipId = place('mug', 1, 5, 9);
  // Of a wide film that fills a tall frame, less than a third can be seen.
  const [one, two, ...more] = clicksOn(clipId, [click(1, 0, 0), click(3, 0.5, -0.25), click(1, 0, 0.5, false)]);
  expect(more).toEqual([]);
  expect(one).toMatchObject({ at: expect.closeTo(5 + 0.5 / 30, 6), clicks: [{ x: expect.closeTo(0.5, 6), y: expect.closeTo(0.5, 6), meant: true }, { x: expect.closeTo(0.5, 6), y: expect.closeTo(1, 6), meant: false }] });
  expect(two).toMatchObject({ at: expect.closeTo(7 + 0.5 / 30, 6), clicks: [{ x: expect.closeTo(0.5 + (9 / 16 / (16 / 9)) / 2, 6), y: expect.closeTo(0.25, 6) }] });
  expect(clicksOn(run('add_clip', { assetId: 'photo', at: 0, duration: 2, role: 'broll' })!.output.clipId, [click(1, 0, 0)])).toMatchObject([{ at: null }]);
});

it('the seconds to cut out are a little more than the clip shows when that costs nothing, and hold every picture that was clicked on', () => {
  expect(partFor(mug, { from: 2, to: 4 }, '', false)).toEqual({ from: 2, to: 4 });
  expect(partFor(mug, { from: 2, to: 4 }, '', true)).toEqual({ from: 1.5, to: 4.5 });
  expect(partFor(mug, { from: 2, to: 4 }, '3: 0.5,0.5 | 6: 0.5,0.5', true)).toEqual({ from: 1.5, to: 6.5 });
  expect(partFor(mug, { from: 2, to: 4 }, '0.5,0.5', false)).toEqual({ from: 2, to: 4 });
  expect(partFor(mug, { from: 2, to: 11 }, '3: 0.5,0.5', true, { from: 1.5, to: 9.5 })).toEqual({ from: 1.5, to: 11 });
});

it('a frozen picture is cut out by itself here, and a service gets a moment it can work with', () => {
  const at = 5 + 0.5 / 30;
  expect(partFor(mug, { from: at, to: at }, '', true)).toEqual({ from: 5, to: expect.closeTo(5 + 1.5 / 30) });
  expect(partFor(mug, { from: at, to: at }, '', false)).toEqual({ from: 5, to: 5.5 });
  expect(partFor(mug, { from: 19.9, to: 19.9 }, '', false)).toEqual({ from: 19.5, to: 20 });
});

it('a service gets the first picture of the clip whole, also when the clip starts in the middle of it', () => {
  expect(partFor(mug, { from: 2 + 0.6 / 30, to: 4 }, '', false)).toEqual({ from: 2, to: 4 });
});

it('a cut-out can be corrected as long as it says where somebody clicked and the recording is there', () => {
  const made = cut('made', { from: 1.5, to: 9.5, points: '2.5: 0.5,0.4 | 7: 0.6,0.5' });
  expect(clickedOut(made, { mug })).toEqual({ source: mug, points: '2.5: 0.5,0.4 | 7: 0.6,0.5', part: { from: 1.5, to: 9.5 } });
  expect(clickedOut(made, {})).toBeNull();
  expect(clickedOut(cut('people', { from: 1, to: 2 }), { mug })).toBeNull();
  expect(clickedOut(mug, { mug })).toBeNull();
});

it('a corrected cut-out gets a number', () => {
  expect(['mug, cut out', 'mug, cut out 2', 'take 9, cut out'].map(nextName)).toEqual(['mug, cut out 2', 'mug, cut out 3', 'take 9, cut out 2']);
});

describe('cutting out what a clip shows', () => {
  it('sends a service only the seconds that are seen', async () => {
    const clipId = place('mug', 0, 2, 4);
    expect(await cutOutClip(clipId, {}, [])).toMatchObject({ clipIds: [clipId] });
    expect(removeBackground).toHaveBeenCalledWith('mug', { modelId: 'fal/cut', params: { from: 2, to: 4 } }, {});
    expect(shown()).toEqual(['made 1']);
  });

  it('keeps what was clicked on, and is corrected with more clicks in every clip that shows it', async () => {
    const ids = [place('mug', 0, 2, 4), place('mug', 2, 6, 9)];
    await cutOutClip(ids[0]!, {}, [click(0, 0, 0)], { everywhere: true });
    expect(removeBackground).toHaveBeenLastCalledWith('mug', { modelId: 'local/thing-matte', params: { points: '2.0167: 0.5,0.5', from: 1.5, to: 9.5 } }, {});
    expect(shown()).toEqual(['made 1', 'made 1']);
    const done = await cutOutClip(ids[1]!, {}, [click(3, 0, 0.25)], { run: { group: 'one' } });
    expect(removeBackground).toHaveBeenLastCalledWith('mug', { name: 'made 2', modelId: 'local/thing-matte', params: { points: '2.0167: 0.5,0.5 | 7.0167: 0.5,0.75', from: 1.5, to: 9.5 } }, {});
    expect([done!.clipIds, shown()]).toEqual([ids, ['made 2', 'made 2']]);
    undo();
    expect(shown()).toEqual(['made 1', 'made 1']);
    expect(Object.keys(getProject().assets)).toContain('made 2');
  });

  it('of a picture takes the model for pictures', async () => {
    const clipId = run('add_clip', { assetId: 'photo', at: 0, duration: 2 })!.output.clipId;
    await cutOutClip(clipId, {}, [click(1, 0, 0)]);
    expect(removeBackground).toHaveBeenCalledWith('photo', { modelId: 'local/magic-cut', params: { points: '0.5,0.5' } }, {});
  });

  it('changes nothing when somebody says no to the price', async () => {
    const clipId = place('mug', 0, 2, 4);
    removeBackground.mockResolvedValue(null);
    expect(await cutOutClip(clipId, {}, [])).toBeNull();
    expect(shown()).toEqual(['mug']);
  });
});
