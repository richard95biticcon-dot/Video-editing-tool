/** What takes minutes says how far it is. */
import type { Job } from '@cutroom/core';
import { isActive } from '../../export/claims';
import { useApp } from '../../state/app';
import { getProject } from '../../state/project';

type Tasks = () => (Job | undefined)[];

/** "35%", or "3 to go, the first at 35%". Empty when nobody knows. Steps of five, because screen readers say every change. */
export function howFar(left: Job[]): string {
  const share = Math.floor(Math.max(0, ...left.map((job) => job.progress ?? 0)) * 20) * 5;
  if (left.length < 2) return share ? `${share}%` : '';
  return `${left.length} to go${share ? `, the first at ${share}%` : ''}`;
}

/** What this project begins from now on. */
function newTasks(): Tasks {
  const { jobs: before } = useApp.getState();
  const { id } = getProject();
  return () => Object.values(useApp.getState().jobs).filter((job) => job.projectId === id && !before[job.id]);
}

/** Does the work, and says how far it is while that is known: from the tasks it waits for, or else from those that it begins. */
export async function telling<T>(say: ((how: string) => void) | undefined, work: () => T | Promise<T>, tasks = newTasks()): Promise<T> {
  const tell = () => {
    const how = howFar(tasks().flatMap((job) => (job && isActive(job) ? [job] : [])));
    if (how) say?.(how);
  };
  const quiet = useApp.subscribe(tell);
  tell();
  try {
    return await work();
  } finally {
    quiet();
  }
}
