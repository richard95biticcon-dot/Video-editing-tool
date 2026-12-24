import { emptyHistory, makeAsset, makeProject, type Asset, type FreeSound, type Job, type ModelInfo, type ProjectKind, type Voice } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeRequest } from '../generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/ads', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { makeMany } = vi.hoisted(() => ({ makeMany: vi.fn() }));
vi.mock('../generate', async (original) => ({ ...(await original<object>()), makeMany }));

const { api } = await import('../../lib/api');
const { useApp } = await import('../../state/app');
const { getProject, getSequence, run, runByName, settleJob, useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'Voices' };
const hands: Hands = {
  signal: new AbortController().signal, how, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true,
  edit: (name, input, on) => runByName(name, input, { ...how, ...(on ? { on } : {}) }),
};
const say = async (name: string, input: object) => (await call(name, input, hands)).text;

const model = (id: string, capability: ModelInfo['capability']): ModelInfo => ({ id, provider: 'elevenlabs', capability, name: id, about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, params: [], price: { unit: 'image', usd: 0.04 }, available: true });
const LINE = 'Stop scrubbing pans.';
const WORDS = LINE.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }));

const open = (kind: ProjectKind) => useProjectStore.setState({ status: 'ready', project: makeProject('Test', kind), history: emptyHistory(), transcripts: {}, selection: [], client: null });
/** Tells how a job stands, as the server does. */
const publish = (id: string, fields: Partial<Job>): void => {
  const job = { id, projectId: getProject().id, kind: 'generate', title: id, progress: 0, createdAt: 1, updatedAt: 1, ...fields } as Job;
  useApp.setState(({ jobs }) => ({ jobs: { ...jobs, [id]: job } }));
  settleJob(job);
};
/** Answers as the services would: a file for each thing that was asked for, which is there a moment later. */
function answers(...files: (Partial<Asset> & Pick<Asset, 'id' | 'kind'>)[]): void {
  makeMany.mockImplementationOnce(async (_title: string, requests: MakeRequest[]) => requests.map((request, i) => {
    const asset = makeAsset({ name: files[i]!.id, duration: files[i]!.kind === 'image' ? 0 : 1.6, width: 1000, height: 1000, status: 'ready', hasAudio: files[i]!.kind === 'audio', ai: { provider: 'elevenlabs', model: 'x', capability: request.capability, params: {}, prompt: request.prompt ?? '' }, ...files[i]! });
    const jobId = `job_${asset.id}`;
    publish(jobId, { status: 'running' });
    const done = new Promise((resolve) => { setTimeout(resolve); }).then(() => {
      useProjectStore.setState(({ project }) => ({ project: { ...project!, assets: { ...project!.assets, [asset.id]: asset } } }));
      publish(jobId, { status: 'done', assetId: asset.id });
      return asset;
    });
    return { status: 'fulfilled', value: { jobId, asset, done } };
  }));
}
const requests = (): MakeRequest[] => makeMany.mock.calls.at(-1)![1] as MakeRequest[];
const hook = () => getProject().ad.hooks[0]!;

beforeEach(() => {
  makeMany.mockReset();
  vi.restoreAllMocks();
  useApp.setState({ toasts: [], jobs: {}, models: [model('eleven/v4', 'voiceover'), model('eleven/picture', 'text-to-image')], settings: { providers: [], defaults: {} } as never });
  open('ad');
  run('add_hooks', { hooks: [{ verbal: LINE, onScreen: '', visual: 'A burned pan', trigger: 'pain', formula: 'command' }] } as never);
});

describe('what Claude is told can be made', () => {
  it('names the free key that stock footage needs, until there is one', async () => {
    const { describeAbilities } = await import('./making');
    const keys = (hasKey: boolean) => useApp.setState({ settings: { providers: [{ id: 'pexels', name: 'Pexels', hasKey: false }, { id: 'pixabay', name: 'Pixabay', hasKey }], defaults: {} } as never });
    keys(false);
    expect(describeAbilities()).toMatch(/Needs a key first: .*stock footage and photos \(Pexels or Pixabay, the key is free\)\.$/);
    keys(true);
    expect(describeAbilities()).not.toContain('stock');
  });

  it('names a model last that its service would refuse, and says why', async () => {
    useApp.setState({ models: [{ ...model('fal/best', 'music'), isDefault: true, trouble: 'fal.ai no longer offers this model.' }, model('fal/other', 'music')] });
    const [first, second] = (await say('get_models', { capability: 'music' })).split('\n');
    expect(first).toMatch(/^fal\/other: /);
    expect(second).toContain('WOULD FAIL: fal.ai no longer offers this model.');
  });

  it('can compare the models with what a service publishes, and takes the answer for what it is', async () => {
    const finding = { modelId: 'fal/best', name: 'Best', level: 'refused' as const, when: ['Resolution: 4k'], text: 'fal.ai does not take "4k" for "resolution".', where: { path: '/best' } };
    const check = vi.spyOn(api, 'checkModels').mockResolvedValue({ at: 1, services: [{ id: 'fal', name: 'fal.ai', depth: 'whole', models: 45, requests: 400, findings: [finding] }, { id: 'heygen', name: 'HeyGen', depth: 'nothing', models: 0, requests: 0, note: 'It publishes nothing that could be compared.', findings: [] }] });
    expect(await say('check_models', {})).toBe('<material source="what the services publish">\nfal.ai: Of 45 models, 1 would be refused with some settings.\n- fal/best with Resolution: 4k: fal.ai does not take "4k" for "resolution".\nHeyGen: It publishes nothing that could be compared.\n</material>');
    expect(await say('check_models', { provider: 'fal' })).not.toContain('HeyGen');
    expect(check).toHaveBeenLastCalledWith('fal');
  });
});

