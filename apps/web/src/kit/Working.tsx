import { Square } from 'lucide-react';
import { useWorkFor } from '../state/tasks';
import { Spinner } from '../ui';
import css from './kit.module.css';

/** What a button that is busy is doing at the moment, or what it waits for, and the way out. `label` is for work that is not in the task list. */
export function Working({ label, signal, onStop }: { label: string; signal: AbortSignal; onStop: () => void }) {
  const job = useWorkFor(signal);
  const says = !job ? label : job.status === 'queued' ? job.message : job.title;
  return (
    <span className={css.working} role="status">
      <Spinner size={12} />
      <span title={says}>{says}</span>
      {job?.status === 'running' && !!job.progress && <b>{Math.round(job.progress * 100)}%</b>}
      <button type="button" onClick={onStop}><Square size={9} fill="currentColor" />Stop</button>
    </span>
  );
}
