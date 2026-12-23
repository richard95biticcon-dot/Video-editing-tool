import { findClip, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, FontFace: class {}, requestAnimationFrame: (run: () => void) => run(), localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {},
  });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, getSequence, useProjectStore } = await import('../state/project');
const { currentFrame, seek } = await import('../state/transport');
const { useMedia } = await import('./panels/media/store');
const { useTyping } = await import('./preview/typing');
const { openClip } = await import('./openClip');

const made: Record<'shot' | 'title' | 'nest', string> = { shot: '', title: '', nest: '' };
const clip = (id: string) => findClip(getSequence(), id)!.clip;

/** Four seconds of footage from its tenth second, a title over them, and two shots in a nest from the fourth second on. */
beforeEach(() => {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return (result.output as { clipId: string }).clipId;
  };
  step('add_assets', { assets: [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60, hasAudio: false })] });
  made.shot = step('add_clip', { assetId: 'ast_wide', from: 10, to: 14 });
  const pair = [30, 40].map((from) => step('add_clip', { assetId: 'ast_wide', from, to: from + 3 }));
  made.nest = step('nest_clips', { clipIds: pair, name: 'Both' });
  made.title = step('add_text', { text: 'Only today', at: 1, duration: 2 });
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null, inEditor: true });
  useTyping.setState({ clipId: null });
  seek(0);
});

it('lets the words of a title be typed over, at a moment when they are seen', () => {
  openClip(clip(made.title), 45);
  expect([useTyping.getState().clipId, currentFrame()]).toEqual([made.title, 30]);
  seek(50);
  openClip(clip(made.title), 45);
  expect(currentFrame()).toBe(50);
});

it('shows a shot in its file, at the moment that was clicked', () => {
  openClip(clip(made.shot), 60);
  expect(useMedia.getState()).toMatchObject({ source: 'ast_wide', moment: expect.closeTo(12, 1) });
});

it('goes into a nest and stays at the same picture', () => {
  const inside = clip(made.nest).sequenceId;
  openClip(clip(made.nest), 4 * 30 + 100);
  expect([getProject().activeSequenceId, currentFrame()]).toEqual([inside, 100]);
});
