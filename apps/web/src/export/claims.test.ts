import type { Job } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { othersOf } from './claims';

const job = (id: string, fields: Partial<Job> = {}): Job => ({ id, projectId: 'prj_a', kind: 'export', title: id, status: 'running', progress: 0.2, createdAt: 1, updatedAt: 1, ...fields });
const others = (jobs: Job[], entries: { jobId: string | null }[] = []) => othersOf(Object.fromEntries(jobs.map((j) => [j.id, j])), entries, 'prj_a').map((j) => j.id);

describe('exports that this window has nothing to do with yet', () => {
  it('are those of this project that are not done, the oldest first', () => {
    expect(others([
      job('late', { createdAt: 3 }), job('early', { createdAt: 2, idle: true }), job('failed', { status: 'failed' }), job('waits', { createdAt: 4, status: 'queued' }),
      job('done', { status: 'done' }), job('cancelled', { status: 'cancelled' }), job('elsewhere', { projectId: 'prj_b' }), job('film', { kind: 'generate' }),
    ])).toEqual(['failed', 'early', 'late', 'waits']);
  });

  it('are not the tasks of this window, nor the exports these stand for', () => {
    expect(others([job('here_1'), job('job_mine'), job('job_other')], [{ jobId: 'job_mine' }, { jobId: null }])).toEqual(['job_other']);
  });

  it('leave out what this window may have asked for itself, until the server has said which one that is', () => {
    const jobs = [job('new', { idle: true }), job('drawn')];
    expect(others(jobs, [{ jobId: '' }])).toEqual(['drawn']);
    expect(others(jobs, [{ jobId: 'new' }])).toEqual(['drawn']);
    expect(others(jobs)).toEqual(['new', 'drawn']);
  });
});
