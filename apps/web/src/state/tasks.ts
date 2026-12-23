/**
 * Slow work that runs in this window instead of on the server, such as transcribing with a model in the browser. It shows
 * up in the task list like any other job, and can be cancelled and tried again the same way.
 */
import type { Job, JobKind } from '@cutroom/core';
import { api, ApiFailure } from '../lib/api';
import { useApp } from './app';
import { dropUnmade, getProject, settleJob } from './project';
import { whenUsable } from './uploads';

export interface Work {
  signal: AbortSignal;
  /** 0..1, or null while it cannot be measured. */
  progress: (value: number | null, message?: string) => void;
}

interface Running {
  stop: AbortController;
  again: () => void;
}

const here = new Map<string, Running>();
/** Jobs whose result shows up in front of the person anyway, so that no message has to say that it is ready. */
export const quietJobs = new Set<string>();
/** Jobs whose failure is shown where it belongs by whoever started them. */
export const ownFailures = new Set<string>();

const asked = new Set<Promise<unknown>>();
/** For the answer of the server that brings the number of a new job. */
export function expectNumber<T>(answer: Promise<T>): Promise<T> {
  asked.add(answer);
  const got = () => void asked.delete(answer);
  answer.then(got, got);
  return answer;
}
/** Resolves when all of them have a number and it is known which ones are quiet. The news that a job is done can be faster than the answer that names it. */
export async function numbered(): Promise<void> {
  await Promise.allSettled([...asked]);
  // Whoever started them comes first.
  await new Promise((resolve) => setTimeout(resolve));
}

let nextId = 1;

/** One after the other: each of these wants the whole graphics card. */
let line: Promise<unknown> = Promise.resolve();
function inTurn<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  const turn = line.then(() => {
    signal.throwIfAborted();
    return work();
  });
  line = turn.catch(() => {});
  // Cancelling answers at once, even if the work needs a moment to wind down.
  return Promise.race([turn, new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }))]);
}

const put = (job: Job): void => useApp.setState((s) => ({ jobs: { ...s.jobs, [job.id]: job } }));

/** Starts the work and returns at once. `done` rejects with a reason a person can read. */
export function runTask<T>(fields: { title: string; kind: JobKind; assetId?: string; modelId?: string; signal?: AbortSignal }, work: (tools: Work) => Promise<T>, assetOf?: (result: T) => string): { jobId: string; done: Promise<T> } {
  const { signal, ...rest } = fields;
  const jobId = `here_${nextId++}`;
  const projectId = getProject().id;
  const attempt = async (): Promise<T> => {
    const stop = new AbortController();
    signal?.addEventListener('abort', () => stop.abort(signal.reason), { once: true, signal: stop.signal });
    if (signal?.aborted) stop.abort(signal.reason);
    here.set(jobId, { stop, again: () => void attempt().catch(() => {}) });
    let job: Job = { ...rest, id: jobId, projectId, status: 'queued', progress: null, provider: 'local', createdAt: Date.now(), updatedAt: Date.now(), costUsd: 0 };
    const change = (next: Partial<Job>) => put((job = { ...job, ...next, updatedAt: Date.now() }));
    put(job);
    try {
      const result = await inTurn(stop.signal, () => {
        change({ status: 'running' });
        return work({ signal: stop.signal, progress: (progress, message) => !stop.signal.aborted && change({ progress, ...(message ? { message } : {}) }) });
      });
      stop.signal.throwIfAborted();
      change({ status: 'done', progress: 1, ...(assetOf ? { assetId: assetOf(result) } : {}) });
      return result;
    } catch (error) {
      if (stop.signal.aborted) change({ status: 'cancelled' });
      else {
        const { code = 'browser', message, hint } = error as Partial<ApiFailure>;
        change({ status: 'failed', error: { code, message: message ?? 'This did not work in your browser.', ...(hint ? { hint } : {}) } });
      }
      throw error;
    } finally {
      settleJob(job);
    }
  };
  return { jobId, done: attempt() };
}

export async function cancelJob(id: string): Promise<void> {
  const local = here.get(id);
  if (local) local.stop.abort(new DOMException('Cancelled', 'AbortError'));
  else await api.cancelJob(id);
}

/** Cancels work whose result nobody would look for as a file, such as a repair, and leaves nothing of it in the library or among the tasks. */
export async function callOff(id: string): Promise<void> {
  const { assetId } = useApp.getState().jobs[id] ?? {};
  await cancelJob(id);
  // The server says what has become of the file a moment after the work has ended. If it was faster than this, it stays.
  if (!assetId || await whenUsable(assetId, AbortSignal.timeout(10_000)).then(() => true, () => false)) return;
  dropUnmade(assetId);
  await dismissJob(id);
}

export async function retryJob(id: string): Promise<void> {
  const local = here.get(id);
  if (local) local.again();
  else await api.retryJob(id);
}

export async function dismissJob(id: string): Promise<void> {
  if (!here.delete(id)) {
    await api.dismissJob(id);
    return;
  }
  useApp.setState((s) => {
    const { [id]: _gone, ...jobs } = s.jobs;
    return { jobs };
  });
}

/** Closing the window would lose what is running in it. */
window.addEventListener('beforeunload', (event) => {
  if ([...here.keys()].some((id) => ['queued', 'running'].includes(useApp.getState().jobs[id]?.status ?? ''))) event.preventDefault();
});
