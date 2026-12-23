import { makeAsset, makeProject, type LogLine, type Project } from '@cutroom/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api } = await import('../lib/api');
const { closeProject, openProject, resolveConflict, run, runByName, saveNow, undo, useProjectStore } = await import('../state/project');
const { useApp } = await import('../state/app');
const { said, saveSteps, stepsSoFar } = await import('./who');

const morning = (minute: number) => new Date(2026, 11, 22, 9, minute).getTime();
const older: LogLine[] = [{ at: morning(5), title: 'Trim clip', actor: 'human' }, { at: morning(20), title: 'Make it shorter', actor: 'ai', by: 'Copilot', count: 4 }];
const project: Project = { ...makeProject('Spring: 50% off?', 'edit'), assets: { ast_wide: makeAsset({ id: 'ast_wide', kind: 'video', name: 'a.mp4', duration: 60, width: 1920, height: 1080, fps: 30, status: 'ready' } as Parameters<typeof makeAsset>[0]) }, log: older };
const titles = () => stepsSoFar().map((s) => s.title);
let sent: Project[];

beforeEach(async () => {
  sent = [];
  vi.spyOn(api, 'openProject').mockResolvedValue({ project, rev: 1, jobs: [] });
  vi.spyOn(api, 'saveProject').mockImplementation(async (p) => (sent.push(p), { rev: 2 }));
  await openProject(project.id);
});
afterEach(async () => {
  await closeProject();
  vi.restoreAllMocks();
});

describe('who did what, in the app', () => {
  it('is saved with the project and goes on where it ended when it is opened again', async () => {
    expect(useProjectStore.getState().history.past).toEqual([]);
    run('add_clip', { assetId: 'ast_wide', from: 0, to: 4 });
    runByName('add_text', { text: 'Hello', at: 1, duration: 2 }, { actor: 'ai', by: 'Copilot', group: 'ai1', groupTitle: 'say hello' });
    runByName('add_text', { text: 'Bye', at: 3, duration: 2 }, { actor: 'ai', by: 'Claude Code', group: 'out1', groupTitle: 'Claude Code: add a title' });
    await saveNow();
    const log = sent.at(-1)!.log!;
    expect(log.map(({ title, actor, by, count }) => [title, actor, by, count])).toEqual([
      ['Trim clip', 'human', undefined, undefined], ['Make it shorter', 'ai', 'Copilot', 4],
      [expect.stringMatching(/^Add/), 'human', undefined, undefined], ['Say hello', 'ai', 'Copilot', undefined], ['Add a title', 'ai', 'Claude Code', undefined],
    ]);
    vi.mocked(api.openProject).mockResolvedValue({ project: JSON.parse(JSON.stringify(sent.at(-1))) as Project, rev: 2, jobs: [] });
    await openProject(project.id);
    expect(stepsSoFar()).toEqual(log);
  });

  it('does not keep what was undone, and does not lose what was there before', async () => {
    run('add_text', { text: 'Hello', at: 1, duration: 2 });
    undo();
    undo();
    await saveNow();
    expect(titles()).toEqual(['Trim clip', 'Make it shorter']);
    expect(sent.at(-1)!.log).toEqual(older);
  });

  it('follows the project when the state of another window is taken over', async () => {
    run('add_text', { text: 'Hello', at: 1, duration: 2 });
    vi.mocked(api.openProject).mockResolvedValue({ project: { ...project, log: [older[0]!] }, rev: 5, jobs: [] });
    await resolveConflict('theirs');
    expect(titles()).toEqual(['Trim clip']);
  });

  it('says who and how much', () => {
    expect(older.map((line) => said({ ...line, at: Date.now() - 120_000 }))).toEqual(['By hand, 2 min ago', 'Copilot, 4 changes, 2 min ago']);
    const now = { at: Date.now(), actor: 'human' as const };
    expect(said({ ...now, where: '"Clip 5"' })).toBe('By hand on "Clip 5", just now');
    expect(said({ ...now, where: '"I would rather sleep three hours a night"' })).toBe('By hand on "I would rather sleep three ho…", just now');
  });

  it('is saved as a text under a name that every computer takes', async () => {
    const link = { click: vi.fn(), href: '', download: '' };
    Object.assign(document, { createElement: () => link });
    let file: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => ((file = blob as Blob), 'blob:x'));
    saveSteps();
    expect([link.download, link.click.mock.calls.length]).toEqual(['Spring 50% off steps.txt', 1]);
    expect(await file!.text()).toMatch(/^Spring: 50% off\?: who did what\n\n22 December 2026\n09:05 {2}By hand: Trim clip\n09:20 {2}Copilot: Make it shorter \(4 changes\)\n$/);
    expect(useApp.getState().toasts.at(-1)).toMatchObject({ title: '2 steps saved as a text.' });
  });
});
