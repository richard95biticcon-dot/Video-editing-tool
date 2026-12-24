/**
 * Exports that wait, run and are done. Lives outside of the export window, so they go on while the person edits. Those that the server writes
 * also outlive this page: everything about them is left there, and the next page that opens the project carries on.
 */
import type { ExportLeft, Job, Project } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api, ApiFailure } from '../lib/api';
import { bytes, clock } from '../lib/format';
import { HAND } from '../lib/hand';
import { until } from '../lib/until';
import { showError, toast, useApp } from '../state/app';
import { getProject, useProject, useProjectStore } from '../state/project';
import { cancelJob, dismissJob, renameTask, retryJob, runTask, type Work } from '../state/tasks';
import { openExport, useExport } from '../state/view';
import { claim, isActive, letGo, oneByOne, othersOf } from './claims';
import { readOrder } from './order';
import { byServer, draw, leaveWithServer, madeBy, makeFile, type Made } from './run';
import { estimate, formatOf, kindOf, type Experience, type ExportSettings } from './settings';

export interface Wish {
  sequenceId: string;
  /** Without the ending. */
  name: string;
  settings: ExportSettings;
}

/** One file, as this window knows it. Its progress is in the task list under the same id. */
export interface Entry extends Wish {
  id: string;
  projectId: string;
  fileName: string;
  startedAt: number;
  /** Its job on the server, empty until that has answered. Null for what this window writes alone. */
  jobId: string | null;
  made?: Made;
}

/** What the server does not know about an export. Kept by the id of its job. */
export interface Facts extends Partial<Omit<Made, 'url' | 'jobId'>> {
  sequenceId: string;
  settings: ExportSettings;
}

interface Kept {
  facts: Record<string, Facts>;
  experience: Record<string, Experience>;
}

const STORE = 'cutroom.exports';
export const useQueue = create<{ entries: Entry[] }>(() => ({ entries: [] }));
export const useKept = create<Kept>()(persist((): Kept => ({ facts: {}, experience: {} }), { name: STORE, version: 1 }));
/** What one window finds out about an export, the next one shows. */
window.addEventListener('storage', ({ key }) => key === STORE && void useKept.persist.rehydrate());
const REMEMBERED = 300;

const entryOf = (id: string): Entry | undefined => useQueue.getState().entries.find((e) => e.id === id);
const change = (id: string, fields: Partial<Entry>): void => useQueue.setState((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...fields } : e)) }));

function remember(jobId: string, about: Wish, fields: Partial<Facts> = {}): void {
  const { sequenceId, settings } = about;
  useKept.setState(({ facts: { [jobId]: known, ...facts } }) => ({ facts: Object.fromEntries([...Object.entries(facts), [jobId, { ...known, ...fields, sequenceId, settings }]].slice(-REMEMBERED)) as Kept['facts'] }));
}

/** Shorter exports say little: starting up and finishing take most of their time. */
const TELLING_SECONDS = 3;

