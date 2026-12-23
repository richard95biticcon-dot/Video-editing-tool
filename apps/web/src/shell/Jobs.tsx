import { isMadeByAi, type Job } from '@cutroom/core';
import { Activity, CircleAlert, Download, RotateCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { othersOf } from '../export/claims';
import { useQueue } from '../export/queue';
import { ago, bytes, money } from '../lib/format';
import { useAssistantNews, useSystemNews } from '../notify';
import { isMaking, isReady, resultOf } from '../notify/news';
import { alreadyTold, showError, toast, useApp } from '../state/app';
import { useProject } from '../state/project';
import { cancelJob, dismissJob, numbered, ownFailures, quietJobs, retryJob } from '../state/tasks';
import { dismissUpload, useUploads } from '../state/uploads';
import { openLeft } from '../state/view';
import { IconButton, Popover, Progress, Segmented, Tag } from '../ui';
import css from './shell.module.css';

const active = (job: Job): boolean => job.status === 'queued' || job.status === 'running';
const act = (work: Promise<unknown>) => void work.catch(showError);
/** What is at work stands on top, then what waits in its order, then what went wrong. */
const RANK: Record<Job['status'], number> = { running: 0, queued: 1, failed: 2, unknown: 2, done: 3, cancelled: 3 };
const inOrder = (a: Job, b: Job): number => RANK[a.status] - RANK[b.status] || (a.status === 'queued' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt);

export function JobsButton() {
  const projectId = useProject((p) => p.id);
  const all = useApp((s) => s.jobs);
  const uploads = useUploads((s) => s.items);
  // An export is drawn by a window and written by the server. While it runs in this one, only the window's own entry is shown.
  const elsewhere = othersOf(all, useQueue((s) => s.entries), projectId).filter((j) => !j.idle || j.status === 'failed');
  const jobs = Object.values(all)
    .filter((j) => j.projectId === projectId && (j.kind !== 'export' || j.id.startsWith('here_') || j.status === 'done' || elsewhere.includes(j)))
    .sort(inOrder);
  // Import steps are only worth a line while they run or when they fail; the media itself shows the result.
  const listed = jobs.filter((j) => active(j) || j.status === 'failed' || j.status === 'unknown' || j.kind === 'export' || j.kind === 'page' || j.kind === 'transcribe' || isMaking(j)).slice(0, 60);
  const running = jobs.filter(active).length + uploads.filter((u) => !u.error).length;
  const [page, setPage] = useState<'tasks' | 'messages'>('tasks');
  useNews(jobs);
  useSystemNews();
  useAssistantNews();
  return (
    <Popover
      align="end"
      width={360}
      onOpenChange={(open) => open && setPage('tasks')}
      trigger={
        <button type="button" className={css.jobsButton} data-busy={running > 0 || undefined} aria-label={running ? `${running} tasks running` : 'Tasks'}>
          <Activity size={15} />
          {running > 0 && <b>{running}</b>}
        </button>
      }
    >
      <div className={css.jobs}>
        <Segmented className={css.pages!} label="What to list" value={page} onChange={setPage} options={[{ value: 'tasks', label: 'Tasks' }, { value: 'messages', label: 'Earlier messages' }]} />
        {page === 'messages' ? <Earlier /> : (
          <>
            {!listed.length && !uploads.length && <p>Uploads, AI generations and exports appear here while they run.</p>}
            {uploads.map((u) => (
              <article key={u.id}>
                <div>
                  <strong title={u.name}>{u.name}</strong>
                  {u.error && u.retry && <IconButton size="sm" label="Try again" icon={<RotateCw size={12} />} onClick={u.retry} />}
                  <IconButton size="sm" label={u.error ? 'Dismiss' : 'Cancel this upload'} icon={<X size={13} />} onClick={() => (u.error ? dismissUpload(u.id) : u.cancel())} />
                </div>
                {u.error ? <p data-bad>{u.error}</p> : <Progress value={u.progress} />}
              </article>
            ))}
            {listed.map((job) => <JobLine key={job.id} job={job} />)}
          </>
        )}
      </div>
    </Popover>
  );
}

/** What messages said that are gone by now. */
function Earlier() {
  const said = useApp((s) => s.said);
  if (!said.length) return <p>What the app tells you stays here, so that you can read it again.</p>;
  return (
    <ul className={css.earlier}>
      {said.map(({ id, tone, title, detail, action, at }) => (
        <li key={id} data-tone={tone}>
          <div><b>{title}</b><small>{ago(at)}</small></div>
          {detail && <p>{detail}</p>}
          {action && <button type="button" onClick={action.run}>{action.label}</button>}
        </li>
      ))}
    </ul>
  );
}

function JobLine({ job }: { job: Job }) {
  const bad = job.status === 'failed' || job.status === 'unknown';
  // What came to nothing did not cost what was estimated.
  const cost = job.costUsd ?? (active(job) || job.status === 'done' ? job.estimateUsd : undefined);
  const byAi = isMaking(job) && isMadeByAi({ ai: job.request && { capability: job.request.capability, model: job.request.modelId } });
  return (
    <article>
      <div>
        <strong title={job.title}>{job.status === 'done' ? resultOf(job.title) : job.title}</strong>
        {byAi && <Tag tone="ai">AI</Tag>}
        {active(job) && <IconButton size="sm" label="Cancel" icon={<X size={13} />} onClick={() => act(cancelJob(job.id))} />}
        {(bad || job.status === 'cancelled') && <IconButton size="sm" label={job.status === 'unknown' ? 'Send it again. This may be charged twice' : 'Try again'} icon={<RotateCw size={12} />} onClick={() => act(retryJob(job.id))} />}
        {!active(job) && <IconButton size="sm" label="Remove from this list" icon={<X size={13} />} onClick={() => act(dismissJob(job.id))} />}
      </div>
      {active(job) && <Progress value={job.status === 'queued' ? 0 : job.progress} {...(byAi ? { tone: 'ai' as const } : {})} />}
      {bad && <p data-bad><CircleAlert size={12} /> {job.error?.message} {job.error?.hint}</p>}
      {job.status === 'done' && job.message && <p>{job.message}</p>}
      {job.status === 'done' && job.downloadUrl ? (
        <a href={job.downloadUrl} download={job.fileName}><Download size={13} /> {job.fileName}{job.sizeBytes ? ` (${bytes(job.sizeBytes)})` : ''}</a>
      ) : (
        <small>
          {active(job) ? (job.message ?? (job.status === 'queued' ? 'Waiting for its turn' : 'Working')) : job.status === 'cancelled' ? 'Cancelled' : job.status === 'done' ? `Done ${ago(job.updatedAt)}` : ''}
          {cost ? `${active(job) || job.status === 'done' ? ' · ' : ''}${job.costUsd === undefined ? 'about ' : ''}${money(cost)}` : ''}
        </small>
      )}
    </article>
  );
}

function tell(job: Job): void {
  if (job.status === 'failed' || job.status === 'unknown') {
    if (!ownFailures.has(job.id) && !alreadyTold(job.error?.message)) toast(`${job.title} did not finish.`, { tone: 'error', detail: [job.error?.message, job.error?.hint].filter(Boolean).join(' ') });
  } else if (job.status === 'done' && isMaking(job) && !quietJobs.has(job.id)) toast(isReady(job), { tone: 'ai', action: { label: 'Show', run: () => openLeft('media') } });
}

/** Tells the user when something they were waiting for is ready or has failed. */
function useNews(jobs: Job[]): void {
  const seen = useRef(new Map<string, Job['status']>());
  useEffect(() => {
    for (const job of jobs) {
      const before = seen.current.get(job.id);
      seen.current.set(job.id, job.status);
      if (before && before !== job.status) void numbered().then(() => tell(job));
    }
  }, [jobs]);
}
