import { makeAsset, makeProject, type Transcript } from '@cutroom/core';
import { beforeEach, expect, test, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: { addEventListener: () => undefined, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, location: { origin: 'http://127.0.0.1' } },
    document: { addEventListener: () => undefined, visibilityState: 'visible' }, localStorage: { getItem: () => null, setItem: () => undefined }, location: { pathname: '/', host: '127.0.0.1' },
  });
});
const kept = vi.hoisted(() => new Map<string, unknown>());
const told = vi.hoisted(() => vi.fn());
vi.mock('../local', () => ({ tellVoices: told }));
vi.mock('../lib/api', async (whole) => ({
  ...(await whole<object>()),
  api: {
    saveTranscript: (_: string, id: string, transcript: unknown) => (kept.set(id, transcript), Promise.resolve()),
    transcript: (_: string, id: string) => Promise.resolve(kept.get(id)),
    saveProject: () => new Promise(() => undefined),
  },
}));

const { addVoices, tellVoicesIn, withVoices } = await import('./apart');
const { getProject, run, undo, useProjectStore } = await import('../state/project');

const said = (speaker?: string): Transcript => ({
  assetId: 'ast_talk', language: 'en', provider: 'test',
  words: ['Are', 'you', 'awake?', 'Barely.'].map((text, i) => ({ text, start: i, end: i + 0.8, ...(speaker ? { speaker } : {}) })),
});
const names = () => useProjectStore.getState().transcripts.ast_talk!.words.map((w) => w.speaker);
const work = { signal: new AbortController().signal, progress: () => undefined };
const asset = () => getProject().assets.ast_talk!;

beforeEach(() => {
  told.mockReset();
  kept.clear();
  const project = makeProject('Talk', 'edit');
  project.assets.ast_talk = makeAsset({ id: 'ast_talk', name: 'talk.wav', kind: 'audio', hasAudio: true, duration: 4 });
  useProjectStore.setState({ project, transcripts: { ast_talk: said() } });
});

test('voices get the numbers that services give them, and one alone gets none', () => {
  expect(withVoices(said('Speaker 9'), { who: [0, 0, 0, 1], voices: 2, alike: false }).words.map((w) => w.speaker)).toEqual(['Speaker 1', 'Speaker 1', 'Speaker 1', 'Speaker 2']);
  expect(withVoices(said('Speaker 9'), { who: [0, 0, 0, 0], voices: 1, alike: false }).words.some((w) => 'speaker' in w)).toBe(false);
});

test('new words are only saved again when there are voices to add', async () => {
  told.mockResolvedValueOnce({ who: [0, 0, 0, 0], voices: 1, alike: false });
  await addVoices(asset(), said(), undefined, work);
  expect(kept.size).toBe(0);
  told.mockResolvedValueOnce({ who: [0, 0, 0, 1], voices: 2, alike: false });
  await addVoices(asset(), said(), 2, work);
  expect(names()).toEqual(['Speaker 1', 'Speaker 1', 'Speaker 1', 'Speaker 2']);
  expect(told.mock.lastCall![2]).toBe(2);
});

test('telling voices apart again takes the names of this recording away, and undo brings names and voices back', async () => {
  told.mockResolvedValueOnce({ who: [0, 0, 0, 1], voices: 2, alike: false });
  await tellVoicesIn('ast_talk');
  run('name_speaker', { speaker: 'Speaker 2', name: 'Ruth', assetId: 'ast_talk' });
  expect(getProject().voices?.ast_talk).toHaveLength(1);
  told.mockResolvedValueOnce({ who: [0, 1, 1, 2], voices: 3, alike: true });
  const again = await tellVoicesIn('ast_talk', { people: 3 });
  expect(again).toMatchObject({ voices: 3, alike: true });
  expect(getProject().voices?.ast_talk ?? []).toEqual([]);
  expect(names()).toEqual(['Speaker 1', 'Speaker 2', 'Speaker 2', 'Speaker 3']);
  again.undo();
  await vi.waitFor(() => expect(names()).toEqual(['Speaker 1', 'Speaker 1', 'Speaker 1', 'Speaker 2']));
  expect(getProject().voices?.ast_talk).toHaveLength(1);
  undo();
  expect(getProject().voices?.ast_talk ?? []).toEqual([]);
});

test('says what is missing: words, or enough of them', async () => {
  told.mockResolvedValueOnce(null);
  await expect(tellVoicesIn('ast_talk', { people: 4 })).rejects.toMatchObject({ message: 'Too little is said in "talk.wav" to tell 4 voices apart.' });
  useProjectStore.setState({ transcripts: {} });
  await expect(tellVoicesIn('ast_talk')).rejects.toMatchObject({ code: 'no_words' });
});
