import type { Capability, Clip, ModelInfo, ModelParam } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const remakeClip = vi.hoisted(() => vi.fn());
vi.mock('./actions', () => ({ remakeClip }));

const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../state/app');
const { getSequence, run, useProjectStore } = await import('../state/project');
const { changeClip, emptyAround, isAble, shapeFor, tooLong } = await import('./beyond');
const { pickModel } = await import('./generate');

const FILES = [
  makeAsset({ id: 'across', kind: 'video', name: 'Kitchen.mp4', duration: 40, width: 1920, height: 1080, status: 'ready', hasAudio: true }), makeAsset({ id: 'upright', kind: 'video', name: 'Talk.mp4', duration: 20, width: 1080, height: 1920, status: 'ready' }),
  makeAsset({ id: 'mug', kind: 'image', name: 'Mug.png', width: 1200, height: 1200, status: 'ready' }), makeAsset({ id: 'song', kind: 'audio', name: 'Song.mp3', duration: 20, status: 'ready', hasAudio: true }),
];
const aspects = (...shapes: string[]): ModelParam => ({ key: 'aspect', label: 'Shape', type: 'select', default: shapes[0]!, options: shapes.map((value) => ({ value, label: value })) });
const model = (id: string, capability: Capability, more: Partial<ModelInfo> = {}): ModelInfo => ({ id, provider: 'fal', capability, name: id, about: '', tier: 'best', needsPrompt: true, inputs: { required: ['video'], optional: [] }, params: [], price: null, available: true, ...more });
const PICTURE: ModelInfo['inputs'] = { required: ['image'], optional: ['references'] };
const RAY = model('ray', 'outpaint-video', { isDefault: true, params: [aspects('9:16', '1:1', '16:9')], limits: { length: [0, 9.95] } });
const LTX = model('ltx', 'outpaint-video', { needsPrompt: false, params: [aspects('9:16', '4:5', '1:1')], limits: { length: [0, 59.95] } });
const BRIA = model('bria', 'erase-from-video', { isDefault: true, limits: { length: [0, 4.95] } });
const POINTS = model('points', 'erase-from-video', { needsPrompt: false, limits: { length: [0, 4.95] }, params: [{ key: 'points', label: 'Where', type: 'text', default: '' }] });
const KLING = model('kling', 'erase-from-video', { limits: { length: [3, 30] } });
const EDIT = model('edit', 'edit-image', { isDefault: true, inputs: PICTURE, params: [aspects('auto', '9:16', '1:1')] });
const SCENE = model('scene', 'edit-image', { inputs: { required: ['image'], optional: [] }, params: [aspects('9:16', '1:1')] });

