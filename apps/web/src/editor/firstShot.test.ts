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

it('has nothing to say when somebody chose the shape', () => {
  const stop = watchFirstShot();
  run('set_sequence', { aspect: '1:1' });
  run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
  expect(frame()).toEqual([1080, 1080, 30]);
  expect(useApp.getState().toasts).toEqual([]);
  stop();
});
