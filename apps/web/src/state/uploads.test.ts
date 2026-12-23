import { makeAsset, makeProject, type Transcript } from '@cutroom/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api, ApiFailure, offline } = await import('../lib/api');
const { useApp } = await import('./app');
const { useProjectStore } = await import('./project');
const { dismissUpload, giveTranscript, importFiles, useUploads } = await import('./uploads');

const file = (name: string) => ({ file: new File(['sound and picture'], name) });
const arrived = (name: string) => ({ assets: [makeAsset({ id: `ast_${name}`, kind: 'video', name })], bins: [], skipped: [] });
const failed = () => vi.waitFor(() => expect(useUploads.getState().items.map((u) => u.status)).toContain('failed'));

beforeEach(() => {
  useProjectStore.setState({ project: makeProject('Test', 'edit') });
  useApp.setState({ connected: true, toasts: [] });
});
afterEach(() => vi.restoreAllMocks());

it('sends a file again once the server is back, without being asked', async () => {
  const send = vi.spyOn(api, 'upload').mockRejectedValueOnce(offline()).mockResolvedValue(arrived('take'));
  const made = importFiles([file('take.webm')]);
  await failed();
  useApp.setState({ connected: false });
  expect(send).toHaveBeenCalledTimes(1);
  useApp.setState({ connected: true });
  expect((await made).map((a) => a.name)).toEqual(['take']);
  expect(useUploads.getState().items).toEqual([]);
  expect(useApp.getState().toasts).toEqual([]);
});

it('says once that files could not be added, and tries all of them again from there', async () => {
  const full = new ApiFailure('disk', 'The disk is full.', 'Free some space, then try again.', 507);
  vi.spyOn(api, 'upload').mockRejectedValueOnce(full).mockRejectedValueOnce(full).mockImplementation((_, __, name) => Promise.resolve(arrived(name)));
  const made = importFiles([file('one.mp4'), file('two.mp4')]);
  await vi.waitFor(() => expect(useUploads.getState().items.filter((u) => u.status === 'failed')).toHaveLength(2));
  // A server that comes back has nothing to do with it.
  useApp.setState({ connected: false });
  useApp.setState({ connected: true });
  expect(useUploads.getState().items.every((u) => u.status === 'failed')).toBe(true);
  const { toasts } = useApp.getState();
  expect(toasts.map((t) => [t.title, t.detail])).toEqual([['"one.mp4" could not be added.', 'The disk is full. Free some space, then try again.']]);
  toasts[0]!.action!.run();
  expect((await made).map((a) => a.name)).toEqual(['one.mp4', 'two.mp4']);
});

it('gives a transcript that comes alone to the recording that is open, when none has its name, and says so', async () => {
  const nobody = { assets: [], bins: [], skipped: [{ name: 'final v2.srt', reason: 'There is no recording with this name.' }] };
  vi.spyOn(api, 'upload').mockImplementation((_, __, name) => Promise.resolve(name.endsWith('.srt') ? structuredClone(nobody) : arrived(name)));
  vi.spyOn(api, 'transcript').mockResolvedValue({ assetId: 'ast_talk', language: 'und', provider: 'file', words: [{ text: 'Hello.', start: 0, end: 1, speaker: 'Maya' }, { text: 'Hi.', start: 1, end: 2, speaker: 'Tom' }] });
  const give = vi.spyOn(api, 'giveTranscript').mockResolvedValue({ asset: makeAsset({ id: 'ast_talk', kind: 'video', name: 'talk.mp4', hasTranscript: true }) });
  expect((await importFiles([file('final v2.srt')], { wordsFor: 'ast_talk' })).map((a) => a.id)).toEqual(['ast_talk']);
  await vi.waitFor(() => expect(useApp.getState().toasts.map((t) => [t.title, t.detail])).toEqual([['"final v2.srt" is the transcript of "talk.mp4" now.', '2 words, said by Maya and Tom.']]));
  // Beside other files it may belong to one of those.
  await importFiles([file('final v2.srt'), file('new.mp4')], { wordsFor: 'ast_talk' });
  expect(give).toHaveBeenCalledTimes(1);
  expect(useApp.getState().toasts.at(-1)).toMatchObject({ title: '"final v2.srt" was left out.', detail: 'There is no recording with this name.' });
});

