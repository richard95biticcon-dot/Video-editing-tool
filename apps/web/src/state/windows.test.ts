import { makeAsset, makeProject, runCommand, type CommandInput, type CommandName, type Project, type ServerEvent } from '@cutroom/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let hear: (event: ServerEvent) => void = () => {};
const page = vi.hoisted(() => {
  const page = { hidden: false, seen: () => {} };
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {} },
    document: { get hidden() { return page.hidden; }, get visibilityState() { return page.hidden ? 'hidden' : 'visible'; }, addEventListener: (_: string, seen: () => void) => { page.seen = seen; }, querySelector: () => null },
  });
  return page;
});
vi.mock('../lib/events', () => ({ onServerEvent: (listener: typeof hear) => { const before = hear; hear = (event) => { before(event); listener(event); }; }, tellServer() {} }));

const { api, ApiFailure } = await import('../lib/api');
const { beginGesture, closeProject, finishGesture, getProject, getSequence, openProject, run, saveNow, undoHere, updateGesture, useProjectStore } = await import('./project');

const store = () => useProjectStore.getState();
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
let disk: { project: Project; rev: number };

/** Another window saves an edit of its own. */
function elsewhere<N extends CommandName>(name: N, input: CommandInput<N>, on = disk.project.activeSequenceId): void {
  const { project } = runCommand({ ...disk.project, activeSequenceId: on }, name, input, { newId: (prefix) => `${prefix}_w${disk.rev}${Math.random().toString(36).slice(2, 7)}` });
  disk = { project: copy(project), rev: disk.rev + 1 };
  hear({ type: 'saved', projectId: project.id, rev: disk.rev });
}
const texts = (sequenceId = getProject().activeSequenceId) => getProject().sequences[sequenceId]!.tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? []));
let [first, second] = ['', ''];

beforeEach(async () => {
  vi.useFakeTimers();
  page.hidden = false;
  const film = makeAsset({ id: 'ast_wide', kind: 'video', name: 'a.mp4', duration: 60, width: 1920, height: 1080, fps: 30, status: 'ready' } as Parameters<typeof makeAsset>[0]);
  const start = makeProject('Two windows', 'edit');
  const { project, output } = runCommand({ ...start, assets: { ast_wide: film } }, 'create_sequence', { name: 'Second', aspect: '1:1', activate: false });
  [first, second] = [start.activeSequenceId, (output as { sequenceId: string }).sequenceId];
  disk = { project: copy(project), rev: 1 };
  vi.spyOn(api, 'openProject').mockImplementation(async () => ({ ...copy(disk), jobs: [] }));
  vi.spyOn(api, 'saveProject').mockImplementation(async (sent, rev) => {
    if (rev !== disk.rev) throw new ApiFailure('conflict', 'This project was changed in another window.', undefined, 409);
    disk = { project: copy(sent), rev: rev + 1 };
    hear({ type: 'saved', projectId: sent.id, rev: disk.rev });
    return { rev: disk.rev };
  });
  await openProject(project.id);
});
afterEach(async () => {
  await closeProject();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('one project in two windows', () => {
  it('shows what the other one does, and stays where it is', async () => {
    run('activate_sequence', { sequenceId: second });
    elsewhere('add_text', { text: 'Hello', at: 0, duration: 2 }, first);
    await vi.advanceTimersByTimeAsync(500);
    expect(texts(first)).toEqual(['Hello']);
    expect([getSequence().id, store().save]).toEqual([second, 'saved']);
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.saveProject).not.toHaveBeenCalled();
  });

  it('puts the work of both together, and undo here goes on', async () => {
    run('add_text', { text: 'Mine', at: 0, duration: 2 });
    elsewhere('add_text', { text: 'Theirs', at: 0, duration: 2 }, second);
    await saveNow();
    expect([texts(first), texts(second), store().save]).toEqual([['Mine'], ['Theirs'], 'saved']);
    expect(disk.project).toMatchObject({ sequences: { [first]: getProject().sequences[first], [second]: getProject().sequences[second] } });
    useProjectStore.setState({ inEditor: true });
    undoHere();
    expect([texts(first), texts(second)]).toEqual([[], ['Theirs']]);
  });

  it('asks when both have changed the same timeline', async () => {
    run('add_text', { text: 'Mine', at: 0, duration: 2 });
    elsewhere('add_text', { text: 'Theirs', at: 4, duration: 2 });
    await saveNow();
    expect([store().save, texts()]).toEqual(['conflict', ['Mine']]);
    useProjectStore.setState({ save: 'saved' });
  });

  it('loses nothing when it is closed at that moment', async () => {
    run('add_text', { text: 'Mine', at: 0, duration: 2 });
    elsewhere('add_text', { text: 'Theirs', at: 0, duration: 2 }, second);
    await closeProject();
    expect(disk.project.sequences[first]!.tracks.flatMap((t) => t.clips.map((c) => c.text?.text))).toEqual(['Mine']);
    expect(disk.project.sequences[second]!.tracks.flatMap((t) => t.clips.map((c) => c.text?.text))).toEqual(['Theirs']);
  });

  it('waits until a drag is over, and while nobody can see the window', async () => {
    const { clipId } = run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 }, { strict: true }).output as { clipId: string };
    await saveNow();
    beginGesture();
    updateGesture('trim_clip', { clipId, end: 3 });
    elsewhere('add_text', { text: 'Theirs', at: 0, duration: 2 }, second);
    await vi.advanceTimersByTimeAsync(900);
    expect(texts(second)).toEqual([]);
    finishGesture();
    await vi.advanceTimersByTimeAsync(2000);
    expect([texts(second), getSequence().tracks.flatMap((t) => t.clips.map((c) => c.duration)), store().save]).toEqual([['Theirs'], [90], 'saved']);

    page.hidden = true;
    elsewhere('add_text', { text: 'More', at: 3, duration: 2 }, second);
    await vi.advanceTimersByTimeAsync(2000);
    expect(texts(second)).toEqual(['Theirs']);
    page.hidden = false;
    page.seen();
    await vi.advanceTimersByTimeAsync(500);
    expect(texts(second)).toEqual(['Theirs', 'More']);
  });
});
