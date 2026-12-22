/** Exports that wait, run and are done. Lives outside of the window, so they go on while the person edits. */
import type { Job, Project } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ApiFailure } from '../lib/api';
import { bytes } from '../lib/format';
import { toast, useApp } from '../state/app';
import { getProject } from '../state/project';
import { cancelJob, dismissJob, runTask } from '../state/tasks';
import { openExport, useExport } from '../state/view';
import { estimate, formatOf, kindOf, planOf, type Experience, type ExportSettings } from './settings';
import { makeFile, type Made } from './run';

/** One file, as this window knows it. Its progress is in the task list under the same id. */
export interface Entry {
  id: string;
  projectId: string;
  sequenceId: string;
  fileName: string;
  settings: ExportSettings;
  startedAt: number;
  made?: Made;
}

/** What the server does not know about a finished export. Kept by the id of its job. */
export interface Facts extends Omit<Made, 'url' | 'jobId'> {
  sequenceId: string;
  settings: ExportSettings;
}

interface Kept {
  facts: Record<string, Facts>;
  experience: Record<string, Experience>;
}

export const useQueue = create<{ entries: Entry[] }>(() => ({ entries: [] }));
export const useKept = create<Kept>()(persist((): Kept => ({ facts: {}, experience: {} }), { name: 'cutroom.exports', version: 1 }));
const REMEMBERED = 300;

const change = (id: string, fields: Partial<Entry>): void => useQueue.setState((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...fields } : e)) }));

/** Shorter exports say little: starting up and finishing take most of their time. */
const TELLING_SECONDS = 3;

function learn(project: Project, sequenceId: string, settings: ExportSettings, { sizeBytes, took = 0 }: Made): void {
  const plan = planOf(project, sequenceId, '', settings);
  const expected = estimate(plan, settings);
  if (!expected?.bytes || took < TELLING_SECONDS) return;
  const kind = kindOf(settings);
  const now = { size: sizeBytes / expected.bytes, pace: (plan.request.width * plan.request.height * plan.request.frames * plan.every) / 1e6 / took };
  useKept.setState(({ experience }) => {
    const before = experience[kind] ?? now;
    return { experience: { ...experience, [kind]: { size: (before.size + now.size) / 2, pace: (before.pace + now.pace) / 2 } } };
  });
}

/** Puts files in the queue. One is made after the other. */
export function startExports(orders: { sequenceId: string; name: string; settings: ExportSettings }[]): void {
  for (const { sequenceId, name, settings } of orders) {
    const { ext } = formatOf(settings.format);
    const { id: projectId } = getProject();
    // Trying again after a mistake was put right has to use the project as it is then.
    let project: Project | null = getProject();
    const { jobId, done } = runTask({ title: `${name}.${ext}`, kind: 'export' }, async (work) => {
      const now = project ?? getProject();
      project = null;
      if (now.id !== projectId) throw new ApiFailure('invalid', 'The project of this export is not open any more.', 'Open it and export from there.', 0);
      const { dataDir = '', ffmpeg = null } = useApp.getState().settings ?? {};
      const made = await makeFile({ project: now, sequenceId, name, settings, dataDir, ffmpeg }, work).catch((error: Error) => {
        // Stopped from the task list, where the server's side of it can be cancelled too.
        if (error instanceof ApiFailure && error.code === 'cancelled') void cancelJob(jobId);
        throw error;
      });
      change(jobId, { made });
      learn(now, sequenceId, settings, made);
      if (made.jobId) {
        const { url: _url, jobId: serverId, ...facts } = made;
        useKept.setState((s) => ({ facts: Object.fromEntries([...Object.entries(s.facts), [serverId!, { ...facts, sequenceId, settings }]].slice(-REMEMBERED)) as Kept['facts'] }));
      }
    });
    // The reason is shown in the list.
    done.catch(() => {});
    useQueue.setState((s) => ({ entries: [...s.entries, { id: jobId, projectId, sequenceId, fileName: `${name}.${ext}`, settings, startedAt: Date.now() }] }));
  }
}

export function forget(entry: Entry): void {
  if (entry.made && !entry.made.jobId) URL.revokeObjectURL(entry.made.url);
  useQueue.setState((s) => ({ entries: s.entries.filter((e) => e.id !== entry.id) }));
  void dismissJob(entry.id);
}

/** Which page of the window to show when it opens. "show" is the one for making something to show to others. */
export const useExportPage = create<{ page: 'new' | 'files' | 'show' }>(() => ({ page: 'new' }));

export function showFiles(): void {
  useExportPage.setState({ page: 'files' });
  openExport();
}

/** Once a file is there, the server lists it with everything one can do with it, and the task that made it has served its purpose. */
useApp.subscribe(({ jobs }, { jobs: before }) => {
  if (jobs === before) return;
  for (const entry of useQueue.getState().entries) {
    const job: Job | undefined = jobs[entry.id];
    if (job?.status !== 'done' || before[entry.id]?.status === 'done' || !entry.made) continue;
    const { made } = entry;
    if (!useExport.getState().open) toast(`${made.fileName} is ready.`, { tone: 'ok', detail: made.jobId ? bytes(made.sizeBytes) : 'It is in your downloads.', action: { label: 'Show', run: showFiles } });
    // Not while the news of it is still being passed on.
    if (made.jobId) queueMicrotask(() => forget(entry));
  }
});
