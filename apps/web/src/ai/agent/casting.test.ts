import type { Asset, ModelInfo } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeRequest } from '../generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/ads', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { make, haveThemSay } = vi.hoisted(() => ({ make: vi.fn(), haveThemSay: vi.fn() }));
vi.mock('../generate', async (original) => ({ ...(await original<object>()), make }));
vi.mock('../../studios/ads/media/speaking', async (original) => ({ ...(await original<object>()), haveThemSay }));
// Each picture is as large as its cell, so that a test can tell them apart.
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<object>()), assetSheet: async ({ asset, cellWidth }: { asset: Asset; cellWidth: number }) => new Blob([`${asset.id} ${cellWidth}`]) }));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { useApp } = await import('../../state/app');
const { getProject, run, runByName, useProjectStore } = await import('../../state/project');
const { api } = await import('../../lib/api');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'Casting' };
const hands: Hands = { signal: new AbortController().signal, how, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true, edit: (name, input) => runByName(name, input, how) };
const image = (id: string, more: Partial<Asset> = {}) => makeAsset({ id, kind: 'image', name: `${id}.png`, width: 1000, height: 1000, status: 'ready', ...more });
const model = (id: string, capability: string, inputs: Partial<ModelInfo['inputs']>, more = {}) =>
  ({ id, capability, provider: id.split('/')[0], name: id, about: '', tier: 'standard', available: true, needsPrompt: true, params: [], price: null, free: false, inputs: { required: [], optional: [], ...inputs }, ...more }) as unknown as ModelInfo;
const invented = image('invented', { role: 'talking-head', createdAt: 9, ai: { provider: 'fal', model: 'fal/edit', capability: 'edit-image' } });

let hookId = '';
beforeEach(() => {
  make.mockReset().mockResolvedValue(null);
  haveThemSay.mockReset().mockResolvedValue(null);
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'ad', { assets: { me: image('me'), bottle: image('bottle', { role: 'product' }), invented } }), history: emptyHistory(), transcripts: {}, selection: [] });
  useApp.setState({
    jobs: {}, toasts: [],
    models: [
      model('fal/one', 'edit-image', { required: ['image'] }, { isDefault: true }), model('fal/many', 'edit-image', { required: ['image'], optional: ['references'], maxReferences: 4 }), model('fal/words', 'text-to-image', {}),
      model('fal/avatar', 'avatar', { required: ['image', 'audio'] }, { isDefault: true }), model('heygen/presenter', 'avatar', { optional: ['audio'] }, { params: [{ key: 'avatarId' }] }),
      model('local/scratch-voice', 'voiceover', {}, { free: true, isDefault: true }), model('elevenlabs/voice', 'voiceover', {}),
    ],
  });
  run('set_product', { name: 'Halden bottle', imageAssetIds: ['bottle'] });
  run('add_hooks', { hooks: [{ verbal: 'Stop scrubbing pans.', onScreen: '', visual: '', trigger: 'pain', formula: 'command' }] } as never);
  hookId = getProject().ad.hooks[0]!.id;
});
const request = (): MakeRequest => make.mock.calls.at(-1)![0];

describe('make_person', () => {
  it('takes the photos of the ad and shows what was made beside the real product', async () => {
    make.mockImplementationOnce(async () => ({ jobId: 'job', done: Promise.resolve(image('made', { name: 'Woman of 28, holds it up', width: 720, height: 1280 })) }));
    const { text, pictures } = await call('make_person', {}, hands);
    expect(request()).toMatchObject({ capability: 'edit-image', modelId: 'fal/many', inputs: { image: 'bottle' }, role: 'talking-head' });
    expect(text).toBe('Ready: made "Woman of 28, holds it up", 720x1280. The first picture is what was made, the second the real product.');
    expect(await Promise.all(pictures!.map((p) => p.text()))).toEqual(['made 720', 'bottle 480']);
  });

  it('chooses a model that takes the person and the product, and files the photo as a person', async () => {
    expect((await call('make_person', { photo: 'me', way: 'wears' }, hands)).text).toContain('said no');
    expect(request()).toMatchObject({ modelId: 'fal/many', inputs: { image: 'me', references: ['bottle'] } });
    expect(getProject().assets.me!.role).toBe('talking-head');
    await expect(call('make_person', { photo: 'me', modelId: 'fal/one' }, hands)).rejects.toMatchObject({ message: 'fal/one cannot do this.', hint: 'These can: fal/many.' });
  });

  it('paints somebody from words alone when nobody holds anything', async () => {
    await call('make_person', { products: [], looks: 'A man of 70 with a white beard.', place: 'In a workshop' }, hands);
    expect(request()).toMatchObject({ capability: 'text-to-image', modelId: 'fal/words' });
    expect(request().prompt).toContain('A man of 70 with a white beard. An adult nobody knows from anywhere.');
    await expect(call('make_person', { products: ['gone'] }, hands)).rejects.toThrow('There is no picture "gone"');
  });
});

