import type { Job } from '@cutroom/core';
import { expect, it } from 'vitest';
import { endedSince, newsOf } from './news';

const job = (id: string, fields: Partial<Job> = {}): Job => ({ id, projectId: 'p', kind: 'generate', title: id, status: 'done', progress: 1, createdAt: 0, updatedAt: 60_000, ...fields });
const list = (...jobs: Job[]) => Object.fromEntries(jobs.map((j) => [j.id, j]));

it('sees what ended, and not what was over before, was cancelled or is short work on the side', () => {
  const before = list(job('a', { status: 'running' }), job('b'), job('c', { status: 'running' }), job('d', { kind: 'import', status: 'running' }), job('e', { status: 'queued' }));
  const now = [job('a'), job('b'), job('c', { status: 'cancelled' }), job('d', { kind: 'import' }), job('e', { status: 'failed' }), job('new')];
  expect(endedSince(before, now).map((j) => j.id)).toEqual(['a', 'e']);
});
it('counts an export once, although the server has an entry of its own for it', () => {
  const now = [job('here_1', { kind: 'export' }), job('job_1', { kind: 'export' })];
  expect(endedSince(list(...now.map((j) => ({ ...j, status: 'running' as const }))), now).map((j) => j.id)).toEqual(['here_1']);
});
it('waits for what was started together with it and then says it once', () => {
  const pictures = [job('Pan'), job('Egg')];
  expect(newsOf(pictures, [...pictures, job('Lid', { status: 'running' })], 'Halden')).toEqual({ tell: [], wait: pictures });
  const all = [...pictures, job('Lid')];
  expect(newsOf(all, all, 'Halden')).toEqual({ tell: [{ kind: 'generate', title: '3 files are ready.', body: 'Pan, Egg, Lid', tag: 'Pan' }], wait: [] });
});
it('does not wait for other work, or for something that was started later', () => {
  const film = job('here_1', { kind: 'export', title: 'Launch film.mp4' });
  const others = [job('Pan', { status: 'running' }), job('here_2', { kind: 'export', status: 'running', createdAt: 20_000 })];
  expect(newsOf([film], [film, ...others], 'Halden')).toEqual({ tell: [{ kind: 'export', title: 'Launch film.mp4 is ready.', body: 'Halden', tag: 'here_1' }], wait: [] });
});
it('tells a failure at once, with what to do about it', () => {
  const bad = job('Pan', { status: 'failed', error: { code: 'vendor', message: 'The service is busy.', hint: 'Try again in a minute.' } });
  expect(newsOf([bad], [bad, job('Egg', { status: 'running' })], 'Halden').tell).toEqual([{ kind: 'generate', title: 'Pan did not finish.', body: 'The service is busy. Try again in a minute.', tag: 'Pan' }]);
});
it('says nothing about work that took a moment', () => {
  expect(newsOf([job('Pan', { updatedAt: 3000 })], [], 'Halden')).toEqual({ tell: [], wait: [] });
});
