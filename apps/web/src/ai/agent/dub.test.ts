import { emptyHistory, makeAsset, spokenLines, type ModelInfo, type ModelParam, type Voice } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MakeOptions, MakeRequest } from '../generate';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const { makeMany, translate } = vi.hoisted(() => ({ makeMany: vi.fn(), translate: vi.fn() }));
vi.mock('../generate', async (original) => ({
  ...(await original<object>()), makeMany,
  priceAll: async (requests: MakeRequest[]) => ({ total: requests.length / 100, quotes: requests.map(() => ({ explain: '', model: { name: 'Eleven' } })) }),
  mayCost: (title: string, lines: never[], { approve }: Required<Pick<MakeOptions, 'approve'>>) => (lines.length ? approve(title, lines) : true),
}));
vi.mock('../translate', async (original) => ({ ...(await original<object>()), translate }));

const { Film } = await import('../../review/testing');
const { api } = await import('../../lib/api');
const { useDub } = await import('../../editor/dub/work');
const { useApp } = await import('../../state/app');
const { getProject, getSequence, runByName, useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const VOICE: ModelParam = { key: 'voiceId', label: 'Voice', type: 'text', default: 'rachel' };
const MODEL: ModelInfo = { id: 'eleven/v4', provider: 'elevenlabs', capability: 'voiceover', name: 'Eleven', about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, params: [VOICE], price: { unit: 'thousand characters', usd: 0.08 }, available: true };
const voice = (id: string, name: string, languages: string[]): Voice => ({ id, provider: 'elevenlabs', name, about: `calm voice`, labels: {}, languages });

const approve = vi.fn(async () => true);
const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'German' };
const hands: Hands = {
  signal: new AbortController().signal, how, approve, propose: async () => ({ yes: true }), held: () => false, startOver: () => true,
  edit: (name, input, on) => runByName(name, input, { ...how, ...(on ? { on } : {}) }),
};
const connected = (anthropic: boolean) => useApp.setState({ models: [MODEL], settings: { providers: [{ id: 'anthropic', name: 'Claude', hasKey: anthropic }], defaults: {} } as never });
/** The words that were sent to be translated or to be spoken, call by call. */
const translated = () => (translate.mock.calls as [{ id: string; text: string }[], string, { have: Map<string, string> }][]).map(([rows, , { have }]) => rows.filter((r) => !have.has(r.id)).map((r) => r.text));
const spoken = () => (makeMany.mock.calls as [string, MakeRequest[]][]).map(([, requests]) => requests.map((r) => r.prompt!));
const lines = (id: string) => spokenLines(getProject().sequences[id]!).map(({ line }) => line.text);
const inGerman = () => Object.values(getProject().sequences).filter((s) => s.language === 'de');

/** The finished ad of the tests, and a second one with another title. */
let [first, second] = ['', ''];
beforeEach(() => {
  const film = Film.finished();
  first = film.seq.id;
  film.run('duplicate_sequence', {});
  second = film.seq.id;
  const title = film.seq.tracks.flatMap((t) => t.clips).find((c) => c.text?.text.includes('burning'))!;
  film.run('set_text', { clipIds: [title.id], text: 'Eggs without *tears*' });
  film.run('activate_sequence', { sequenceId: first });
  useProjectStore.setState({ status: 'ready', project: film.project, history: emptyHistory(), transcripts: film.transcripts as never, selection: [] });
  useDub.setState({ drafts: {}, language: null });
  connected(true);
  vi.spyOn(api, 'voices').mockResolvedValue([voice('rachel', 'Rachel', ['en']), voice('greta', 'Greta', ['de'])]);
  approve.mockClear().mockResolvedValue(true);
  translate.mockReset().mockImplementation(async (rows: { id: string; text: string }[], _language: string, { have }: { have: Map<string, string> }) => new Map(rows.filter((r) => !have.has(r.id)).map((r) => [r.id, `DE ${r.text}`])));
  makeMany.mockReset().mockImplementation(async (_title: string, requests: MakeRequest[]) => requests.map((r, i) => {
    const asset = makeAsset({ id: `ast_v${makeMany.mock.calls.length}_${i}`, kind: 'audio', name: 'Voice', duration: 1.5, hasAudio: true, status: 'ready', role: 'voiceover', loudness: -18, ai: { provider: 'elevenlabs', model: r.modelId!, capability: 'voiceover', prompt: r.prompt!, params: r.params! } });
    useProjectStore.setState((s) => ({ project: { ...s.project!, assets: { ...s.project!.assets, [asset.id]: asset } } }));
    return { status: 'fulfilled', value: { jobId: 'job', asset, done: Promise.resolve(asset) } };
  }));
});