describe('say_on_camera', () => {
  const orders = () => haveThemSay.mock.calls.at(-1)![0];

  it('gives the open lines to the newest person, with a voice that sounds real', async () => {
    haveThemSay.mockImplementationOnce(async ([order]: { card: object }[]) => [{ card: order!.card, made: { jobId: 'job_7' } }]);
    const { text } = await call('say_on_camera', { cardIds: [hookId] }, hands);
    expect(orders()).toMatchObject([{ card: { id: hookId }, voice: { modelId: 'elevenlabs/voice' }, film: { modelId: 'fal/avatar', inputs: { image: 'invented' } } }]);
    expect(text).toContain(`(${hookId}): being filmed, job job_7.`);
  });

  it('takes somebody ready-made with their own voice', async () => {
    await call('say_on_camera', { cardIds: [hookId], presenterId: 'tom', ownVoice: true, aspect: '1:1' }, hands);
    expect(orders()).toMatchObject([{ voice: null, film: { modelId: 'heygen/presenter', prompt: 'Stop scrubbing pans.', params: { avatarId: 'tom' } } }]);
  });

  it('lets nobody who is made up say that they used it, but somebody real may', async () => {
    run('set_hook', { hookId, verbal: 'I have used this bottle for three weeks and I love it.' });
    await expect(call('say_on_camera', { cardIds: [hookId] }, hands)).rejects.toThrow('says "');
    await expect(call('say_on_camera', { cardIds: [hookId], presenterId: 'tom' }, hands)).rejects.toThrow('says "');
    expect(haveThemSay).not.toHaveBeenCalled();
    await call('say_on_camera', { cardIds: [hookId], personId: 'me' }, hands);
    expect(orders()).toHaveLength(1);
    // Whoever speaks is a person from now on, so the check for consent sees them.
    expect(getProject().assets.me!.role).toBe('talking-head');
  });

  it('says what is missing', async () => {
    await expect(call('say_on_camera', { cardIds: ['hok_gone'] }, hands)).rejects.toThrow('There is no hook or beat "hok_gone".');
    run('set_hook', { hookId, verbal: '' });
    await expect(call('say_on_camera', { cardIds: [hookId] }, hands)).rejects.toThrow('There is nothing to say on these cards');
    useProjectStore.setState(({ project }) => ({ project: { ...project!, assets: {} } }));
    await expect(call('say_on_camera', { cardIds: [hookId] }, hands)).rejects.toThrow('There is nobody yet who could say it.');
  });
});

it('get_presenters finds people by what is said about them', async () => {
  vi.spyOn(api, 'presenters').mockResolvedValue([{ id: 'ann', name: 'Ann', about: 'woman, kitchen', orientation: 'portrait' }, { id: 'tom', name: 'Tom', about: 'man, office' }] as never);
  expect((await call('get_presenters', { query: 'Kitchen woman' }, hands)).text).toBe('ann Ann: woman, kitchen, portrait');
  expect((await call('get_presenters', {}, hands)).text.split('\n')).toHaveLength(2);
  expect((await call('get_presenters', { query: 'beach' }, hands)).text).toContain('Nobody matches');
});
