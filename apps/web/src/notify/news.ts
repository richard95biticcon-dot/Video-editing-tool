/** Which finished work is worth a message from the system, and what it says. */
import type { Job } from '@cutroom/core';
import { plural } from '../lib/format';

/** Whoever waited less than this is still there. Milliseconds. */
export const LONG = 8000;

const NAMES: Partial<Record<Job['kind'], string>> = { export: 'export', page: 'page', generate: 'file', transcribe: 'transcript' };
/** An export is drawn by this window and written by the server. The window's own entry stands for both. */
export const isLong = ({ kind, id }: Pick<Job, 'kind' | 'id'>): boolean => kind in NAMES && (kind !== 'export' || id.startsWith('here_'));
export const isActive = ({ status }: Pick<Job, 'status'>): boolean => status === 'queued' || status === 'running';

/** What ended between two looks at the list. Whoever cancels something knows that it is over. */
export const endedSince = (before: Readonly<Record<string, Job>>, now: Job[]): Job[] =>
  now.filter((job) => isLong(job) && !isActive(job) && job.status !== 'cancelled' && before[job.id] && isActive(before[job.id]!));

export interface News {
  kind: Job['kind'];
  title: string;
  body: string;
  /** The same work told by two windows is one message. */
  tag: string;
}

const failure = ({ kind, id, title, error }: Job): News => ({ kind, title: `${title} did not finish.`, body: [error?.message, error?.hint].filter(Boolean).join(' '), tag: id });

function success(jobs: Job[], project: string): News {
  const [first] = jobs;
  const { kind, id, title } = first!;
  return jobs.length > 1
    ? { kind, title: `${plural(jobs.length, NAMES[kind]!)} are ready.`, body: jobs.map((job) => job.title).join(', '), tag: id }
    : { kind, title: `${title} is ready.`, body: project, tag: id };
}

/** One press of a button starts all of these. Milliseconds. */
const TOGETHER = 3000;
const together = (a: Job, b: Job): boolean => a.kind === b.kind && Math.abs(a.createdAt - b.createdAt) < TOGETHER;

/** Failures are told at once. What went well waits for whatever was started together with it, so that ten pictures are one message. */
export function newsOf(ended: Job[], now: Job[], project: string): { tell: News[]; wait: Job[] } {
  const busy = now.filter((job) => isLong(job) && isActive(job));
  const good = ended.filter((job) => job.status === 'done');
  const wait = good.filter((job) => busy.some((other) => together(job, other)));
  const groups: Job[][] = [];
  for (const job of good.filter((job) => !wait.includes(job))) {
    const group = groups.find((jobs) => jobs.some((other) => together(job, other)));
    if (group) group.push(job);
    else groups.push([job]);
  }
  const long = groups.filter((jobs) => Math.max(...jobs.map((job) => job.updatedAt)) - Math.min(...jobs.map((job) => job.createdAt)) >= LONG);
  return { tell: [...ended.filter((job) => job.status !== 'done').map(failure), ...long.map((jobs) => success(jobs, project))], wait };
}
