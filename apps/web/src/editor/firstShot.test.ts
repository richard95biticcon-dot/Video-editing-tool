import { emptyHistory, makeAsset, startProject } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { useApp } = await import('../state/app');
const { getSequence, run, useProjectStore } = await import('../state/project');
const { watchFirstShot } = await import('./firstShot');

const asset = makeAsset({ id: 'ast_wide', kind: 'video', name: 'talk.mp4', duration: 60, width: 1280, height: 720, fps: 25, hasAudio: true, status: 'ready' });
const frame = () => [getSequence().width, getSequence().height, getSequence().fps];

beforeEach(() => {
  useApp.setState({ toasts: [] });
  useProjectStore.setState({ status: 'ready', project: { ...startProject('edit'), assets: { ast_wide: asset } }, history: emptyHistory() });
});

it('says which shape the first shot gave the video, and offers the one it had', () => {
  const stop = watchFirstShot();
  run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
  const [said] = useApp.getState().toasts;
  expect(said).toMatchObject({ title: 'The video is 16:9 now, like its first shot.', detail: '1920 × 1080, 25 frames per second.', action: { label: 'Keep it 9:16' } });
  said!.action!.run();
  expect(frame()).toEqual([1080, 1920, 25]);
  expect(useApp.getState().toasts).toHaveLength(1);
  stop();
});

/** One wide film between a lot of upright ones. */
const phone = makeAsset({ id: 'ast_tall', kind: 'video', name: 'IMG_2041.MOV', duration: 90, width: 1080, height: 1920, fps: 30, status: 'ready' });
const withPhone = () => useProjectStore.setState((s) => ({ project: { ...s.project!, assets: { ast_wide: asset, ast_tall: phone } } }));

it('says so when most films are upright and the first shot is not, and offers its shape', () => {
  withPhone();
  const stop = watchFirstShot();
  run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
  expect(frame()).toEqual([1080, 1920, 30]);
  const [said] = useApp.getState().toasts;
  expect(said).toMatchObject({ title: 'The video stays 9:16, like most of your films.', action: { label: 'Make it 16:9' } });
  // The button is still there when the message is gone, and does nothing twice.
  useApp.setState({ toasts: [] });
  const { past } = useProjectStore.getState().history;
  useApp.getState().said[0]!.action!.run();
  useApp.getState().said[0]!.action!.run();
  expect(frame()).toEqual([1920, 1080, 30]);
  expect(useProjectStore.getState().history.past).toHaveLength(past.length + 1);
  stop();
});

it('leaves it to an assistant what becomes of a shot in another shape', () => {
  withPhone();
  const stop = watchFirstShot();
  run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 }, { actor: 'ai' });
  expect(useApp.getState().toasts).toEqual([]);
  stop();
});

it('has nothing to say when somebody chose the shape', () => {
  const stop = watchFirstShot();
  run('set_sequence', { aspect: '1:1' });
  run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
  expect(frame()).toEqual([1080, 1080, 30]);
  expect(useApp.getState().toasts).toEqual([]);
  stop();
});
