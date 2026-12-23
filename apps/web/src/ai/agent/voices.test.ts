import type { Asset } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';
import type { MakeRequest } from '../generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { make } = vi.hoisted(() => ({ make: vi.fn() }));
vi.mock('../generate', async (original) => ({ ...(await original<object>()), make }));

const { emptyHistory, makeAsset, makeProject } = await import('@cutroom/core');
const { getProject, getSequence, run, runByName, undo, useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const hands: Hands = {
  signal: new AbortController().signal, how: { actor: 'ai', group: 'reply', groupTitle: 'Voices' }, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true,
  edit: (name, input) => runByName(name, input, { actor: 'ai', group: 'reply', groupTitle: 'Voices' }),
};
const talk = makeAsset({ id: 'talk', kind: 'video', name: 'talk.mp4', duration: 20, width: 1080, height: 1920, status: 'ready', hasAudio: true });
const still = makeAsset({ id: 'still', kind: 'image', name: 'pan.png', width: 1000, height: 1000, status: 'ready' });

/** Answers as the vendor would, with files as long as what was sent. */
function answers(...made: Partial<Asset>[]): void {
  make.mockImplementationOnce(async ({ capability, inputs, params = {} }: MakeRequest) => {
    const files = made.map((fields) => makeAsset({ id: 'new', kind: 'audio', name: fields.id!, duration: 3, status: 'ready', hasAudio: true, role: 'voiceover', ai: { provider: 'fal', model: 'x', capability, params, sourceAssetIds: [inputs!.audio!] }, ...fields }));
    useProjectStore.setState(({ project }) => ({ project: { ...project!, assets: { ...project!.assets, ...Object.fromEntries(files.map((f) => [f.id, f])) } } }));
    return { jobId: 'job', asset: files[0], done: Promise.resolve(files[0]), all: Promise.resolve(files) };
  });
}
const request = (): MakeRequest => make.mock.calls.at(-1)![0];
const sounds = () => getSequence().tracks.flatMap((t) => t.clips.filter((c) => c.kind === 'audio').map((c) => [c.id, c.assetId, t.name]));
let clipId = '';

beforeEach(() => {
  make.mockReset().mockResolvedValue(null);
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { talk, still } }), history: emptyHistory(), transcripts: {}, selection: [] });
  clipId = run('add_clip', { assetId: 'talk', at: 1, from: 2, to: 5 })!.output.clipId;
});

it('splits what a clip plays and lays the parts under it, in one step with everything else', async () => {
  answers({ id: 'host' }, { id: 'guest' }, { id: 'song', role: 'music' });
  const answer = await call('split_sound', { clipId, parts: ['the host', 'the guest', 'the music'] }, hands);
  expect(request()).toMatchObject({ capability: 'split-sound', inputs: { audio: 'talk' }, params: { from: 2, to: 5 }, prompt: 'the host; the guest; the music' });
  expect(sounds().map(([, asset, track]) => [asset, track])).toEqual([['host', 'Voice'], ['song', 'Music 2'], ['guest', 'Voice 2']]);
  expect(answer.clipIds).toEqual(sounds().map(([id]) => id));
  expect(answer.text).toContain(`${sounds()[1]![0]} plays "song" on Music 2`);
  undo();
  expect(sounds()).toEqual([]);
});

it('splits a file of the library without touching the timeline', async () => {
  answers({ id: 'voice' }, { id: 'street', role: 'sfx' });
  const { text } = await call('split_sound', { assetId: 'talk' }, hands);
  expect(request().params).toBeUndefined();
  expect(text).toBe('Done, in the library: voice "voice" (voiceover, 3.00 s); street "street" (sfx, 3.00 s).');
  expect(sounds()).toEqual([]);
});

it('says when the clip shows something else by the time the parts are there', async () => {
  answers({ id: 'voice' });
  const going = call('split_sound', { clipId }, hands);
  run('delete_clips', { clipIds: [clipId] });
  expect((await going).text).toContain('The clip was changed in the meantime');
});

it('refuses what cannot be heard, and does not ask again after a no', async () => {
  await expect(call('split_sound', { assetId: 'still' }, hands)).rejects.toThrow('Nothing is heard in "pan.png".');
  await expect(call('remake_clip', { clipId: run('add_clip', { assetId: 'still', at: 6 })!.output.clipId, capability: 'change-voice' }, hands)).rejects.toThrow('Nothing is heard in');
  expect(make).not.toHaveBeenCalled();
  expect((await call('split_sound', { clipId }, hands)).text).toContain('said no to this price');
  // How many files come of it is not known before, so it cannot be ordered with the others.
  await expect(call('generate', { title: 'Parts', items: [{ capability: 'split-sound', name: 'x', audio: 'talk' }] }, hands)).rejects.toThrow('capability');
});

it('changes the voice of a film where it is heard, and the next time what was heard then', async () => {
  answers({ id: 'aurora' });
  const first = await call('remake_clip', { clipId, capability: 'change-voice', params: { voice: 'Aurora' } }, hands);
  expect(request()).toMatchObject({ capability: 'change-voice', inputs: { audio: 'talk' }, params: { from: 2, to: 5, voice: 'Aurora' } });
  const [[own, playing, track]] = sounds() as [string[]];
  expect([playing, track]).toEqual(['aurora', 'Voice']);
  expect(first.text).toContain(`Done: ${own} now plays aurora`);
  answers({ id: 'carl' });
  await call('remake_clip', { clipId, capability: 'change-voice', params: { voice: 'Carl' } }, hands);
  expect(request()).toMatchObject({ inputs: { audio: 'aurora' }, params: { from: 0, to: 3 } });
  expect(sounds()).toEqual([[own, 'carl', 'Voice']]);
  expect(getProject().assets.talk).toBeDefined();
});

it('gives every clip of a recording the same voice for one request, and splits them all', async () => {
  const later = run('add_clip', { assetId: 'talk', at: 4, from: 10, to: 12 })!.output.clipId;
  answers({ id: 'aurora', duration: 10 });
  const { text } = await call('remake_clip', { clipId, capability: 'change-voice', everywhere: true }, hands);
  expect(request().params).toEqual({ from: 2, to: 12 });
  expect(sounds().map(([, asset]) => asset)).toEqual(['aurora', 'aurora']);
  expect(getSequence().tracks.flatMap((t) => t.clips.filter((c) => c.assetId === 'aurora').map((c) => c.sourceIn))).toEqual([0, 8]);
  for (const [id] of sounds()) expect(text).toContain(id);
  undo();
  answers({ id: 'voice', duration: 10 }, { id: 'song', role: 'music', duration: 10 });
  const split = await call('split_sound', { clipId: later, everywhere: true }, hands);
  expect(request().params).toEqual({ from: 2, to: 12 });
  expect(sounds().map(([, asset]) => asset)).toEqual(['voice', 'voice', 'song', 'song']);
  expect(split.clipIds).toHaveLength(4);
});
