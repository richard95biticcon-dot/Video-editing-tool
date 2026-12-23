/** Which exports are old, and that nothing is deleted unless somebody said yes. */
import type { Job, RemovedExports, ServerEvent } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askToDelete, deleteFiles, firstAge, keepAll, olderThan, onDisk, openDeleting, roomOf, useDeleting } from './deleting';

const wires = vi.hoisted(() => ({ hear: [] as ((event: ServerEvent) => void)[], shown: 0, facts: {} as Record<string, unknown>, answer: null as RemovedExports | null }));
vi.mock('../lib/events', () => ({ onServerEvent: (hear: (event: ServerEvent) => void) => wires.hear.push(hear) }));
vi.mock('../lib/api', () => ({ api: { removeExports: async () => wires.answer } }));
vi.mock('../state/project', () => ({ getProject: () => ({ id: 'prj_1' }) }));
vi.mock('./queue', () => ({
  showFiles: () => void wires.shown++,
  useKept: { setState: (change: (s: { facts: Record<string, unknown> }) => { facts: Record<string, unknown> }) => void (wires.facts = change({ facts: wires.facts }).facts) },
}));

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const job = (id: string, hoursAgo: number, fields: Partial<Job> = {}): Job => ({ id, projectId: 'prj_1', kind: 'export', title: id, status: 'done', progress: 1, createdAt: 0, updatedAt: NOW - hoursAgo * HOUR, fileName: `${id}.mp4`, sizeBytes: 1000, ...fields });
const names = (files: { jobId: string }[]) => files.map((f) => f.jobId);

describe('the age of files', () => {
  const files = onDisk([job('new', 1), job('week', 8 * 24), job('two', 49)], [job('page', 31 * 24, { kind: 'page', sizeBytes: 500 })]);

  it('goes by when they were made, exports and pages together, newest first', () => {
    expect(names(files)).toEqual(['new', 'two', 'week', 'page']);
    expect(files.map((f) => f.isPage)).toEqual([false, false, false, true]);
    expect(roomOf(files)).toBe(3500);
    expect(names(olderThan(files, 1, NOW))).toEqual(['two', 'week', 'page']);
    expect(names(olderThan(files, 7, NOW))).toEqual(['week', 'page']);
    expect(names(olderThan(files, 0, NOW))).toEqual(names(files));
  });

  it('begins with the oldest ones, and never with everything', () => {
    expect(firstAge(files, NOW)).toBe('month');
    expect(firstAge(files.slice(0, 3), NOW)).toBe('week');
    expect(firstAge(files.slice(0, 1), NOW)).toBeNull();
  });
});

describe('the question', () => {
  beforeEach(() => useDeleting.setState({ question: null }));
  const { signal } = new AbortController();
  const removed: RemovedExports = { removed: ['a'], left: [], freed: 1 };

  it('is shown in the list of exports, and closing it keeps everything', async () => {
    const before = wires.shown;
    const answer = askToDelete(['a'], 'The copilot', signal);
    expect(wires.shown).toBe(before + 1);
    expect(useDeleting.getState().question).toMatchObject({ jobIds: ['a'], askedBy: 'The copilot' });
    keepAll();
    expect(await answer).toBeNull();
    expect(useDeleting.getState().question).toBeNull();
  });

  it('is answered with what became of the files, also when the window is closed before they are gone', async () => {
    const answer = askToDelete(['a'], 'The copilot', signal);
    let gone: (answer: RemovedExports) => void = () => {};
    useDeleting.getState().question!.answer(new Promise((resolve) => (gone = resolve)));
    keepAll();
    gone(removed);
    expect(await answer).toEqual(removed);
  });

  it('makes way for the next one, and goes when the assistant is stopped', async () => {
    const first = askToDelete(['a'], 'The copilot', signal);
    openDeleting();
    expect(await first).toBeNull();
    // By age, as the button does it.
    expect(Object.keys(useDeleting.getState().question!)).toEqual(['answer']);
    const stop = new AbortController();
    const second = askToDelete(['b'], 'The copilot', stop.signal);
    stop.abort(new Error('Stopped'));
    await expect(second).rejects.toThrow('Stopped');
    expect(useDeleting.getState().question).toBeNull();
  });
});

it('forgets what is known about deleted files, and only about those', async () => {
  wires.facts = { a: 1, b: 2 };
  wires.answer = { removed: ['a'], left: [{ jobId: 'b', fileName: 'b.mp4', reason: 'It is in use.' }], freed: 1 };
  expect(await deleteFiles(['a', 'b'])).toEqual(wires.answer);
  expect(wires.facts).toEqual({ b: 2 });
});

it('hears once when several were deleted in another window', () => {
  vi.useFakeTimers();
  const { times } = useDeleting.getState();
  for (const jobId of ['a', 'b', 'c']) wires.hear.forEach((hear) => hear({ type: 'job-removed', jobId }));
  vi.runAllTimers();
  expect(useDeleting.getState().times).toBe(times + 1);
  vi.useRealTimers();
});
