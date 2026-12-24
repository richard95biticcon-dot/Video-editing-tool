import { emptyHistory, makeAsset, makeProject, type Transcript } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, getSequence, run, undo, useProjectStore } = await import('../../../state/project');
const { useApp } = await import('../../../state/app');
const { cutEverywhere, tellStillSaid, videosSaying } = await import('./elsewhere');

const words = 'We open at midnight. It costs twelve dollars this week. Then people come in.'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.8 }));
const talk: Transcript = { assetId: 'talk', language: 'en', provider: 'x', words };
const PRICE = [{ assetId: 'talk', from: 4, to: 9 }];
const messages = () => useApp.getState().toasts.map(({ title, detail, action }) => [title, detail, action?.label]);
const quiet = () => useApp.setState({ toasts: [] });
const lock = (locked: boolean) => run('set_track', { trackId: getSequence().tracks.find((t) => t.role === 'main')!.id, locked });

beforeEach(() => {
  const project = makeProject('Halden', 'clip');
  project.assets.talk = makeAsset({ id: 'talk', kind: 'video', name: 'talk.mp4', duration: 20, width: 1080, height: 1920, fps: 30, hasAudio: true, hasTranscript: true });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), selection: [], transcripts: { talk }, focus: null });
  run('set_sequence', { name: 'A' });
  run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 14 });
  for (const name of ['B', 'C']) run('duplicate_sequence', { sequenceId: getSequence().id, name });
  quiet();
});

it('cuts a sentence out of every video, and tells where that is locked', () => {
  expect(videosSaying(PRICE)).toEqual({ names: ['A', 'B', 'this one'], locked: 0 });
  run('activate_sequence', { sequenceId: Object.values(getProject().sequences).find((s) => s.name === 'B')!.id });
  lock(true);
  expect(videosSaying(PRICE)).toEqual({ names: ['A', 'C', 'this one'], locked: 1 });
  quiet();
  expect(cutEverywhere(PRICE)).toBe(true);
  expect(messages()).toEqual([['Cut out of 2 videos.', 'A and C. Still said in "B", on a track that is locked.', 'Undo']]);
  quiet();
  expect(tellStillSaid(PRICE)).toBe(true);
  expect(messages()).toEqual([['Cut out, but it is said once more in this video.', 'The film or the voice is locked there. Unlock it to cut that out as well.', undefined]]);
  quiet();
  expect(cutEverywhere(PRICE)).toBe(false);
  expect(messages()).toEqual([['They are said on tracks that are locked.', 'Unlock "Main" in "B" first.', undefined]]);
  undo();
  expect(videosSaying(PRICE).names).toHaveLength(3);
});

it('offers after one cut to go on with the others, as far as they are not locked', () => {
  run('cut_words', { words: PRICE });
  quiet();
  expect(tellStillSaid(PRICE)).toBe(true);
  expect(messages()).toEqual([['Cut out here. It is still said in 2 other videos.', 'A and B.', 'Cut it out everywhere']]);
  // An "um" is cut for its sound.
  expect(tellStillSaid([{ assetId: 'talk', from: 0, to: 1 }])).toBe(false);
});
