import { allClips, emptyHistory, makeAsset, makeProject } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
const engine = vi.hoisted(() => ({ heard: 0, whenAsked: () => {} }));
vi.mock('@cutroom/engine', () => ({
  renderMix: () => Promise.resolve(engine.whenAsked()),
  // The second recording is much quieter than the first.
  measureLoudness: () => ({ integrated: engine.heard++ ? -30 : -16, loudest: -12 }),
}));

const { getProject, run, undo, useProjectStore } = await import('../state/project');
const { useApp } = await import('../state/app');
const { balanceSound } = await import('./sound');

const steps = () => useProjectStore.getState().history.past.length;
const volumes = (sequenceId: string) => allClips(getProject().sequences[sequenceId]!).map(({ clip }) => clip.audio.volume);
let [asked, other] = ['', ''];

beforeEach(() => {
  const assets = Object.fromEntries(['ast_loud', 'ast_quiet'].map((id) => [id, makeAsset({ id, kind: 'audio', role: 'voiceover', name: `${id}.wav`, duration: 5, hasAudio: true })]));
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'ad', { assets }), history: emptyHistory(), transcripts: {}, selection: [], focus: null });
  Object.assign(engine, { heard: 0, whenAsked: () => {} });
  asked = getProject().activeSequenceId;
  for (const [i, assetId] of ['ast_loud', 'ast_quiet'].entries()) run('add_clip', { assetId, at: i * 5 }, { strict: true });
  other = run('duplicate_sequence', { sequenceId: asked, name: 'Other' }, { strict: true })!.output.sequenceId;
  run('activate_sequence', { sequenceId: asked }, { strict: true });
});

it('balances the timeline it was asked for, also when another one is opened while it listens', async () => {
  const [before, first] = [volumes(asked), steps()];
  engine.whenAsked = () => void run('activate_sequence', { sequenceId: other }, { strict: true });
  await balanceSound();
  expect(volumes(asked)).not.toEqual(before);
  expect([volumes(other), getProject().activeSequenceId]).toEqual([before, other]);
  expect(useApp.getState().toasts.at(-1)?.title).toBe(`In "${getProject().sequences[asked]!.name}": The sound is balanced.`);
  expect(steps()).toBe(first + 1);
  undo();
  expect([volumes(asked), getProject().activeSequenceId]).toEqual([before, other]);
});

it('says so when the timeline is gone by then', async () => {
  engine.whenAsked = () => {
    engine.whenAsked = () => {};
    run('activate_sequence', { sequenceId: other }, { strict: true });
    run('delete_sequence', { sequenceId: asked }, { strict: true });
  };
  await expect(balanceSound()).resolves.toBeNull();
  expect(useApp.getState().toasts.at(-1)?.title).toBe('The timeline this was for has been deleted, so nothing was changed.');
});
