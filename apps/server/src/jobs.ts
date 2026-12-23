/** Everything slow runs here: queued per kind, written to disk, and picked up again after a restart. */
import { isId, makeId, type Job, type JobKind, type JobStatus } from '@cutroom/core';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { ServerError, type Events, type JobContext, type JobHandler, type Jobs } from './contracts';
import { notFound, toApiError } from './errors';
import { exists, Lock, readJson, writeAtomic } from './files';
import type { Paths } from './paths';

interface Saved {
  job: Job;
  state: unknown;
  /** Taken off the job list. A finished export stays in the list of exports, and a page in that of pages. */
  dismissed?: boolean;
}

interface Entry extends Saved {
  stop?: AbortController;
  running?: Promise<void>;
  timer?: NodeJS.Timeout;
}

const TELL_EVERY_MS = 200;
const CANCEL_WAIT_MS = 3_000;
const KEEP_FINISHED_MS = 14 * 86_400_000;

export const isFinished = (status: JobStatus): boolean => status !== 'queued' && status !== 'running';
/** Exports, and pages made of them. Their files stay until the person deletes them, so what is known about them stays as well. */
const isKept = ({ job }: Entry): boolean => (job.kind === 'export' || job.kind === 'page') && job.status === 'done';

export class JobQueue implements Jobs {
  private readonly entries = new Map<string, Entry>();
  private readonly handlers = new Map<JobKind, JobHandler<unknown>>();
  private readonly writes = new Lock();
  private opened = false;
  private closing = false;
  private latest = 0;

  constructor(private readonly paths: Paths, private readonly events: Events) {}

  register<S>(kind: JobKind, handler: JobHandler<S>): void {
    this.handlers.set(kind, handler as JobHandler<unknown>);
    this.pump(kind);
  }

  async start<S>(fields: Pick<Job, 'projectId' | 'kind' | 'title'> & Partial<Job>, state: S): Promise<Job> {
    if (!(await exists(this.paths.project(fields.projectId)))) throw notFound('That project');
    // Never the same twice, so that jobs started together keep their order in every list.
    const now = (this.latest = Math.max(Date.now(), this.latest + 1));
    const entry: Entry = { job: { progress: null, ...fields, id: makeId('job'), status: 'queued', createdAt: now, updatedAt: now }, state };
    await mkdir(dirname(this.file(entry)), { recursive: true });
    await this.persist(entry);
    this.entries.set(entry.job.id, entry);
    this.tell(entry);
    this.pump(entry.job.kind);
    return { ...entry.job };
  }

  get(id: string): Job | undefined {
    const entry = this.entries.get(id);
    return entry && { ...entry.job };
  }

  /** Newest first. */
  list(projectId?: string): Job[] {
    return this.newest((e) => !e.dismissed && (!projectId || e.job.projectId === projectId));
  }

  /** Finished exports or pages of a project, including those taken off the job list. */
  exports(projectId: string, kind: 'export' | 'page' = 'export'): Job[] {
    return this.newest((e) => isKept(e) && e.job.kind === kind && e.job.projectId === projectId);
  }

  /** Those of them whose files are still there. */
  async files(projectId: string, kind: 'export' | 'page'): Promise<Job[]> {
    // Who deletes a file by hand frees its name, so an earlier job may have had the same one.
    const last = new Map<string, Job>();
    const jobs = this.exports(projectId, kind);
    for (const job of jobs) if (job.updatedAt > (last.get(job.fileName!)?.updatedAt ?? 0)) last.set(job.fileName!, job);
    const there = await Promise.all(jobs.map((job) => last.get(job.fileName!) === job && exists(this.paths.project(projectId, 'exports', job.fileName!))));
    return jobs.filter((_, i) => there[i]);
  }

  /** What was saved with a job for doing its work. */
  state<S>(id: string): S | undefined {
    return this.entries.get(id)?.state as S | undefined;
  }

  async cancel(id: string): Promise<Job> {
    const entry = this.entry(id);
    if (isFinished(entry.job.status)) throw new ServerError('conflict', 'That job has already finished.', undefined, 409);
    if (entry.running) {
      Object.assign(entry.job, { message: 'Stopping…', updatedAt: Date.now() });
      this.tell(entry);
      entry.stop?.abort();
      await Promise.race([entry.running, wait(CANCEL_WAIT_MS)]);
    } else await this.change(entry, { status: 'cancelled' });
    return { ...entry.job };
  }

