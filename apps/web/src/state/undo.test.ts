import { makeProject, type Project } from '@cutroom/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {} });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api } = await import('../lib/api');
const { beforeLive, closeProject, endLive, getProject, liveEdit, openProject, redoHere, run, undo, undoGroup, undoHere, undoTo, useProjectStore } = await import('./project');
const { toast, useApp } = await import('./app');

const project: Project = makeProject('Spring', 'clip');
const first = project.activeSequenceId;
let second = '';

const texts = (id: string) => getProject().sequences[id]!.tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? []));
const both = () => [texts(first), texts(second)];
const add = (text: string, sequenceId: string) => {
  run('activate_sequence', { sequenceId });
  run('add_text', { text, at: texts(sequenceId).length * 4 });
};
const message = () => useApp.getState().toasts.at(-1);
const steps = () => useProjectStore.getState().history.past.map((entry) => entry.id);

beforeEach(async () => {
  vi.spyOn(api, 'openProject').mockResolvedValue({ project, rev: 1, jobs: [] });
  vi.spyOn(api, 'saveProject').mockResolvedValue({ rev: 2 });
  await openProject(project.id);
  useProjectStore.setState({ inEditor: true });
  run('set_sequence', { name: 'Clip 3' });
  second = run('create_sequence', { name: 'Clip 5' })!.output.sequenceId;
  useApp.setState({ toasts: [] });
});
afterEach(async () => {
  await closeProject();
  vi.restoreAllMocks();
});

describe('undo in the editor', () => {
  it('takes back the last change of the clip that is open, not of the one that was worked on last', () => {
    add('three', first);
    add('five', second);
    run('activate_sequence', { sequenceId: first });
    undoHere();
    expect(both()).toEqual([[], ['five']]);
    expect(getProject().activeSequenceId).toBe(first);
    expect(message()).toBeUndefined();
    redoHere();
    expect(both()).toEqual([['three'], ['five']]);
  });

  it('says where the last step was when there is none here, and takes that back when somebody asks for it', () => {
    add('five', second);
    run('activate_sequence', { sequenceId: first });
    // Its name was given on it, and that is all.
    undoHere();
    expect(getProject().sequences[first]!.name).not.toBe('Clip 3');
    undoHere();
    expect(texts(second)).toEqual(['five']);
    expect(message()).toMatchObject({ title: 'Nothing to undo on this timeline.', detail: 'The last step was "Add text" on "Clip 5".', action: { label: 'Undo that' } });
    message()!.action!.run();
    expect(both()).toEqual([[], []]);
    expect(getProject().activeSequenceId).toBe(first);
    expect(message()!.title).toBe('"Add text" is undone on "Clip 5".');
  });

  it('tells it in a studio, where nobody sees what happens on a timeline', () => {
    add('five', second);
    useProjectStore.setState({ inEditor: false });
    run('activate_sequence', { sequenceId: first });
    undoHere();
    expect(both()).toEqual([[], []]);
    expect(message()!.title).toBe('"Add text" is undone on "Clip 5".');
    redoHere();
    expect(message()!.title).toBe('"Add text" is done again on "Clip 5".');
  });
});

describe('a way back in a message', () => {
  it('takes back the step that the message tells of, wherever it was made', () => {
    run('add_text', { text: 'five', at: 0 });
    run('activate_sequence', { sequenceId: first });
    undo();
    expect(both()).toEqual([[], []]);
  });

  it('is there as long as nothing else was done or undone', () => {
    const offer = () => {
      useApp.setState({ toasts: [] });
      toast('Three pauses are gone.', { action: { label: 'Undo', run: undo } });
      toast('Saved.');
    };
    add('a', second);
    offer();
    run('activate_sequence', { sequenceId: first });
    expect(useApp.getState().toasts).toHaveLength(2);
    run('add_text', { text: 'b', at: 0 });
    expect(useApp.getState().toasts.map((t) => t.title)).toEqual(['Saved.']);
    offer();
    undoHere();
    expect(useApp.getState().toasts.map((t) => t.title)).toEqual(['Saved.']);
  });

  it('is not there after an edit that has changed nothing: the newest step is another one', () => {
    add('five', second);
    const offer = (title: string) => toast(title, { action: { label: 'Undo', run: undo } });
    const { id } = getProject().sequences[second]!.tracks.flatMap((t) => t.clips)[0]!;
    run('set_clip', { clipIds: [id], opacity: 1 });
    offer('As before.');
    expect(message()?.action).toBeUndefined();
    // Going somewhere is no edit, and one that changed something counts for its whole group.
    run('set_clip', { clipIds: [id], opacity: 0.5 }, { group: 'h1' });
    run('set_clip', { clipIds: [id], opacity: 0.5 }, { group: 'h1' });
    run('activate_sequence', { sequenceId: first });
    offer('Half.');
    message()!.action!.run();
    expect(getProject().sequences[second]!.tracks.flatMap((t) => t.clips)[0]!.opacity).toBe(1);
  });
});

describe('going back to a line of the list', () => {
  it('undoes on every timeline what stands above it, also after steps have changed places', () => {
    add('three', first);
    add('five', second);
    run('activate_sequence', { sequenceId: first });
    undoHere();
    redoHere();
    const [, , three, five] = [1, 2, 3, 4];
    expect(steps()).toEqual([1, 2, five, three]);
    undoTo(five!);
    expect(both()).toEqual([[], ['five']]);
    undoTo(99);
    expect(steps()).toEqual([1, 2, five]);
    undoTo(0);
    expect(steps()).toEqual([]);
    expect(Object.keys(getProject().sequences)).toEqual([first]);
  });

  it('knows a request by its name, whatever is open', () => {
    run('add_text', { text: 'one', at: 0 }, { group: 'ai1' });
    run('add_text', { text: 'two', at: 4 }, { group: 'ai1' });
    run('activate_sequence', { sequenceId: first });
    expect(undoGroup('ai1')).toBe(true);
    expect(texts(second)).toEqual([]);
    expect(undoGroup('ai1')).toBe(false);
  });
});

it('works a live edit out from the project as it was when that began, until it rests', () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, querySelector: () => null });
  add('three', first);
  const before = getProject();
  const name = (text: string) => liveEdit('name', [{ name: 'set_sequence', input: { name: text } }]);
  expect(beforeLive('name')).toBe(before);
  name('A');
  expect(beforeLive('name')).toBe(before);
  expect(beforeLive('length')).not.toBe(before);
  vi.advanceTimersByTime(1000);
  expect(beforeLive('name').sequences[first]!.name).toBe('A');
  name('B');
  endLive();
  expect(beforeLive('name')).toBe(getProject());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
