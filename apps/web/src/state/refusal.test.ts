import { makeProject } from '@cutroom/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {} });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api } = await import('../lib/api');
const { closeProject, getProject, openProject, run, runTogether } = await import('./project');
const { useApp } = await import('./app');

const project = makeProject('Spring', 'clip');
const first = project.activeSequenceId;
const overlay = project.sequences[first]!.tracks.find((t) => t.role === 'overlay')!.id;
const isLocked = () => getProject().sequences[first]!.tracks.find((t) => t.id === overlay)!.locked;
const message = () => useApp.getState().toasts.at(-1);

beforeEach(async () => {
  vi.spyOn(api, 'openProject').mockResolvedValue({ project, rev: 1, jobs: [] });
  vi.spyOn(api, 'saveProject').mockResolvedValue({ rev: 2 });
  await openProject(project.id);
  run('add_text', { text: 'Sale', at: 0, trackId: overlay });
  run('set_track', { trackId: overlay, locked: true });
  useApp.setState({ toasts: [] });
});
afterEach(async () => {
  await closeProject();
  vi.restoreAllMocks();
});

it('offers to unlock a track that stood in the way of an edit', () => {
  const [title] = getProject().sequences[first]!.tracks.flatMap((t) => t.clips);
  expect(run('trim_clip', { clipId: title!.id, endBy: -1 })).toBeNull();
  expect(message()).toMatchObject({ title: 'Track "Overlay" is locked.', detail: 'Unlock the track first.', action: { label: 'Unlock it' } });
  message()!.action!.run();
  expect(isLocked()).toBe(false);
  expect(run('trim_clip', { clipId: title!.id, endBy: -1 })).not.toBeNull();
});

it('unlocks it on the timeline it is on, whichever is open by then', () => {
  const [title] = getProject().sequences[first]!.tracks.flatMap((t) => t.clips);
  expect(runTogether('Two edits', (as) => run('delete_clips', { clipIds: [title!.id] }, as))).toBe(false);
  const { sequenceId } = run('create_sequence', { name: 'Another' })!.output;
  message()!.action!.run();
  expect([isLocked(), getProject().activeSequenceId]).toEqual([false, sequenceId]);
});
