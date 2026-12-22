import { makeAsset, makeProject } from '@cutroom/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api, ApiFailure, offline } = await import('../lib/api');
const { useApp } = await import('./app');
const { useProjectStore } = await import('./project');
const { dismissUpload, importFiles, useUploads } = await import('./uploads');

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

it('lets nobody wait for a file that was given up', async () => {
  vi.spyOn(api, 'upload').mockRejectedValue(offline());
  const made = importFiles([file('take.webm')]);
  await failed();
  dismissUpload(useUploads.getState().items[0]!.id);
  expect(await made).toEqual([]);
});
