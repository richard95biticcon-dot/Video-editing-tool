import { allClips, emptyHistory, makeAsset, makeProject, type Asset } from '@cutroom/core';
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

const measured = vi.hoisted(() => ({ asked: [] as [string, string[]][], voiced: {} as Record<string, number> }));
vi.mock('./actions', async () => {
  const { mergeAsset, getProject } = await import('../state/project');
  return {
    measure: (id: string, what: string[]) => {
      measured.asked.push([id, what]);
      mergeAsset({ ...getProject().assets[id]!, ...(measured.voiced[id] !== undefined && { voiced: measured.voiced[id] }) } as Asset);
      return Promise.resolve();
    },
  };
});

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

it('listens first whether somebody speaks in shots that nobody knows about, once for each file', async () => {
  const film = (id: string, more: Partial<Asset> = {}) => [id, makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 5, width: 1080, height: 1920, hasAudio: true, ...more })] as const;
  const assets = Object.fromEntries([film('ast_hill'), film('ast_talk'), film('ast_known', { voiced: 0.9 }), film('ast_street', { role: 'broll' })]);
  useProjectStore.setState({ project: { ...getProject(), assets: { ...getProject().assets, ...assets } } });
  for (const assetId of Object.keys(assets)) run('add_clip', { assetId, role: 'main', mode: 'append' }, { strict: true });
  Object.assign(measured, { asked: [], voiced: { ast_hill: 0, ast_talk: 0.8 } });
  await balanceSound();
  expect(measured.asked).toEqual([['ast_hill', ['silence']], ['ast_talk', ['silence']]]);
  const volume = (id: string) => allClips(getProject().sequences[asked]!).find(({ clip }) => clip.assetId === id)!.clip.audio.volume;
  // The hill measures -16 and runs below a recording: it goes 18 dB under the voices, which come out at -18. Whoever speaks is turned up as far as it goes.
  expect([volume('ast_hill'), volume('ast_talk')]).toEqual([-20, 12]);
  await balanceSound();
  expect(measured.asked).toHaveLength(2);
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
