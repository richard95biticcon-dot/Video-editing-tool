/**
 * Which window of this browser draws which export. When a window is closed or crashes, the browser takes its claims back, and the next window
 * that has asked gets them. A page that holds one is also not put to sleep while it is behind others.
 */
import type { Job } from '@cutroom/core';
import type { Entry } from './queue';

const held = new Map<string, () => void>();

/** Takes an export for this window. False when another one has it, unless `wait` is there: then it waits until that one lets go, or until told to stop. */
export function claim(jobId: string, wait?: AbortSignal): Promise<boolean> {
  if (held.has(jobId)) return Promise.resolve(true);
  return new Promise((answer) => {
    navigator.locks.request(`cutroom-export-${jobId}`, wait ? { signal: wait } : { ifAvailable: true }, (lock) => {
      answer(!!lock);
      return lock && new Promise<void>((letGo) => held.set(jobId, letGo));
    }).catch(() => answer(false));
  });
}

export function letGo(jobId: string): void {
  held.get(jobId)?.();
  held.delete(jobId);
}

/** One window at a time tells the server of a new export and claims it. Whoever looks for exports that nobody has waits for that. */
export const oneByOne = <T>(work: () => Promise<T>): Promise<T> => navigator.locks.request('cutroom-exports', work) as Promise<T>;

export const isActive = (job: Job | undefined): boolean => job?.status === 'queued' || job?.status === 'running';

/** Exports of a project that are not done and not in the line of this window: another one draws them, or they wait for somebody to carry on. */
export function othersOf(jobs: Record<string, Job>, entries: Pick<Entry, 'jobId'>[], projectId: string): Job[] {
  // The news of a new export can be faster than the answer that says which one it is.
  const asking = entries.some((e) => e.jobId === '');
  return Object.values(jobs)
    .filter((job) => job.kind === 'export' && job.projectId === projectId && (isActive(job) || job.status === 'failed') && !job.id.startsWith('here_') && !entries.some((e) => e.jobId === job.id) && !(asking && job.idle))
    .sort((a, b) => a.createdAt - b.createdAt);
}