function learn(request: ExportLeft['request'], settings: ExportSettings, { sizeBytes, took = 0 }: Made): void {
  const every = settings.format === 'gif' ? settings.every : 1;
  const expected = estimate({ request, every }, settings);
  if (!expected?.bytes || took < TELLING_SECONDS) return;
  const kind = kindOf(settings);
  const now = { size: sizeBytes / expected.bytes, pace: (request.width * request.height * request.frames * every) / 1e6 / took };
  useKept.setState(({ experience }) => {
    const before = experience[kind] ?? now;
    return { experience: { ...experience, [kind]: { size: (before.size + now.size) / 2, pace: (before.pace + now.pace) / 2 } } };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Making files

/** Puts files in the queue. Films are made one after the other, and what takes a moment goes beside them. */
export function startExports(wishes: Wish[]): void {
  const project = getProject();
  const { jobs } = useApp.getState();
  // One that was cancelled is done with once the same is made again.
  for (const old of useQueue.getState().entries) {
    if (jobs[old.id]?.status === 'cancelled' && wishes.some((w) => w.sequenceId === old.sequenceId && w.settings.format === old.settings.format)) void forget(old);
  }
  for (const wish of wishes) {
    const fileName = `${wish.name}.${formatOf(wish.settings.format).ext}`;
    if (byServer({ settings: wish.settings, ...tools() })) leave(begin(wish, fileName, seeThrough), wish, project);
    else {
      // Trying again after a mistake was put right has to use the project as it is then.
      let asked: Project | null = project;
      begin(wish, fileName, (id, work) => {
        const now = asked ?? openProject(entryOf(id)!.projectId);
        asked = null;
        return makeFile({ ...wish, ...tools(), project: now }, work);
      });
    }
  }
}

const tools = () => {
  const { dataDir = '', ffmpeg = null } = useApp.getState().settings ?? {};
  return { dataDir, ffmpeg };
};

function openProject(projectId: string): Project {
  const { project } = useProjectStore.getState();
  if (project?.id !== projectId) throw new ApiFailure('invalid', 'The project of this export is not open any more.', 'Open it and export from there.', 0);
  return project;
}

/** Puts one file in the line of this window. What it writes alone takes a moment. */
function begin(wish: Wish, fileName: string, make: (id: string, work: Work) => Promise<Made>, more: Partial<Entry> = {}): string {
  // Sound is mixed in a moment, however long it is.
  const long = byServer({ settings: wish.settings, ...tools() }) && formatOf(wish.settings.format).part !== 'sound';
  const { jobId: id, done } = runTask({ title: fileName, kind: 'export', long }, async (work): Promise<void> => {
    change(id, { made: await make(id, work) });
  });
  // The reason is shown in the list.
  done.catch(() => {});
  useQueue.setState((s) => ({ entries: [...s.entries, { ...wish, id, projectId: getProject().id, fileName, startedAt: Date.now(), jobId: null, ...more }] }));
  return id;
}

/** The number that the server gives each export, by the id of the entry. */
const numbers = new Map<string, Promise<string>>();

/** Leaves an export with the server, and claims it before any other window can. */
function leave(id: string, wish: Wish, project: Project): void {
  change(id, { jobId: '' });
  const number = oneByOne(async () => {
    const job = await leaveWithServer({ ...wish, ...tools(), project });
    await claim(job.id);
    change(id, { jobId: job.id, fileName: job.fileName! });
    renameTask(id, job.fileName!);
    remember(job.id, wish);
    return job.id;
  });
  numbers.set(id, number);
  // The task says so when it is its turn, and trying again then asks once more.
  number.catch(() => change(id, { jobId: null }));
}

/** So many times it may stop at the same place before it asks for a person. */
const TRIES = 3;
/** The page hears that the server is gone in several ways, one after the other. */
const GONE_MS = 1000;

const reconnected = async (signal: AbortSignal): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, GONE_MS));
  await until((listen) => useApp.subscribe(listen), () => useApp.getState().connected, signal);
};

/** Stays with an export until its file is there. Goes on by itself when the server was away. `byItself`: no person has asked for this attempt. */
async function seeThrough(id: string, work: Work, byItself = false): Promise<Made> {
  const entry = entryOf(id)!;
  if (!numbers.has(id)) leave(id, entry, openProject(entry.projectId));
  const jobId = await numbers.get(id)!.catch((error) => {
    numbers.delete(id);
    throw error;
  });
  let [at, times] = [-1, 0];
  for (;;) {
    try {
      if (!(await claim(jobId))) throw new ApiFailure('conflict', 'Another window is making this file.', undefined, 0);
      const left = await api.carryOnExport(jobId, HAND);
      const { request, kept } = left;
      if (left.job.status !== 'done') {
        [at, times] = [kept, kept === at ? times + 1 : 0];
        if (Math.max(times, byItself ? left.tries : 0) >= TRIES) throw stuck(left);
        await draw(left, work, (drawn) => remember(jobId, entry, drawn));
      }
      const { job } = await api.finishExport(jobId);
      const { loudness, took } = useKept.getState().facts[jobId] ?? {};
      const made = madeBy(job, request, { ...(loudness ? { loudness } : {}), ...(took ? { took } : {}) });
      const { url: _url, jobId: _id, ...facts } = made;
      remember(jobId, entry, facts);
      learn(request, entry.settings, made);
      return made;
    } catch (error) {
      work.signal.throwIfAborted();
      const { code, message, hint } = error as ApiFailure;
      if (code === 'offline') {
        work.progress(null, 'Waits for the local server, and goes on by itself');
        await reconnected(work.signal);
        continue;
      }
      if (code === 'conflict' || code === 'cancelled') standAside(entry);
      // It stays with the server, also after this page is gone. Whatever has failed there already is not touched by this.
      else await api.giveUpExport(jobId, { message, hint }).catch(() => {});
      throw error;
    }
  }
}

const stuck = ({ kept, request: { fps: [num, den] } }: ExportLeft): ApiFailure =>
  new ApiFailure('stuck', `This export has stopped ${TRIES} times ${kept ? `at about ${clock((kept * den) / num)}` : 'at its beginning'}.`, 'Look at what the video shows there. "Carry on" tries once more. When that does not help, export it again with a smaller size.', 0);

// ---------------------------------------------------------------------------------------------------------------------
// Ending them

/** Entries that go away without a word as soon as their task has ended. */
const aside = new Set<string>();

