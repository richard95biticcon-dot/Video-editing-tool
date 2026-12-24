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
  rename: (title: string) => void;
  again: () => void;
  /** Whoever asked for it can stop it with this. */
  by: AbortSignal | undefined;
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

interface Asking {
  id: string;
  title: string;
  /** Hears what is ahead, whenever that changes. */
  behind: (titles: string[]) => void;
}

interface Place extends Asking {
  start: () => void;
  /** Resolves when it has had its turn, or has left the line. */
  gone: Promise<void>;
}

/** A promise that is kept from outside. */
function gate(): { opened: Promise<void>; open: () => void } {
  let open = () => {};
  const opened = new Promise<void>((resolve) => { open = resolve; });
  return { opened, open };
}

/** One after the other: each of these wants the whole graphics card. The first one is at work. */
class Line {
  private places: Place[] = [];

  /** What is at work, and when everything that is in the line now has had its turn. */
  get now(): { title: string; done: Promise<unknown> } | null {
    const [first] = this.places;
    return first ? { title: first.title, done: Promise.all(this.places.map((p) => p.gone)) } : null;
  }

  take<T>(asking: Asking, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    const [turn, gone] = [gate(), gate()];
    const place: Place = { ...asking, start: turn.open, gone: gone.opened };
    const leave = () => {
      const first = this.places[0] === place;
      this.places = this.places.filter((p) => p !== place);
      if (first) this.places[0]?.start();
      this.tell();
      gone.open();
    };
    this.places.push(place);
    if (this.places[0] === place) place.start();
    this.tell();
    const done = turn.opened.then(() => {
      signal.throwIfAborted();
      return work();
    }).finally(leave);
    return Promise.race([done, new Promise<never>((_, reject) => signal.addEventListener('abort', () => {
      // Cancelling answers at once. What is at work keeps its place until it has wound down.
      if (this.places[0] !== place) leave();
      reject(signal.reason as Error);
    }, { once: true }))]);
  }

  /** Puts one that waits right behind what is at work. */
  putNext(id: string): void {
    const [first, ...rest] = this.places;
    const place = rest.find((p) => p.id === id);
    if (!place) return;
    this.places = [first!, place, ...rest.filter((p) => p !== place)];
    this.tell();
  }

  placeOf = (id: string): number => this.places.findIndex((p) => p.id === id);

  rename(id: string, title: string): void {
    const place = this.places.find((p) => p.id === id);
    if (!place) return;
    place.title = title;
    this.tell();
  }

  private tell(): void {
    this.places.forEach((p, i) => i && p.behind(this.places.slice(0, i).map(({ title }) => title)));
  }
}

/** What goes on for minutes has a line of its own, so that nobody waits for a whole film with something that takes a moment. */
const lines = { long: new Line(), short: new Line() };
/** What takes a moment and is at work now. An export rests between two frames for as long as there is some, so that it has the graphics card for itself. */
export const shortWork = (): Line['now'] => lines.short.now;
/** Whether so many seconds of film or sound belong into the line for long work. */
export const isLong = (seconds: number): boolean => seconds > 120;

export const putNext = (id: string): void => Object.values(lines).forEach((line) => line.putNext(id));
/** Where it stands in its line: 0 is at work, 1 comes next, and -1 is not in line. */
export const placeInLine = (id: string): number => Math.max(...Object.values(lines).map((line) => line.placeOf(id)));

/** For work whose name is only known once it has begun. */
export function renameTask(id: string, title: string): void {
  here.get(id)?.rename(title);
  Object.values(lines).forEach((line) => line.rename(id, title));
}

export const waitsFor = ([next, ...more]: string[]): string => `Waits for: ${next}${more.length ? `, then ${more.length} more` : ''}`;

const put = (job: Job): void => useApp.setState((s) => ({ jobs: { ...s.jobs, [job.id]: job } }));

/** Starts the work and returns at once. `done` rejects with a reason a person can read. */
export function runTask<T>(fields: { title: string; kind: JobKind; assetId?: string; modelId?: string; signal?: AbortSignal; long?: boolean }, work: (tools: Work) => Promise<T>, assetOf?: (result: T) => string): { jobId: string; done: Promise<T> } {
  const { signal, long = false, ...rest } = fields;
  const jobId = `here_${nextId++}`;
  const projectId = getProject().id;
  const attempt = async (): Promise<T> => {
    const stop = new AbortController();
    signal?.addEventListener('abort', () => stop.abort(signal.reason), { once: true, signal: stop.signal });
    if (signal?.aborted) stop.abort(signal.reason);
    here.set(jobId, { stop, rename: (title) => change({ title: (rest.title = title) }), again: () => void attempt().catch(() => {}), by: signal });
    let job: Job = { ...rest, id: jobId, projectId, status: 'queued', progress: null, provider: 'local', createdAt: Date.now(), updatedAt: Date.now(), costUsd: 0 };
    const change = (next: Partial<Job>) => put((job = { ...job, ...next, updatedAt: Date.now() }));
    put(job);
    try {
      const result = await lines[long ? 'long' : 'short'].take({ id: jobId, title: job.title, behind: (titles) => change({ message: waitsFor(titles) }) }, stop.signal, () => {
        change({ status: 'running', message: undefined });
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

const isActive = (job: Job | undefined): job is Job => job?.status === 'queued' || job?.status === 'running';
/** What this window does at the moment for whoever holds the signal. What is at work comes before what waits. */
export function workFor(signal: AbortSignal | undefined, { jobs } = useApp.getState()): Job | undefined {
  const mine = signal ? [...here].flatMap(([id, { by }]) => (by === signal && isActive(jobs[id]) ? jobs[id] : [])) : [];
  return mine.find((job) => job.status === 'running') ?? mine[0];
}
export const useWorkFor = (signal: AbortSignal | undefined): Job | undefined => useApp((s) => workFor(signal, s));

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
  if ([...here.keys()].some((id) => isActive(useApp.getState().jobs[id]))) event.preventDefault();
});