describe('something for a hook', () => {
  it('needs no words of its own, and is there with its words when the call is over', async () => {
    const words = vi.spyOn(api, 'transcript').mockResolvedValue({ assetId: 'ast_line', language: 'en', provider: 'x', words: WORDS } as never);
    answers({ id: 'ast_line', kind: 'audio', hasTranscript: true });
    const text = await say('generate', { title: 'Voice', wait: true, items: [{ capability: 'voiceover', hookId: hook().id }] });
    expect(requests()).toMatchObject([{ prompt: LINE, name: `H1: ${LINE}` }]);
    expect(hook().voAssetId).toBe('ast_line');
    // Captions of an ad that is built next are made from them.
    expect(words).toHaveBeenCalledTimes(1);
    expect(useProjectStore.getState().transcripts.ast_line!.words).toHaveLength(3);
    expect(text).toBe(`"H1: ${LINE}": ready, ast_line, 1.60 s. It is on ${hook().id} now.`);
  });

  it('is named by its words, without the directions for the voice', async () => {
    answers({ id: 'ast_line', kind: 'audio' });
    await say('generate', { title: 'Voice', items: [{ capability: 'voiceover', hookId: hook().id, prompt: `[excited] Stop <#0.4#> scrubbing pans.` }] });
    expect(requests()).toMatchObject([{ prompt: '[excited] Stop <#0.4#> scrubbing pans.', name: `H1: ${LINE}` }]);
  });

  it('says which finished ads still have the recording before', async () => {
    vi.spyOn(api, 'transcript').mockImplementation(async (_project, assetId) => ({ assetId, language: 'en', provider: 'x', words: WORDS }) as never);
    const voice = async (id: string) => { answers({ id, kind: 'audio', hasTranscript: true }); return say('generate', { title: 'Voice', wait: true, items: [{ capability: 'voiceover', hookId: hook().id }] }); };
    expect(await voice('ast_first')).not.toContain('renew_ads');
    const { scriptId } = run('add_script', { title: 'Pans', beats: [{ role: 'hook', vo: 'Stop.', seconds: 2 }, { role: 'cta', overlay: 'Get the pan', seconds: 2 }] } as never)!.output as { scriptId: string };
    run('build_ads', { scriptIds: [scriptId], hookIds: [hook().id] } as never);
    expect(await voice('ast_second')).toMatch(new RegExp(`\\n1 finished ad still has older recordings: ${getProject().ad.variants[0]!.sequenceId}\\. renew_ads puts the new ones in\\.$`));
  });

  it('may be its voice and its picture at once', async () => {
    answers({ id: 'ast_line', kind: 'audio' }, { id: 'ast_pan', kind: 'image' });
    await say('generate', { title: 'First hook', wait: true, items: [{ capability: 'voiceover', hookId: hook().id }, { capability: 'text-to-image', prompt: 'A burned pan', hookId: hook().id }] });
    expect(hook()).toMatchObject({ voAssetId: 'ast_line', assetId: 'ast_pan' });
    answers({ id: 'ast_line2', kind: 'audio' }, { id: 'ast_pan2', kind: 'image' });
    const text = await say('generate', { title: 'Again', items: [{ capability: 'voiceover', hookId: hook().id }, { capability: 'text-to-image', prompt: 'A burned pan', hookId: hook().id }] });
    expect(text.match(new RegExp(`It goes to ${hook().id} when ready\\.`, 'g'))).toHaveLength(2);
    await vi.waitFor(() => expect(hook()).toMatchObject({ voAssetId: 'ast_line2', assetId: 'ast_pan2' }));
  });

  it('is refused before it costs anything when there is no such hook', async () => {
    await expect(say('generate', { title: 'Voice', items: [{ capability: 'voiceover', hookId: 'hok_gone' }] })).rejects.toMatchObject({ message: 'There is no hook or beat "hok_gone".', hint: 'get_studio lists them with their ids.' });
    expect(makeMany).not.toHaveBeenCalled();
  });

  it('does not say words that are not there any more, while a picture may still be what was wanted', async () => {
    answers({ id: 'ast_line', kind: 'audio' }, { id: 'ast_pan', kind: 'image' });
    const going = say('generate', { title: 'Voice', wait: true, items: [{ capability: 'voiceover', hookId: hook().id }, { capability: 'text-to-image', prompt: 'A burned pan', name: 'Pan', hookId: hook().id }] });
    run('set_hook', { hookId: hook().id, verbal: 'Never scrub again.' });
    const [line, picture] = (await going).split('\n');
    expect(line).toContain(`It is not on ${hook().id}, which was changed in the meantime.`);
    expect(picture).toContain(`It is on ${hook().id} now.`);
    expect(hook()).toMatchObject({ voAssetId: null, assetId: 'ast_pan' });
  });
});

