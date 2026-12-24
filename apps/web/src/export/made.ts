/** The files of a project that the server has or is about to have. */
import type { Job } from '@cutroom/core';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../state/app';
import { useDeleting } from './deleting';

/** What is finished, asked for again whenever another one is done or some are deleted. */
export function useServerFiles(projectId: string): { files: Job[] | null; error: Error | null; reload: () => void } {
  const finished = useApp((s) => Object.values(s.jobs).filter((j) => j.projectId === projectId && j.kind === 'export' && j.status === 'done').length);
  const deleted = useDeleting((s) => s.times);
  const [state, setState] = useState<{ files: Job[] | null; error: Error | null }>({ files: null, error: null });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let current = true;
    api.exports(projectId).then((files) => current && setState({ files, error: null }), (error: Error) => current && setState((s) => ({ ...s, error })));
    return () => void (current = false);
  }, [projectId, finished, deleted, again]);
  return { ...state, reload: () => setAgain((n) => n + 1) };
}

/**
 * Which export has a name: those that are finished, and those that are being made and have their names already. In small letters, because two that
 * differ only in those are one file on most disks.
 */
export function holders(projectId: string, jobs: Record<string, Job>, finished: readonly Job[]): ReadonlyMap<string, Job> {
  const making = Object.values(jobs).filter((j) => j.projectId === projectId && j.kind === 'export' && (j.status === 'queued' || j.status === 'running'));
  return new Map([...making, ...finished].flatMap((job): [string, Job][] => (job.fileName ? [[job.fileName.toLowerCase(), job]] : [])));
}

export function useHolders(projectId: string): ReadonlyMap<string, Job> {
  const { files } = useServerFiles(projectId);
  const jobs = useApp((s) => s.jobs);
  return useMemo(() => holders(projectId, jobs, files ?? []), [jobs, files, projectId]);
}
