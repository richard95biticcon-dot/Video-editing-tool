/** Which finished work is worth a message from the system, and what it says. */
import type { Job } from '@cutroom/core';
import type { Item } from '../ai/agent/chat';
import type { PriceLine } from '../ai/generate';
import { money, plural } from '../lib/format';

/** Whoever waited less than this is still there. Milliseconds. */
export const LONG = 8000;

const NAMES: Partial<Record<Job['kind'], string>> = { export: 'export', page: 'page', generate: 'file', split: 'recording', transcribe: 'transcript' };
/** An export is drawn by this window and written by the server. The window's own entry stands for both. */
export const isLong = ({ kind, id }: Pick<Job, 'kind' | 'id'>): boolean => kind in NAMES && (kind !== 'export' || id.startsWith('here_'));
export const isActive = ({ status }: Pick<Job, 'status'>): boolean => status === 'queued' || status === 'running';

/** What ended between two looks at the list. Whoever cancels something knows that it is over. */
export const endedSince = (before: Readonly<Record<string, Job>>, now: Job[]): Job[] =>
  now.filter((job) => isLong(job) && !isActive(job) && job.status !== 'cancelled' && before[job.id] && isActive(before[job.id]!));

export interface News {
  /** "answer": an assistant waits for the person, or has finished what it was asked for. */
  kind: Job['kind'] | 'answer';
  title: string;
  body: string;
  /** The same work told by two windows is one message. */
  tag: string;
}

const failure = ({ kind, id, title, error }: Job): News => ({ kind, title: `${title} did not finish.`, body: [error?.message, error?.hint].filter(Boolean).join(' '), tag: id });

/** What the AI makes, whatever becomes of it. */
export const isMaking = ({ kind }: Pick<Job, 'kind'>): boolean => kind === 'generate' || kind === 'split';

/** A task is called after what is being done, as in Making "Pan" or Taking "Pan" apart. Once that is over, "Pan" is left. */
const thingOf = (title: string): string => title.replace(/^(Making|Transcribing) (?=")/, '').replace(/^Taking (".*") apart$/, '$1');
/** What a finished task is called in a list. */
export const resultOf = (title: string): string =>
  /^Taking ".*" apart$/.test(title) ? `The parts of ${thingOf(title)}` : `${/^Transcribing "/.test(title) ? 'The transcript of ' : ''}${thingOf(title)}`;
export const isReady = ({ title }: Pick<Job, 'title'>): string => `${resultOf(title)} ${title.startsWith('Taking "') ? 'are' : 'is'} ready.`;

function success(jobs: Job[], project: string): News {
  const [first] = jobs;
  const { kind, id } = first!;
  return jobs.length > 1
    ? { kind, title: `${plural(jobs.length, NAMES[kind]!)} are ready.`, body: jobs.map((job) => thingOf(job.title)).join(', '), tag: id }
    : { kind, title: isReady(first!), body: project, tag: id };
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

/** Somebody asks whether something may be made for this price. */
export function priceNews(who: string, title: string, lines: readonly Pick<PriceLine, 'usd'>[]): News {
  const known = lines.reduce((sum, { usd }) => sum + (usd ?? 0), 0);
  const price = lines.some(({ usd }) => usd === null) ? 'The vendor does not say what it costs.' : `It costs ${money(known)}.`;
  return { kind: 'answer', title: `${who} waits for your answer.`, body: `${title}. ${price}`, tag: 'answer' };
}

const ASKS = { address: 'It wants to open an address you have not named.', consent: 'It wants to know whether somebody agreed to be shown.', plan: 'It has a plan and wants to know whether it may begin.' };

type Question = Extract<Item, { type: 'price' | keyof typeof ASKS }>;
const open = (items: readonly Item[]) => items.findLast((item): item is Question => (item.type === 'price' || item.type in ASKS) && (item as Question).answer === 'open');

/** What the copilot has to say to whoever is elsewhere: a question it waits with, or that it is done after more than a moment. */
export function copilotNews(before: { items: readonly Item[]; busy: boolean }, now: { items: readonly Item[]; busy: boolean }, waited: number): News | null {
  const question = open(now.items);
  if (question && question.id !== open(before.items)?.id) {
    if (question.type === 'price') return priceNews('The copilot', question.title, question.lines);
    return { kind: 'answer', title: 'The copilot waits for your answer.', body: ASKS[question.type], tag: 'answer' };
  }
  if (!before.busy || now.busy || waited < LONG) return null;
  const last = now.items.findLast((item) => item.type === 'text' || item.type === 'trouble' || item.type === 'pause');
  if (last?.type === 'pause') return { kind: 'answer', title: 'The copilot waits for your go.', body: 'It has worked for a while and has more to do.', tag: 'answer' };
  if (last?.type === 'trouble') return { kind: 'answer', title: 'The copilot could not go on.', body: [last.message, last.hint].filter(Boolean).join(' '), tag: 'answer' };
  return { kind: 'answer', title: 'The copilot is done.', body: last?.type === 'text' ? last.text.replace(/[*_`#]/g, '').trim().split('\n')[0]!.slice(0, 160) : '', tag: 'answer' };
}