it('speaks for free only with a voice of this computer that knows the language', async () => {
  useApp.setState({ models: [{ ...MODEL, id: 'local/scratch-voice', provider: 'local', free: true, price: null, params: [{ ...VOICE, default: '' }] }] });
  const own = (id: string, languages: string[]): Voice => ({ ...voice(id, id, languages), provider: 'local' });
  vi.spyOn(api, 'voices').mockResolvedValue([own('Samantha', ['en-US'])]);
  await expect(call('translate_timeline', { language: 'de' }, hands)).rejects.toMatchObject({ code: 'no_key', message: 'Voices in German need a key. None that is installed on this computer speaks it.' });
  vi.spyOn(api, 'voices').mockResolvedValue([own('Samantha', ['en-US']), own('Anna', ['de-DE'])]);
  const { text } = await call('translate_timeline', { language: 'de' }, hands);
  expect(text).toContain('Spoken by Anna');
  expect((makeMany.mock.calls as [string, MakeRequest[]][])[0]![1][0]!.params).toMatchObject({ voiceId: 'Anna' });
});

describe('several versions of an ad in another language', () => {
  it('share what is said in all of them: it is translated and spoken once, for one price', async () => {
    const { text } = await call('translate_timeline', { language: 'de', sequenceIds: [first, second] }, hands);
    const [a, b] = inGerman();
    expect([a!.madeFrom, b!.madeFrom]).toEqual([first, second]);
    expect(translated()[0]).toContain('My eggs kept *burning*');
    expect(translated()[1]).toEqual(['Eggs without *tears*']);
    expect(spoken()).toHaveLength(1);
    expect(new Set(spoken()[0]).size).toBe(spoken()[0]!.length);
    expect(lines(a!.id)).toEqual(lines(b!.id));
    expect(approve).toHaveBeenCalledTimes(1);
    // The first is seen, and the second does not repeat its lines.
    expect(getSequence().id).toBe(a!.id);
    expect(text).toContain(`(${b!.id}), made from ${second}`);
    expect(text.split('DE Nothing sticks to it any more.')).toHaveLength(2);
    expect(text).toContain('The other lines are the same as above.');
    expect(text).toContain('Spoken by Greta, calm voice.');
  });

  it('keep the words, also corrected ones, and the voice when one of them follows later', async () => {
    await call('translate_timeline', { language: 'de', voices: [{ voiceId: 'rachel' }], notes: 'informal' }, hands);
    const [a] = inGerman();
    const line = spokenLines(a!).at(-2)!;
    await call('correct_translation', { lines: [{ clipId: line.clip.id, text: 'Da klebt nichts.' }] }, hands);
    makeMany.mockClear();
    const { text } = await call('translate_timeline', { language: 'de', sequenceIds: [second] }, hands);
    const b = inGerman()[1]!;
    expect(lines(b.id)).toContain('Da klebt nichts.');
    expect(translated().at(-1)).toEqual(['Eggs without *tears*']);
    // Every line was spoken before.
    expect(spoken().flat()).toEqual([]);
    expect(text).toContain('Rachel, calm voice, not at home in German, so perhaps with an accent.');
  });

  it('take the place of the older ones when the original has changed, with the words that are right already', async () => {
    await call('translate_timeline', { language: 'de' }, hands);
    const [a] = inGerman();
    await call('correct_translation', { lines: [{ clipId: spokenLines(a!).at(-2)!.clip.id, text: 'Da klebt nichts.' }] }, hands);
    runByName('set_sequence', { sequenceId: a!.id, name: 'Für Österreich' }, {});
    // Somebody else goes on with the project, on another computer.
    useDub.setState({ drafts: {}, language: null });
    runByName('activate_sequence', { sequenceId: first }, {});
    makeMany.mockClear();
    const { text } = await call('translate_timeline', { language: 'de' }, hands);
    expect(inGerman().map((s) => [s.id, s.name])).toEqual([[a!.id, 'Für Österreich']]);
    expect(lines(a!.id)).toContain('Da klebt nichts.');
    // Only what is written in the picture is not known any more.
    expect(translated().at(-1)!.every((words) => !lines(first).includes(words))).toBe(true);
    expect(spoken().flat()).toEqual([]);
    expect(text).toContain('It took the place of the older translation');
  });

  it('go beside the older one when somebody has worked on that, or when that is wanted', async () => {
    await call('translate_timeline', { language: 'de' }, hands);
    const again = async (more: object = {}) => {
      runByName('activate_sequence', { sequenceId: first }, {});
      return (await call('translate_timeline', { language: 'de', ...more }, hands)).text;
    };
    expect(await again({ beside: true })).toContain('is still there.');
    expect(inGerman()).toHaveLength(2);
    runByName('add_marker', { at: 0.5, name: 'Slower here' }, {});
    expect(await again()).toContain('There is work of your own in it');
    expect(inGerman()).toHaveLength(3);
    expect(await again({ beside: false })).toContain('It took the place');
    expect(inGerman()).toHaveLength(3);
  });

  it('can be corrected in one go, and the open timeline stays open', async () => {
    await call('translate_timeline', { language: 'de', sequenceIds: [first, second] }, hands);
    const [a, b] = inGerman();
    const { clip } = spokenLines(a!)[0]!;
    await call('correct_translation', { lines: [{ clipId: clip.id, text: 'Alles war verbrannt.' }] }, hands);
    expect([lines(a!.id)[0], lines(b!.id)[0]]).toEqual(['Alles war verbrannt.', 'DE My pan used to burn every single egg.']);
    const answer = await call('correct_translation', { lines: [{ clipId: clip.id, text: 'Immer verbrannt.' }], everywhere: true }, hands);
    expect([lines(a!.id)[0], lines(b!.id)[0]]).toEqual(['Immer verbrannt.', 'Immer verbrannt.']);
    expect(spoken().filter((texts) => texts.includes('Immer verbrannt.'))).toHaveLength(1);
    expect(getSequence().id).toBe(a!.id);
    expect(answer).toMatchObject({ clipIds: [clip.id], sequenceId: a!.id });
  });

  it('are translated by whoever calls when Claude is not connected in the app: only what is new', async () => {
    connected(false);
    const missing = () => call('translate_timeline', { language: 'de', sequenceIds: [second] }, hands).then(() => null, (e: { hint: string }) => e.hint);
    expect(await missing()).toContain('My pan used to burn');
    const rows = (await missing())!.split('\n').filter((l) => /^\d+ \(/.test(l)).map((l, i) => `${i + 1}. DE ${l.split('): ')[1]}`);
    await call('translate_timeline', { language: 'de', sequenceIds: [second], translation: rows.join('\n') }, hands);
    const hint = await call('translate_timeline', { language: 'de', sequenceIds: [first] }, hands).then(() => '', (e: { hint: string }) => e.hint);
    expect(hint).toContain('My eggs kept *burning*');
    expect(hint).not.toContain('My pan used to burn');
  });

  it('are refused when it cannot be meant', async () => {
    await expect(call('translate_timeline', { language: 'de', sequenceIds: [first, second], translation: '1. Hallo' }, hands)).rejects.toThrow('belongs to one timeline');
    await call('translate_timeline', { language: 'de' }, hands);
    await expect(call('translate_timeline', { language: 'es' }, hands)).rejects.toMatchObject({ message: expect.stringContaining('is a translation itself'), hint: expect.stringContaining(first) });
    await expect(call('correct_translation', { lines: [{ clipId: getProject().sequences[first]!.tracks.flatMap((t) => t.clips)[0]!.id, text: 'x' }] }, hands)).rejects.toThrow('is not a line of a translation');
  });

  it('are not made when the person says no, and the words are kept', async () => {
    approve.mockResolvedValue(false);
    const { text } = await call('translate_timeline', { language: 'de', sequenceIds: [first, second] }, hands);
    expect(text).toContain('said no to this price');
    expect(inGerman()).toEqual([]);
    approve.mockResolvedValue(true);
    translate.mockClear();
    await call('translate_timeline', { language: 'de', sequenceIds: [first, second] }, hands);
    expect(translate).not.toHaveBeenCalled();
  });
});