it('leaves a way back to the words a recording had, and to what was corrected in them', async () => {
  const say = (...words: string[]): Transcript => ({ assetId: 'ast_talk', language: 'en', provider: 'x', words: words.map((text, i) => ({ text, start: i, end: i + 0.8 })) });
  const asset = makeAsset({ id: 'ast_talk', kind: 'video', name: 'talk.mp4', hasTranscript: true });
  const fixes = { 'ast_talk:2': 'Okafor', 'ast_talk:4': 'Maja' };
  let kept = say('Hello', 'Tom', 'O\'Caffer', 'and', 'Maya');
  useProjectStore.setState({ project: { ...makeProject('Test', 'edit'), assets: { ast_talk: asset }, fixes }, transcripts: { ast_talk: kept } });
  vi.spyOn(api, 'transcript').mockImplementation(() => Promise.resolve(kept));
  vi.spyOn(api, 'giveTranscript').mockImplementation(() => (kept = say('Tom', 'and', 'Maya'), Promise.resolve({ asset })));
  vi.spyOn(api, 'saveTranscript').mockImplementation((_, __, transcript) => (kept = transcript, Promise.resolve({ asset })));
  await giveTranscript('ast_talk', file('descript.srt').file);
  expect(useProjectStore.getState().project!.fixes).toEqual({ 'ast_talk:2': 'Maja' });
  useApp.getState().toasts.at(-1)!.action!.run();
  await vi.waitFor(() => expect(useApp.getState().toasts.at(-1)!.title).toBe('The old words are back.'));
  expect(useProjectStore.getState().transcripts.ast_talk!.words).toHaveLength(5);
  expect(useProjectStore.getState().project!.fixes).toEqual(fixes);
});

const TEXT = 'This is a text file, not media.';
const CUT_OFF = 'This recording is incomplete: its index is missing. Copy the file again.';
/** The server leaves these out and takes everything else. */
const leaves = (reasons: Record<string, string>) => vi.spyOn(api, 'upload').mockImplementation((_, __, name) => Promise.resolve(reasons[name] ? { assets: [], bins: [], skipped: [{ name, reason: reasons[name] }] } : arrived(name)));
const said = () => useApp.getState().toasts.map((t) => [t.tone, t.title, t.detail]);

it('says why a film could not be used, apart from the notes that lay beside it', async () => {
  leaves({ 'IMG_2044.MOV': CUT_OFF, 'notes.txt': TEXT, 'plan.md': TEXT });
  expect(await importFiles(['IMG_2041.MOV', 'IMG_2044.MOV', 'notes.txt', 'plan.md'].map(file))).toHaveLength(1);
  expect(said()).toEqual([['info', '2 files left out.', `notes.txt and plan.md. ${TEXT}`], ['error', '"IMG_2044.MOV" was left out.', CUT_OFF]]);
});

it('does not say the same thing for every file, nor more than a person can read', async () => {
  const names = Array.from({ length: 7 }, (_, i) => `IMG_${i + 1}.MOV`);
  leaves({ ...Object.fromEntries(names.map((name) => [name, CUT_OFF])), 'a.pdf': 'A PDF.', 'b.zip': 'An archive.', 'c.fig': 'A Figma file.', 'd.txt': TEXT });
  await importFiles([...names, 'a.pdf', 'b.zip', 'c.fig', 'd.txt'].map(file));
  expect(said()).toEqual([
    ['info', '2 files left out.', 'c.fig and d.txt.'], ['info', '"a.pdf" was left out.', 'A PDF.'], ['info', '"b.zip" was left out.', 'An archive.'],
    ['error', '7 files left out.', `IMG_1.MOV, IMG_2.MOV, IMG_3.MOV, IMG_4.MOV and 3 more. ${CUT_OFF}`],
  ]);
});

it('takes a photo that the camera saved twice only once', async () => {
  leaves({});
  expect((await importFiles(['IMG_1.CR3', 'IMG_1.JPG', 'IMG_2.CR3'].map(file))).map((a) => a.name)).toEqual(['IMG_1.JPG', 'IMG_2.CR3']);
  expect(said()).toEqual([['info', '"IMG_1.CR3" was left out.', 'The finished photo of the same name lies beside it, and that one was taken.']]);
});

it('lets nobody wait for a file that was given up', async () => {
  vi.spyOn(api, 'upload').mockRejectedValue(offline());
  const made = importFiles([file('take.webm')]);
  await failed();
  dismissUpload(useUploads.getState().items[0]!.id);
  expect(await made).toEqual([]);
});
