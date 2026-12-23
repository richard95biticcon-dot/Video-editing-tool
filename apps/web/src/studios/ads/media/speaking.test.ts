import type { Asset, ModelInfo } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeRequest } from '../../../ai/generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/ads', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
/** What was ordered, in the order it was ordered in. The test says how a voice turns out. */
const ordered: MakeRequest[] = [];
const speaks = vi.fn<(request: MakeRequest) => Promise<Asset>>();
const agreeTo = vi.fn<(title: string, requests: MakeRequest[]) => Promise<{ usd: number }[] | null>>();
vi.mock('../../../ai/generate', async (original) => ({
  ...(await original<object>()),
  agree: agreeTo,
  makeMany: async (_: string, requests: MakeRequest[]) => requests.map((request) => {
    ordered.push(request);
    return { status: 'fulfilled', value: { jobId: `job ${ordered.length}`, asset: null, done: request.capability === 'voiceover' ? speaks(request) : new Promise(() => {}) } };
  }),
}));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { getProject, importAssets, mergeAsset, run, useProjectStore } = await import('../../../state/project');
const { findCard } = await import('./card');
const { haveThemSay, lastSpeaker, orderFor, speakersIn, untrueIn } = await import('./speaking');

const model = (id: string, capability: string, inputs: string[], params: string[] = []) => ({ id, capability, inputs: { required: inputs, optional: [] }, params: params.map((key) => ({ key })), free: false }) as unknown as ModelInfo;
const film = model('fal/avatar', 'avatar', ['image', 'audio']);
const service = model('heygen/presenter', 'avatar', [], ['avatarId', 'aspect']);
const voice = model('elevenlabs/voice', 'voiceover', []);
const anna = makeAsset({ id: 'anna', kind: 'image', name: 'Anna', role: 'talking-head', status: 'ready' });
const spoken = (id: string, more: Partial<Asset> = {}) => makeAsset({ id, kind: 'audio', name: id, duration: 4, hasAudio: true, status: 'ready', ...more });
const saying = { speaker: { kind: 'picture' as const, id: 'anna' }, film, voice, ownVoice: false, acting: 'Calm.', aspect: '9:16' };

let hookId: string;
beforeEach(() => {
  ordered.length = 0;
  agreeTo.mockReset().mockImplementation(async (_, requests) => requests.map(() => ({ usd: 0.1 })));
  speaks.mockReset();
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'ad', { assets: { anna } }), history: emptyHistory(), transcripts: {}, selection: [] });
  run('add_hooks', { hooks: [{ verbal: 'Stop scrubbing pans.', onScreen: '', visual: '', trigger: 'pain', formula: 'command' }] } as never);
  hookId = getProject().ad.hooks[0]!.id;
});
const card = () => findCard(hookId)!;
const order = (more = {}) => orderFor(card(), { ...saying, ...more }, getProject().assets)!;

describe('a line that is said on camera', () => {
  it('is spoken first when nobody has recorded it, and priced with a guess of its length', () => {
    const { voice: first, film: then } = order();
    expect(first).toMatchObject({ capability: 'voiceover', prompt: 'Stop scrubbing pans.' });
    expect(then).toMatchObject({ capability: 'avatar', prompt: 'Calm.', inputs: { image: 'anna' }, later: { audio: expect.any(Number) } });
    expect(orderFor(card(), { ...saying, voice: null }, getProject().assets)).toBeNull();
  });

  it('uses the recording that is there, and only its part', () => {
    importAssets([spoken('take')], []);
    run('set_hook', { hookId, voAssetId: 'take' });
    expect(order()).toMatchObject({ voice: null, film: { inputs: { image: 'anna', audio: 'take' } } });
    expect(order().film).not.toHaveProperty('later');
  });

  it('is said by a ready-made presenter with their own voice, without a recording', () => {
    const { voice: first, film: then } = order({ speaker: { kind: 'ready', id: 'tom' }, film: service, ownVoice: true });
    expect(first).toBeNull();
    expect(then).toMatchObject({ prompt: 'Stop scrubbing pans.', params: { avatarId: 'tom', aspect: '9:16' } });
    expect(then).not.toHaveProperty('inputs');
  });

  it('goes from one person to the next with the recording, and not with the sound of the film', () => {
    importAssets([spoken('take'), makeAsset({ id: 'said', kind: 'video', name: 'said', duration: 4, hasAudio: true, status: 'ready', ai: { provider: 'fal', model: 'fal/avatar', capability: 'avatar', params: { from: 1, to: 3 }, sourceAssetIds: ['anna', 'take'] } })], []);
    run('set_hook', { hookId, assetId: 'said', voAssetId: 'said' });
    expect(order().film).toMatchObject({ inputs: { audio: 'take' }, params: { from: 1, to: 3 } });
  });
});

