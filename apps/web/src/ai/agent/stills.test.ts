import { makeAsset, makeProject, runCommand, stillsOf } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('@cutroom/engine', async (original) => ({ ...(await original<object>()), renderPixels: async () => [{ data: new Uint8ClampedArray(1600).fill(255), width: 20, height: 20 }], renderStills: async () => [new Blob(['png'])] }));

const { api } = await import('../../lib/api');
const { getProject, useProjectStore } = await import('../../state/project');
const { useStills } = await import('../../editor/stills/store');
const { seek } = await import('../../state/transport');
const { aroundTools } = await import('./around');
const { stillTools } = await import('./stills');

const tools = [...aroundTools, ...stillTools];
const call = async (name: string, input: unknown): Promise<{ text: string }> => {
  const found = tools.find((t) => t.name === name)!;
  return found.run(found.input.parse(input), { signal: new AbortController().signal } as never) as { text: string };
};

beforeEach(() => {
  let project = makeProject('Kettle', 'edit', { assets: { ast_shot: makeAsset({ id: 'ast_shot', kind: 'video', name: 'shot.mp4', duration: 20, hasVideo: true }) } });
  ({ project } = runCommand(project, 'add_clip', { assetId: 'ast_shot', at: 0, duration: 4 }));
  useProjectStore.setState({ status: 'ready', project, client: null, selection: [] });
  useStills.setState({ open: false, on: true, assetId: null });
  let made = 0;
  vi.spyOn(api, 'upload').mockImplementation(async (_, __, name) => ({ assets: [makeAsset({ id: `still_${++made}`, kind: 'image', name: name!, role: 'reference' })], bins: [], skipped: [] }));
});

it('keeps each frame once, and none after the end', async () => {
  const { text } = await call('keep_still', { at: [1, 1.01, 99] });
  expect(text).toBe('Kept: still_1 at 1.00 s, still_2 at 3.97 s.');
  expect(stillsOf(getProject()).map((s) => s.still!.frame).sort()).toEqual([119, 30]);
});

it('keeps the frame at the playhead when no time is named', async () => {
  seek(45);
  expect((await call('keep_still', {})).text).toContain('at 1.50 s');
});

it('says so when there is nothing on the timeline', async () => {
  useProjectStore.setState({ project: makeProject('Empty', 'edit') });
  await expect(call('keep_still', {})).rejects.toThrow('no frame to keep');
});

it('lays a picture over the preview and takes it away, and nothing but a picture', async () => {
  await call('keep_still', { at: [1] });
  await call('show', { stillId: 'still_1', at: 2 });
  expect(useStills.getState()).toMatchObject({ open: true, on: true, assetId: 'still_1' });
  await call('show', { stillId: null });
  expect(useStills.getState().open).toBe(false);
  await expect(call('show', { stillId: 'ast_shot' })).rejects.toThrow('There is no picture "ast_shot"');
});