/** Another window has this one, or somebody has ended it there. The server's side of it stays as it is. */
function standAside({ id }: Entry): void {
  const entry = entryOf(id);
  if (!entry) return;
  numbers.delete(id);
  if (entry.jobId) letGo(entry.jobId);
  change(id, { jobId: null });
  if (isActive(useApp.getState().jobs[id])) {
    aside.add(id);
    void cancelJob(id);
  } else void forget(entry);
}

/** Ends an export on the server and removes what is there of it. */
export async function drop(jobId: string): Promise<void> {
  try {
    // It may have ended by itself.
    await api.cancelJob(jobId).catch((error: ApiFailure) => {
      if (error.code === 'offline') throw error;
    });
    await api.dismissJob(jobId);
  } catch (error) {
    if ((error as ApiFailure).code === 'offline') return reconnected(new AbortController().signal).then(() => drop(jobId));
  }
  letGo(jobId);
}

/** Takes those that wait off the list, the last one first, so that none of them begins in between. */
export function callOffWaiting(entries: readonly Entry[]): void {
  for (const { id } of entries.toReversed()) {
    aside.add(id);
    void cancelJob(id).catch(showError);
  }
}

/** Ends what the server has of an entry, if it knows of it. */
async function callOff({ id }: Entry): Promise<void> {
  const number = numbers.get(id);
  numbers.delete(id);
  change(id, { jobId: null });
  await number?.then(drop, () => {});
}

/** Takes it off the list. Resolves when nothing is left of it on the server either. */
export async function forget(entry: Entry): Promise<void> {
  if (entry.made && !entry.made.jobId) URL.revokeObjectURL(entry.made.url);
  useQueue.setState((s) => ({ entries: s.entries.filter((e) => e.id !== entry.id) }));
  void dismissJob(entry.id);
  await callOff(entry);
}

/** From the beginning, with the project as it is now. `gone` resolves when the old one is, so that the new file gets its name. */
export async function startAgain({ sequenceId, name, settings }: Wish, gone: Promise<void>): Promise<void> {
  await gone;
  startExports([{ sequenceId, name, settings }]);
}

/** Which page of the window to show when it opens. "show" is the one for making something to show to others, "account" the one for an ad account. */
export const useExportPage = create<{ page: 'new' | 'files' | 'show' | 'account' }>(() => ({ page: 'new' }));

export function showFiles(): void {
  useExportPage.setState({ page: 'files' });
  openExport();
}

/** Once a file is there, the server lists it with everything one can do with it, and the task that made it has served its purpose. */
function ready(entry: Entry): void {
  const made = entry.made!;
  numbers.delete(entry.id);
  if (made.jobId) letGo(made.jobId);
  if (!useExport.getState().open) toast(`${made.fileName} is ready.`, { tone: 'ok', detail: made.jobId ? bytes(made.sizeBytes) : 'It is in your downloads.', action: { label: 'Show', run: showFiles } });
  // Not while the news of it is still being passed on.
  if (made.jobId) queueMicrotask(() => void forget(entry));
}

useApp.subscribe(({ jobs }, { jobs: before }) => {
  if (jobs === before) return;
  for (const entry of useQueue.getState().entries) {
    const [status, then] = [jobs[entry.id]?.status, before[entry.id]?.status];
    const [there, thereThen] = entry.jobId ? [jobs[entry.jobId], before[entry.jobId]] : [];
    // Taken off the list of tasks.
    if (then && !status && !entry.made) void forget(entry);
    // Ended or carried on with in another window.
    else if (thereThen && (!there || there.status === 'cancelled' || (status === 'failed' && thereThen.status === 'failed' && isActive(there)))) standAside(entry);
    else if (status === then) continue;
    else if (status === 'done' && entry.made) ready(entry);
    // Another window may carry on with it.
    else if (status === 'failed' && entry.jobId) letGo(entry.jobId);
    else if (status === 'cancelled') queueMicrotask(() => void (aside.delete(entry.id) ? forget(entry) : callOff(entry)));
  }
  look();
});

// ---------------------------------------------------------------------------------------------------------------------
// Carrying on with what another page has left

/** Exports that this window asks for, with the way to stop asking. */
const wanted = new Map<string, AbortController>();

/** Nobody draws it, and it has not failed. */
const waits = (job: Job | undefined): job is Job => job?.status === 'running' && !!job.idle;