  /** Runs a job again with the state it saved last. Always a person's decision, also for "unknown" ones. */
  async retry(id: string): Promise<Job> {
    const entry = this.entry(id);
    if (!isFinished(entry.job.status)) throw new ServerError('conflict', 'That job is still running.', undefined, 409);
    if (entry.job.status === 'done') throw new ServerError('conflict', 'That job is already done.', undefined, 409);
    delete entry.dismissed;
    await this.change(entry, { status: 'queued', progress: null, message: undefined, error: undefined, idle: undefined });
    this.pump(entry.job.kind);
    return { ...entry.job };
  }

  /** `forGood`: also what is known about an export whose file was deleted. */
  async dismiss(id: string, forGood = false): Promise<void> {
    const entry = this.entry(id);
    if (!isFinished(entry.job.status)) throw new ServerError('conflict', 'That job is still running.', 'Cancel it first.', 409);
    if (isKept(entry) && !forGood) {
      entry.dismissed = true;
      await this.persist(entry);
    } else await this.forget(entry);
    this.events.publish({ type: 'job-removed', jobId: id });
  }

  /** Stops everything a removed project still had going. */
  async dropProject(projectId: string): Promise<void> {
    const mine = [...this.entries.values()].filter((e) => e.job.projectId === projectId);
    for (const entry of mine) if (!isFinished(entry.job.status)) await this.cancel(entry.job.id).catch(() => {});
    for (const entry of mine) this.entries.delete(entry.job.id);
  }

  async load(): Promise<void> {
    const found: Saved[] = [];
    for (const projectId of await readdir(this.paths.projects).catch(() => [])) {
      if (!isId(projectId, 'prj')) continue;
      const folder = this.paths.project(projectId, 'jobs');
      for (const name of await readdir(folder).catch(() => [])) {
        const saved = name.endsWith('.json') ? await readJson<Saved>(join(folder, name)) : null;
        if (saved?.job?.id && saved.job.projectId === projectId) found.push(saved);
      }
    }
    for (const saved of found.sort((a, b) => a.job.createdAt - b.job.createdAt)) {
      if (isFinished(saved.job.status) && !isKept(saved) && Date.now() - saved.job.updatedAt > KEEP_FINISHED_MS) await this.forget(saved);
      else this.entries.set(saved.job.id, { ...saved });
    }
  }

  /** Starts the queues. Called once every kind of job has its handler. */
  async open(): Promise<void> {
    for (const entry of [...this.entries.values()]) if (entry.job.status === 'running') await this.recover(entry);
    this.opened = true;
    for (const kind of this.handlers.keys()) this.pump(kind);
  }

  /**
   * Leaves running jobs marked as running on disk, so the next start can decide what to do with them. The reason tells
   * handlers this is not a person cancelling: work a vendor is already doing should carry on and be picked up later.
   */
  async close(): Promise<void> {
    this.closing = true;
    const running = [...this.entries.values()].flatMap((entry) => {
      clearTimeout(entry.timer);
      entry.stop?.abort(new ServerError('closing', 'Cutroom is closing.'));
      return entry.running ?? [];
    });
    await Promise.race([Promise.allSettled(running), wait(5_000, undefined, { ref: false })]);
  }

  private async recover(entry: Entry): Promise<void> {
    const choice = this.handlers.get(entry.job.kind)?.onRestart({ ...entry.job }, entry.state) ?? 'fail';
    if (choice === 'resume') return this.change(entry, { status: 'queued', progress: null, message: undefined, idle: undefined });
    if (choice === 'unknown') {
      const error = { code: 'unknown', message: 'Cutroom was closed while this request was being sent, so it is not certain whether it went through.', hint: 'Check your account with the provider before you run it again.' };
      return this.change(entry, { status: 'unknown', message: undefined, error });
    }
    return this.change(entry, { status: 'failed', message: undefined, error: { code: 'interrupted', message: 'Cutroom was closed before this finished.', hint: 'Start it again.' } });
  }