describe('having it said', () => {
  const take = async () => {
    const asset = spoken('take');
    importAssets([asset], []);
    return asset;
  };

  it('makes the voice, then the film with that voice, for one price', async () => {
    speaks.mockImplementation(take);
    const films = await haveThemSay([order()]);
    expect(agreeTo).toHaveBeenCalledTimes(1);
    expect(agreeTo.mock.calls[0]![1].map((r) => r.capability)).toEqual(['voiceover', 'avatar']);
    expect(ordered.map((r) => r.capability)).toEqual(['voiceover', 'avatar']);
    expect(ordered[1]).toMatchObject({ inputs: { image: 'anna', audio: 'take' } });
    expect(ordered[1]).not.toHaveProperty('later');
    expect(films).toHaveLength(1);
  });

  it('films nobody before the voice may be sent on', async () => {
    speaks.mockImplementation(async () => {
      const asset = spoken('take', { status: 'processing' });
      importAssets([asset], []);
      return asset;
    });
    const going = haveThemSay([order()]);
    await vi.waitFor(() => expect(getProject().assets.take).toBeDefined());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ordered.map((r) => r.capability)).toEqual(['voiceover']);
    mergeAsset(spoken('take'));
    expect(await going).toHaveLength(1);
    expect(ordered.map((r) => r.capability)).toEqual(['voiceover', 'avatar']);
  });

  it('orders nothing when the price is refused', async () => {
    agreeTo.mockResolvedValue(null);
    expect(await haveThemSay([order()])).toBeNull();
    expect(ordered).toEqual([]);
  });

  it('films nobody with words that were changed while the voice was made, or without a voice', async () => {
    speaks.mockImplementationOnce(async () => {
      run('set_hook', { hookId, verbal: 'Never scrub a pan again.' });
      return take();
    });
    expect(await haveThemSay([order()])).toEqual([]);
    speaks.mockRejectedValueOnce(new Error('refused'));
    expect(await haveThemSay([order()])).toEqual([]);
    expect(ordered.map((r) => r.capability)).toEqual(['voiceover', 'voiceover']);
    expect(card()).toMatchObject({ vo: 'Never scrub a pan again.', voAssetId: null, assetId: null });
  });
});

it('one ad has one face: whoever spoke last, and before that the newest person', () => {
  const film = (id: string, at: number, ai: object) => makeAsset({ id, kind: 'video', name: id, status: 'ready', createdAt: at, ai: { provider: 'fal', model: 'm', capability: 'avatar', ...ai } });
  const cup = makeAsset({ id: 'cup', kind: 'image', name: 'cup', status: 'ready' });
  expect(lastSpeaker({})).toBeNull();
  expect(lastSpeaker({ anna })).toEqual({ kind: 'picture', id: 'anna' });
  const assets = { anna, cup, first: film('first', 5, { sourceAssetIds: ['take', 'cup'] }) };
  expect(lastSpeaker(assets)).toEqual({ kind: 'picture', id: 'cup' });
  expect(speakersIn(assets).map((a) => a.id)).toEqual(['anna', 'cup']);
  expect(lastSpeaker({ ...assets, second: film('second', 9, { params: { avatarId: 'tom' } }) })).toEqual({ kind: 'ready', id: 'tom' });
});

it('knows what nobody may say who does not exist', () => {
  const says = (vo: string) => untrueIn([{ name: 'Hook', vo }], ['tiktok']);
  expect(says('I have used this pan for three weeks and I love it.')).toMatchObject({ where: 'Hook' });
  expect(says('Here is how the pan works.')).toBeNull();
});
