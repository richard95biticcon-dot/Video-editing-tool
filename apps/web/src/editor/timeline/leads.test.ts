import { allClips, clipEnd, findClip, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {} });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getSequence, run, undo, useProjectStore } = await import('../../state/project');
const { leadEntries, sayStep, stepEntries, stepsOf } = await import('./leads');

let [a, b, still] = ['', '', ''];
const clip = (id: string) => findClip(getSequence(), id)!.clip;
const spans = (role: string) => getSequence().tracks.find((t) => t.role === role)?.clips.map((c) => [c.start, clipEnd(c)]);
const sounds = () => allClips(getSequence()).map((c) => c.clip).filter((c) => c.kind === 'audio');
interface Entry { label: string; checked?: boolean; disabled?: boolean; run(): void }
const entries = (id: string) => leadEntries(clip(id), findClip(getSequence(), id)!.track) as Entry[];
const state = (id: string) => entries(id).map((e) => `${e.label[0]}${e.checked ? ' on' : ''}${e.disabled ? ' off' : ''}`);

/** Two shots in which somebody speaks, and a still behind them. */
beforeEach(() => {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return (result.output as { clipId: string }).clipId;
  };
  step('add_assets', { assets: [
    makeAsset({ id: 'ast_talk', kind: 'video', name: 'talk.mp4', duration: 60, fps: 30, hasAudio: true }),
    makeAsset({ id: 'ast_still', kind: 'image', name: 'still.png', width: 1080, height: 1080 }),
  ] });
  [a, b] = [10, 20].map((from) => step('add_clip', { assetId: 'ast_talk', from, to: from + 4 })) as [string, string];
  still = step('add_clip', { assetId: 'ast_still', duration: 2, mode: 'append' });
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null });
});

it('makes a J cut at the start of a shot and an L cut at its end, and takes them back when pressed again', () => {
  expect([state(a), state(b)]).toEqual([['J off', 'L'], ['J', 'L']]);
  entries(b)[0]!.run();
  // The picture comes half a second after the sound.
  expect([spans('main'), spans('voice')]).toEqual([[[0, 135], [135, 240], [240, 300]], [[0, 120], [120, 240]]]);
  expect(state(b)).toEqual(['J on', 'L']);
  entries(b)[0]!.run();
  expect(spans('main')).toEqual([[0, 120], [120, 240], [240, 300]]);
  entries(a)[1]!.run();
  expect(spans('main')).toEqual([[0, 105], [105, 240], [240, 300]]);
  expect(state(a)).toEqual(['J off', 'L on']);
});

it('turns an L cut into a J cut in one step', () => {
  entries(a)[1]!.run();
  entries(b)[0]!.run();
  expect(spans('main')).toEqual([[0, 135], [135, 240], [240, 300]]);
  expect(state(b)[0]).toBe('J on');
});

it('moves the sound when it was asked for on the sound', () => {
  run('detach_audio', { clipId: a });
  run('detach_audio', { clipId: b });
  const [, second] = sounds();
  entries(second!.id)[0]!.run();
  expect([spans('main'), spans('voice')]).toEqual([[[0, 120], [120, 240], [240, 300]], [[0, 105], [105, 240]]]);
  expect([state(second!.id)[0], state(b)[0]]).toEqual(['J on', 'J on']);
});

it('offers nothing where nobody is heard', () => {
  run('delete_clips', { clipIds: [b], ripple: 'all' });
  run('set_asset', { assetIds: ['ast_talk'], name: 'talk' });
  expect(state(still)).toEqual(['J']);
  run('delete_clips', { clipIds: [a], ripple: 'all' });
  expect(state(still)).toEqual([]);
});

it('says how far a sound is from its picture, and brings it back', () => {
  run('detach_audio', { clipId: b });
  const [sound] = sounds();
  expect(stepEntries([sound!])).toEqual([]);
  run('move_clips', { clipIds: [sound!.id], by: 0.2, alone: true });
  expect([...stepsOf(getSequence())]).toEqual([[sound!.id, 6]]);
  expect([sayStep(6), sayStep(-1)]).toEqual(['Heard 6 frames later than its picture. Click to bring it back into step.', 'Heard 1 frame sooner than its picture. Click to bring it back into step.']);
  (stepEntries(sounds())[0] as Entry).run();
  expect([spans('voice'), stepsOf(getSequence()).size]).toEqual([[[120, 240]], 0]);
  undo();
  expect(stepsOf(getSequence()).size).toBe(1);
});
