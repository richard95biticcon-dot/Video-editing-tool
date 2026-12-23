import { makeAsset, makeProject, type Asset } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const measure = vi.hoisted(() => vi.fn((id: string) => (id.startsWith('broken') ? Promise.reject(new Error('It cannot be read.')) : Promise.resolve())));
vi.mock('./actions', () => ({ measure }));
vi.mock('./shots', () => ({ orStopped: (work: Promise<unknown>) => work }));

const { run, useProjectStore } = await import('../state/project');
const { ensureRhythm, unknownIn, watchSongs } = await import('./rhythm');

const file = (id: string, kind: Asset['kind'], more: Partial<Asset> = {}) => makeAsset({ id, kind, name: `${id}.mp4`, duration: 60, hasAudio: true, status: 'ready', ...more });
const open = (...files: Asset[]) => useProjectStore.setState({ project: { ...makeProject('Test', 'edit'), assets: Object.fromEntries(files.map((f) => [f.id, f])) } });
beforeEach(() => { measure.mockClear(); });

it('asks for what is not known yet, and not again for a sound that has no beat', () => {
  expect(unknownIn(file('film', 'video'))).toEqual(['worth', 'scenes']);
  expect(unknownIn(file('film', 'video', { worth: { step: 0.5, scores: [], along: [] } }))).toEqual(['scenes']);
  expect(unknownIn(file('song', 'audio'))).toEqual(['beats', 'repeats']);
  expect([file('rain', 'audio', { beats: [] }), file('talk', 'video', { duration: 3600 }), file('new', 'video', { status: 'processing' }), file('photo', 'image')].map(unknownIn)).toEqual([[], [], [], []]);
});

it('listens to a song once, as soon as it lies on the timeline, and to nothing that is said', () => {
  open(file('song one', 'audio'), file('voice one', 'audio', { role: 'voiceover' }));
  const stop = watchSongs();
  expect(measure).not.toHaveBeenCalled();
  run('add_clip', { assetId: 'voice one', at: 0, role: 'voice' });
  const { clipId } = run('add_clip', { assetId: 'song one', at: 0, role: 'music' })!.output;
  run('move_clips', { clipIds: [clipId], by: 1 });
  expect(measure.mock.calls).toEqual([['song one', ['beats', 'repeats']]]);
  stop();
});

it('goes on when one of the files cannot be measured', async () => {
  open(file('broken film', 'video'), file('film two', 'video'));
  const done = vi.fn();
  await ensureRhythm(['broken film', 'film two', 'film two', 'gone'], { onDone: done });
  expect([measure.mock.calls.map(([id]) => id), done.mock.calls.length]).toEqual([['broken film', 'film two'], 2]);
  await ensureRhythm(['broken film']);
  expect(measure).toHaveBeenCalledTimes(2);
});
