import { emptyHistory, makeProject, type Job } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { useApp } = await import('../../state/app');
const { useProjectStore } = await import('../../state/project');
const { howFar, telling } = await import('./waiting');

const project = makeProject('Test', 'edit');
const task = (id: string, fields: Partial<Job> = {}): Job => ({ id, projectId: project.id, kind: 'export', title: id, status: 'running', progress: null, createdAt: 1, updatedAt: 1, ...fields });
const put = (...jobs: Job[]) => useApp.setState((s) => ({ jobs: { ...s.jobs, ...Object.fromEntries(jobs.map((j) => [j.id, j])) } }));
const taskOf = (id: string) => useApp.getState().jobs[id];

beforeEach(() => {
  useApp.setState({ jobs: {} });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [], client: null });
});

describe('a long wait', () => {
  it('is told as a share, and as a number of tasks when there are more', () => {
    expect(howFar([task('a', { progress: 0.389 })])).toBe('35%');
    expect(howFar([task('a', { status: 'queued', progress: 0 }), task('b', { progress: 0.5 }), task('c')])).toBe('3 to go, the first at 50%');
    expect(howFar([task('a'), task('b')])).toBe('2 to go');
    expect(howFar([task('a')])).toBe('');
    expect(howFar([])).toBe('');
  });

  it('says how far the tasks are that it waits for, leaves out those that are done, and is quiet afterwards', async () => {
    const said: string[] = [];
    put(task('a', { progress: 0.1 }), task('b', { status: 'done', progress: 1 }));
    const made = await telling((how) => said.push(how), async () => {
      put(task('a', { progress: 0.42 }));
      return 'there it is';
    }, () => [taskOf('a'), taskOf('b'), taskOf('gone')]);
    put(task('a', { progress: 0.9 }));
    expect([made, ...said]).toEqual(['there it is', '10%', '40%']);
  });

  it('knows the tasks that the work begins, and none of those that were there before or belong to another project', async () => {
    const said: string[] = [];
    put(task('before', { progress: 0.2 }));
    await telling((how) => said.push(how), async () => {
      put(task('before', { progress: 0.8 }), task('elsewhere', { projectId: 'prj_other', progress: 0.5 }));
      put(task('mine', { progress: 0.3 }));
    });
    expect(said).toEqual(['30%']);
  });

  it('works where nobody listens, and passes on what went wrong', async () => {
    put(task('a', { progress: 0.5 }));
    await expect(telling(undefined, () => Promise.reject(new Error('No room left.')), () => [taskOf('a')])).rejects.toThrow('No room left.');
  });
});