beforeEach(() => {
  remakeClip.mockReset().mockResolvedValue(null);
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries(FILES.map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({ models: [RAY, LTX, BRIA, POINTS, KLING, EDIT, SCENE], settings: { defaults: {}, providers: [] } as never });
});
const place = (assetId: string, to = 4): string => run('add_clip', { assetId, at: 0, ...(assetId === 'mug' ? { duration: to } : { from: 0, to }) })!.output.clipId;
const clip = (id: string): Clip => findClip(getSequence(), id)!.clip;
const file = (id: string) => FILES.find((f) => f.id === id)!;
const asked = () => remakeClip.mock.calls.map(([, request, options]) => ({ ...request, whole: options.whole }));

describe('painting around a clip', () => {
  it('asks for a shape that cuts nothing off, and shows all of the result', async () => {
    await changeClip(place('across'), 'wider', { prompt: 'More of the counter.' });
    expect(asked()).toEqual([{ capability: 'outpaint-video', modelId: 'ray', name: 'Kitchen, wider', prompt: 'More of the counter.', params: { aspect: '9:16' }, whole: true }]);
  });

  it('takes the model that has room for the clip, and needs no words where nobody reads them', async () => {
    await changeClip(place('across', 20), 'wider', {});
    expect(asked()).toMatchObject([{ modelId: 'ltx' }]);
  });

  it('tells a model for pictures what stays', async () => {
    await changeClip(place('mug'), 'wider', { prompt: 'A plain wall.' });
    const [request] = asked();
    expect(request).toMatchObject({ capability: 'edit-image', modelId: 'edit', params: { aspect: '9:16' }, whole: true });
    expect(request.prompt).toMatch(/^Show more of this scene above and below the picture.* A plain wall\. Keep everything .* exactly as it is/);
  });

  it('is laid out in the surface that a clip lies on', () => {
    const id = place('across');
    expect(emptyAround(clip(id), file('across'), getSequence())).toMatchObject({ sides: 'above and below' });
    run('put_on_surface', { clipId: id, aspect: 16 / 9, corners: { topLeft: { x: -0.2, y: -0.3 }, topRight: { x: 0.1, y: -0.35 }, bottomRight: { x: 0.12, y: 0.3 }, bottomLeft: { x: -0.18, y: 0.25 } } });
    expect(emptyAround(clip(id), file('across'), getSequence())).toBeNull();
    expect(shapeFor('wider', RAY, clip(id), file('across'), getSequence())).toEqual({ aspect: '16:9' });
  });

  it('is refused before anything is paid', async () => {
    await expect(changeClip(place('upright'), 'wider', {})).rejects.toThrow('already has the shape of its frame');
    const id = place('across');
    run('set_clip', { clipIds: [id], mask: { shape: 'ellipse' } });
    await expect(changeClip(id, 'wider', {})).rejects.toThrow('lies at one place of this picture');
    await expect(changeClip(place('song'), 'erase', { prompt: 'cup' })).rejects.toThrow('Only a clip with a video or a picture');
    expect(remakeClip).not.toHaveBeenCalled();
  });
});

describe('taking something out of a clip', () => {
  it('goes by the length of the clip, and by a click only when there is one', async () => {
    const [short, long] = [place('across', 4), place('across', 12)];
    await changeClip(short, 'erase', { prompt: 'cup' });
    await changeClip(short, 'erase', { params: { points: '0.5,0.5' } });
    await changeClip(long, 'erase', { prompt: 'cup' });
    expect(asked()).toMatchObject([{ modelId: 'bria', prompt: 'cup', name: 'Kitchen, cleared', whole: false }, { modelId: 'points', params: { points: '0.5,0.5' } }, { modelId: 'kling', prompt: 'cup' }]);
  });

  it('gives a picture its own shape again', async () => {
    await changeClip(place('mug'), 'erase', { prompt: 'Remove the spoon.' });
    expect(asked()).toMatchObject([{ capability: 'edit-image', modelId: 'edit', params: { aspect: 'auto' }, prompt: 'Remove the spoon. Fill the place with what is behind it, and change nothing else.', whole: false }]);
  });

  it('says how much can be done at a time', () => {
    const models = [BRIA, POINTS, KLING, { ...LTX, capability: 'erase-from-video' as const, available: false }];
    expect(tooLong(models, 'erase', 4)).toBeNull();
    expect(tooLong(models, 'erase', 30)).toBeNull();
    expect(tooLong(models, 'erase', 33.2)).toMatch(/plays 34 seconds of its file, and at most 30 can be done at a time\. Split it/);
    // Nobody has a key: that is another thing to say.
    expect(tooLong([], 'erase', 33)).toBeNull();
  });
});

describe('which models are offered', () => {
  it('leaves out those that do one thing of their own with a picture', () => {
    expect([EDIT, SCENE, RAY, BRIA].map((m) => isAble(m, 'wider'))).toEqual([true, false, true, false]);
    expect([EDIT, SCENE, BRIA, KLING].map((m) => isAble(m, 'erase'))).toEqual([true, false, true, true]);
  });

  it('never picks one that waits for a click by itself', () => {
    expect(pickModel('erase-from-video', undefined, 4).id).toBe('bria');
    useApp.setState({ models: [POINTS, KLING] });
    expect(pickModel('erase-from-video', undefined, 4).id).toBe('kling');
    expect(pickModel('erase-from-video', 'points').id).toBe('points');
  });
});
