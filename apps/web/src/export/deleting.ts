/** Deleting finished exports and pages with their files. Nothing goes before a person has seen it and said yes, also when an assistant asks. */
import type { Job, RemovedExports } from '@cutroom/core';
import { create } from 'zustand';
import { api } from '../lib/api';
import { onServerEvent } from '../lib/events';
import { getProject } from '../state/project';
import { showFiles, useKept } from './queue';

/** A finished file in the exports folder. */
export interface OnDisk {
  jobId: string;
  fileName: string;
  sizeBytes: number;
  at: number;
  /** Something to send to somebody, made of exports. */
  isPage: boolean;
}

interface Question {
  /** What to delete. Left out: the person chooses by age. */
  jobIds?: string[];
  /** Who wants it, when it is not the person. */
  askedBy?: string;
  /** The first answer counts. Null: everything stays. */
  answer: (removed: Promise<RemovedExports> | null) => void;
}

/** `times` goes up when something was deleted, also in another window. */
export const useDeleting = create<{ question: Question | null; times: number }>(() => ({ question: null, times: 0 }));

/** Several are deleted at once, and each is told by itself. */
const TOGETHER_MS = 100;
let told: ReturnType<typeof setTimeout> | undefined;
onServerEvent((event) => {
  if (event.type !== 'job-removed') return;
  clearTimeout(told);
  told = setTimeout(() => useDeleting.setState((s) => ({ times: s.times + 1 })), TOGETHER_MS);
});

/** Asks in the list of exports. */
export function openDeleting({ answer = () => {}, ...about }: Partial<Question> = {}): void {
  keepAll();
  useDeleting.setState({ question: { ...about, answer } });
  showFiles();
}

/** Closes the question. Without an answer until now everything stays. */
export function keepAll(): void {
  useDeleting.getState().question?.answer(null);
  useDeleting.setState({ question: null });
}

/** For an assistant: resolves when the person has decided, with null when everything stays. */
export function askToDelete(jobIds: string[], askedBy: string, signal: AbortSignal): Promise<RemovedExports | null> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      reject(signal.reason as Error);
      keepAll();
    };
    signal.addEventListener('abort', stop, { once: true });
    openDeleting({ jobIds, askedBy, answer: (removed) => { signal.removeEventListener('abort', stop); resolve(removed); } });
  });
}

export async function deleteFiles(jobIds: string[]): Promise<RemovedExports> {
  const answer = await api.removeExports(getProject().id, jobIds);
  useKept.setState(({ facts }) => ({ facts: Object.fromEntries(Object.entries(facts).filter(([id]) => !answer.removed.includes(id))) }));
  return answer;
}

export const onDisk = (exports: Job[], pages: Job[]): OnDisk[] =>
  [...exports, ...pages].map((job) => ({ jobId: job.id, fileName: job.fileName!, sizeBytes: job.sizeBytes ?? 0, at: job.updatedAt, isPage: job.kind === 'page' })).sort((a, b) => b.at - a.at);

export const roomOf = (files: OnDisk[]): number => files.reduce((sum, f) => sum + f.sizeBytes, 0);

const DAY_MS = 86_400_000;
/** In days. */
export const AGES = { day: 1, week: 7, month: 30, all: 0 } as const;
export type Age = keyof typeof AGES;

export const olderThan = (files: OnDisk[], days: number, now = Date.now()): OnDisk[] => files.filter((f) => f.at <= now - days * DAY_MS);

/** What to begin with: the longest time after which there is something to delete, and never everything. */
export const firstAge = (files: OnDisk[], now?: number): Age | null => (['month', 'week', 'day'] as const).find((age) => olderThan(files, AGES[age], now).length) ?? null;