it('says that something which is paid for is in the library when it cannot be laid down', async () => {
  answers({ id: 'ast_line', kind: 'audio' });
  const text = await say('generate', { title: 'Voice', wait: true, items: [{ capability: 'voiceover', prompt: 'Hello', name: 'Hello', place: { at: 0, trackId: 'trk_gone' } }] });
  expect(text).toMatch(/^"Hello": ready, ast_line, 1\.60 s\. It stays in the library: .*trk_gone/);
});

describe('looking for a voice', () => {
  const voice = (name: string, about: string, languages: string[]): Voice => ({ id: name.toLowerCase(), provider: 'elevenlabs', name, about, labels: {}, languages });
  beforeEach(() => void vi.spyOn(api, 'voices').mockResolvedValue([voice('Adam', 'deep male voice', ['en']), voice('Rachel', 'calm female voice', ['en']), voice('Greta', 'warm female voice', ['de', 'en'])]));
  const names = async (query: string) => (await say('get_voices', { query })).split('\n').flatMap((line) => /\) (\w+):/.exec(line)?.[1] ?? []);

  it('takes words as words, and languages by their names', async () => {
    expect(await names('male')).toEqual(['Adam']);
    expect(await names('german female')).toEqual(['Greta']);
    expect(await names('')).toHaveLength(3);
  });

  it('says so when none fits, and names the closest', async () => {
    expect(await say('get_voices', { query: 'german male' })).toMatch(/^No voice is described with all of these words\. .* These come closest:\n/);
    expect(await say('get_voices', { query: 'klingon' })).toMatch(/^No voice is described with these words\. .* These are there:\n/);
  });

  it('marks the one that speaks already, so that another one is another one', async () => {
    run('set_ad_settings', { voice: { provider: 'elevenlabs', voiceId: 'rachel' } } as never);
    expect((await say('get_voices', { query: 'female' })).split('\n')).toEqual(['rachel (elevenlabs) Rachel: calm female voice, SPEAKS IN THE ADS NOW', 'greta (elevenlabs) Greta: warm female voice']);
  });
});

describe('free music and sounds', () => {
  const piano: FreeSound = { id: 'opv_1', title: 'Quiet piano', author: 'Nia', source: 'Jamendo', seconds: 92, previewUrl: '', pageUrl: 'https://example.com/1', license: 'CC BY 4.0', credit: true, genres: ['ambient'] };
  const imported = () => vi.spyOn(api, 'importSound').mockImplementation(async (_project, id) => ({ assets: [makeAsset({ id: `ast_${id}`, kind: 'audio', name: 'Quiet piano', duration: 92, hasAudio: true, status: 'ready' })], bins: [], skipped: [] }));

  it('are found where footage is found, and are music or a sound in the library', async () => {
    open('edit');
    const search = vi.spyOn(api, 'freeSounds').mockResolvedValue({ items: [piano], page: 1, more: false });
    const text = await say('search_stock', { query: 'calm piano', kind: 'music' });
    expect(search).toHaveBeenCalledWith('calm piano', 'music', 'any', 1);
    expect(text).toContain('opv_1: Quiet piano (92 s, ambient, by Nia on Jamendo, CC BY 4.0: the post has to name the maker)');
    const get = imported();
    expect(await say('import_stock', { ids: ['opv_1'] })).toContain('ast_opv_1');
    expect(get).toHaveBeenCalledWith(getProject().id, 'opv_1', 'music');
    expect(getProject().assets.ast_opv_1!.role).toBe('music');
  });

  it('are only those that ask for no name in an ad, which has no place for one', async () => {
    const search = vi.spyOn(api, 'freeSounds').mockResolvedValue({ items: [{ ...piano, id: 'opv_2', license: 'CC0', credit: false }], page: 1, more: true });
    const text = await say('search_stock', { query: 'door', kind: 'sfx' });
    expect(search).toHaveBeenCalledWith('door', 'sfx', 'none', 1);
    expect(text).toMatch(/CC0\)\nMore on the next page\./);
    expect(text).not.toContain('name the maker');
    imported();
    await say('import_stock', { ids: ['opv_2'], role: 'sfx' });
    expect(getProject().assets.ast_opv_2!.role).toBe('sfx');
  });

  it('come from a search, not from an id somebody made up', async () => {
    const get = imported();
    await expect(say('import_stock', { ids: ['opv_77'] })).rejects.toMatchObject({ message: '"opv_77" is not from a search in this chat.' });
    expect(get).not.toHaveBeenCalled();
  });
});

it('leaves the open timeline alone when nothing asked for a place on it', async () => {
  answers({ id: 'ast_pan', kind: 'image' });
  await say('generate', { title: 'Picture', wait: true, items: [{ capability: 'text-to-image', prompt: 'A pan' }] });
  expect(getSequence().tracks.flatMap((t) => t.clips)).toEqual([]);
});