  private pump(kind: JobKind): void {
    const handler = this.handlers.get(kind);
    if (!handler || !this.opened || this.closing) return;
    const same = [...this.entries.values()].filter((e) => e.job.kind === kind);
    const room = handler.concurrency - same.filter((e) => e.running).length;
    for (const entry of same.filter((e) => e.job.status === 'queued' && !e.running).slice(0, Math.max(0, room))) {
      entry.running = this.execute(entry, handler).finally(() => {
        entry.running = undefined;
        this.pump(kind);
      });
    }
  }

  private async execute(entry: Entry, handler: JobHandler<unknown>): Promise<void> {
    const stop = (entry.stop = new AbortController());
    let outcome: Partial<Job>;
    try {
      await this.change(entry, { status: 'running', progress: null, message: undefined, error: undefined });
      // Cancelled while that was being written: a handler that only listens for the abort would never hear of it.
      stop.signal.throwIfAborted();
      const extra = await handler.run(this.context(entry, stop.signal));
      // A result that arrived in spite of the cancel is kept: it may have been paid for.
      outcome = stop.signal.aborted && !extra ? { status: 'cancelled' } : { ...extra, status: 'done', progress: 1 };
    } catch (failure) {
      const error = toApiError(failure);
      if (error.code === 'unknown') outcome = { status: 'unknown', error };
      else outcome = stop.signal.aborted ? { status: 'cancelled' } : { status: 'failed', error };
      if (error.code === 'internal' && !stop.signal.aborted) console.error(`Job ${entry.job.id} (${entry.job.title}) failed:`, failure);
    }
    if (!this.closing) await this.change(entry, { message: undefined, ...(outcome.status === 'failed' ? {} : { idle: undefined }), ...outcome });
  }

  private context(entry: Entry, signal: AbortSignal): JobContext<unknown> {
    return {
      job: entry.job,
      signal,
      get state() {
        return entry.state;
      },
      save: async (state) => {
        entry.state = state;
        await this.persist(entry);
      },
      progress: (value, message) => {
        Object.assign(entry.job, { progress: value === null ? null : Math.min(1, Math.max(0, value)), updatedAt: Date.now() }, message === undefined ? {} : { message });
        entry.timer ??= setTimeout(() => this.tell(entry), TELL_EVERY_MS);
      },
      idle: (waits) => {
        if (waits === Boolean(entry.job.idle)) return;
        if (waits) entry.job.idle = true;
        else delete entry.job.idle;
        this.tell(entry);
      },
    };
  }

  private async change(entry: Entry, fields: Partial<Job>): Promise<void> {
    Object.assign(entry.job, fields, { updatedAt: Date.now() });
    for (const key of Object.keys(entry.job) as (keyof Job)[]) if (entry.job[key] === undefined) delete entry.job[key];
    // A full disk must not stop the work or hide its result from the person waiting for it.
    await this.persist(entry).catch((error) => console.error(`Job ${entry.job.id} could not be saved:`, error));
    this.tell(entry);
  }

  private tell(entry: Entry): void {
    clearTimeout(entry.timer);
    entry.timer = undefined;
    if (this.entries.has(entry.job.id)) this.events.publish({ type: 'job', job: { ...entry.job } });
  }

  private file({ job }: Saved): string {
    return this.paths.job(job.projectId, job.id);
  }

  private persist({ job, state, dismissed }: Entry): Promise<void> {
    const text = () => JSON.stringify({ job, state, ...(dismissed ? { dismissed } : {}) });
    return this.writes.run(job.id, () => writeAtomic(this.paths.job(job.projectId, job.id), text()));
  }

  private async forget(entry: Saved): Promise<void> {
    this.entries.delete(entry.job.id);
    await this.writes.run(entry.job.id, () => rm(this.file(entry), { force: true }));
  }

  private newest(wanted: (entry: Entry) => boolean): Job[] {
    return [...this.entries.values()].filter(wanted).map((e) => ({ ...e.job })).sort((a, b) => b.createdAt - a.createdAt);
  }

  private entry(id: string): Entry {
    const entry = this.entries.get(id);
    if (!entry) throw notFound('That job', 'It may have been dismissed.');
    return entry;
  }
}
