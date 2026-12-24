import type { Job } from '@cutroom/core';
import { Square } from 'lucide-react';
import { useRef } from 'react';
import { useWorkFor } from '../state/tasks';
import { Spinner } from '../ui';
import css from './kit.module.css';

/** Seconds of work, and the part of it that has to be done, before anybody can tell how long the rest takes. */
const [ENOUGH, SHARE] = [8, 0.02];

/** How long the work at hand still takes, from how fast it went so far. Null while that cannot be told, and when it is not worth a word. */
function useTimeLeft(job: Job | undefined): string | null {
  const first = useRef<{ id: string; at: number; done: number } | null>(null);
  if (job?.status !== 'running' || job.progress === null) return null;
  if (first.current?.id !== job.id) first.current = { id: job.id, at: job.updatedAt, done: job.progress };
  const [spent, done] = [(job.updatedAt - first.current.at) / 1000, job.progress - first.current.done];
  const left = done > 0 ? (spent * (1 - job.progress)) / done : 0;
  return spent < ENOUGH || done < SHARE || left < 20 ? null : left < 90 ? 'about a minute left' : `about ${Math.round(left / 60)} minutes left`;
}

/** What a button that is busy is doing at the moment, or what it waits for, and the way out. `label` is for work that is not in the task list. */
export function Working({ label, signal, onStop }: { label: string; signal: AbortSignal; onStop: () => void }) {
  const job = useWorkFor(signal);
  const left = useTimeLeft(job);
  const says = !job ? label : job.status === 'queued' ? job.message : job.title;
  return (
    <span className={css.working} role="status">
      <Spinner size={12} />
      <span title={says}>{says}</span>
      {job?.status === 'running' && !!job.progress && <b>{Math.round(job.progress * 100)}%{left && `, ${left}`}</b>}
      <button type="button" onClick={onStop}><Square size={9} fill="currentColor" />Stop</button>
    </span>
  );
}