/** Looks for exports of the open project that no window draws, and takes them into the line of this one. */
function look(): void {
  const { project } = useProjectStore.getState();
  const free = project ? othersOf(useApp.getState().jobs, useQueue.getState().entries, project.id).filter(waits) : [];
  for (const [id, stop] of wanted) {
    if (free.some((job) => job.id === id)) continue;
    stop.abort();
    wanted.delete(id);
  }
  for (const { id } of free) {
    if (wanted.has(id)) continue;
    const stop = new AbortController();
    wanted.set(id, stop);
    void takeOver(id, stop.signal).catch(showError);
  }
}

useProjectStore.subscribe(({ project }, { project: before }) => {
  if (project?.id !== before?.id) look();
});

/** The news of what the last window did with an export may still be on its way when that lets go of it. */
const NEWS_MS = 500;

async function takeOver(jobId: string, signal: AbortSignal): Promise<void> {
  // The window that has just asked for it takes it first.
  await oneByOne(async () => {});
  if (signal.aborted || !(await claim(jobId, signal))) return;
  await new Promise((resolve) => setTimeout(resolve, NEWS_MS));
  if (signal.aborted || !waits(useApp.getState().jobs[jobId])) return letGo(jobId);
  try {
    const fileName = await takeUp(jobId, true);
    if (fileName) tell(fileName);
  } catch (error) {
    if ((error as ApiFailure).code !== 'offline') throw error;
    // It is asked for again with the next news from the server.
    wanted.delete(jobId);
  }
}

/** Goes on with an export that this window does not have in its line yet. */
export async function carryOn(jobId: string): Promise<void> {
  if (!(await claim(jobId))) throw new ApiFailure('conflict', 'Another window is making this file already.', undefined, 0);
  await takeUp(jobId, false);
}

/** Resolves with the name of the file, or null when its project was closed in the meantime. */
async function takeUp(jobId: string, byItself: boolean): Promise<string | null> {
  try {
    const { job, order } = await api.carryOnExport(jobId, HAND);
    if (useProjectStore.getState().project?.id !== job.projectId) {
      letGo(jobId);
      return null;
    }
    const { sequenceId, name, settings } = readOrder(order);
    const wish = { sequenceId, name, settings };
    const fileName = job.fileName!;
    let first = byItself;
    const id = begin(wish, fileName, (id, work) => {
      const alone = first;
      first = false;
      return seeThrough(id, work, alone);
    }, { jobId, startedAt: job.createdAt });
    numbers.set(id, Promise.resolve(jobId));
    remember(jobId, wish);
    return fileName;
  } catch (error) {
    letGo(jobId);
    throw error;
  }
}

/** How many files of the open project are being made or wait for it, also in other windows. */
export function useUnderWay(): number {
  const projectId = useProject((p) => p.id);
  const entries = useQueue((s) => s.entries);
  return useApp(({ jobs }) => [...entries.filter((e) => e.projectId === projectId).map((e) => jobs[e.id]), ...othersOf(jobs, entries, projectId)].filter(isActive).length);
}

/** An export that is not a finished file yet, and what can be done about it. */
export interface Unfinished {
  id: string;
  fileName: string;
  job: Job;
  /** It is in the line of this window. */
  here: boolean;
  /** Only when it has stopped. */
  carryOn?: () => Promise<unknown>;
  /** Takes it off the list as well when it was not running any more. */
  end: () => Promise<unknown>;
}

/** Those of the open project, also in other windows. */
export function unfinished(): Unfinished[] {
  const { jobs } = useApp.getState();
  const { entries } = useQueue.getState();
  const projectId = getProject().id;
  const mine = entries.flatMap((entry): Unfinished[] => {
    const job = jobs[entry.id];
    if (!job || entry.made || entry.projectId !== projectId) return [];
    return [{ id: entry.jobId || entry.id, fileName: entry.fileName, job, here: true, ...(job.status === 'failed' ? { carryOn: () => retryJob(entry.id) } : {}), end: () => (isActive(job) ? cancelJob(entry.id) : forget(entry)) }];
  });
  const others = othersOf(jobs, entries, projectId).map((job): Unfinished => ({
    id: job.id, fileName: job.fileName ?? job.title, job, here: false, ...(job.status === 'failed' && job.idle ? { carryOn: () => carryOn(job.id) } : {}), end: () => drop(job.id),
  }));
  return [...mine, ...others];
}

const taken: string[] = [];
let telling: ReturnType<typeof setTimeout> | undefined;
/** One message for all that were taken over together. */
function tell(fileName: string): void {
  taken.push(fileName);
  clearTimeout(telling);
  telling = setTimeout(() => {
    const names = taken.splice(0);
    toast(`Carrying on with ${names.length > 1 ? `${names.length} exports` : names[0]!}.`, { detail: `The page that was making ${names.length > 1 ? 'them' : 'it'} is gone. What it had drawn is kept.`, action: { label: 'Show', run: showFiles } });
  }, 300);
}
