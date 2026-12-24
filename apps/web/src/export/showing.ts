/** Making a page to show to someone. The draft lives outside of the window, so it is still there after a look at something else. */
import type { Job, PageMade, PageOrder, ProjectPages, SharedPage } from '@cutroom/core';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { api } from '../lib/api';
import { bytes } from '../lib/format';
import { showError, toast, useApp } from '../state/app';
import { getProject, run, useProject, useProjectStore } from '../state/project';
import { openExport, useExport } from '../state/view';
import { useDeleting } from './deleting';
import { inTurn, orderOf, pick, stopOf, weigh, type Picked, type Weight } from './page';
import { showFiles, useExportPage } from './queue';

interface Draft {
  projectId: string;
  title: string;
  words: string;
  picks: Picked[];
  /** Exports to tick as soon as it is known what they are. */
  wanted: string[];
}

const empty = (projectId: string): Draft => ({ projectId, title: '', words: '', picks: [], wanted: [] });
const useDraft = create<Draft>(() => empty(''));
const draftOf = (projectId: string): Draft => {
  const draft = useDraft.getState();
  return draft.projectId === projectId ? draft : empty(projectId);
};

/** Opens the page of the export window for it, with these exports ticked. */
export function openPage(jobIds: string[] = []): void {
  useDraft.setState({ ...draftOf(getProject().id), wanted: jobIds });
  useExportPage.setState({ page: 'show' });
  openExport();
}

/** What comes back from a page finds its place by what the project remembers of it. */
export function remember(projectId: string, pages: SharedPage[]): void {
  const project = useProjectStore.getState().project;
  if (project?.id !== projectId) return;
  const knows = (page: SharedPage) => page.videos.every((v) => project.pages?.[page.id]?.videos.some((known) => known.id === v.id && (known.footprint || !v.footprint)));
  for (const page of pages) if (!knows(page)) run('keep_page', { page });
}

export async function makePage(order: PageOrder): Promise<PageMade> {
  const { id } = getProject();
  const made = await api.makePage(id, order);
  remember(id, [made.page]);
  return made;
}

/** What can go in and what was made, asked for again whenever another file is finished or some are deleted. */
export function useProjectPages(): { found: ProjectPages | null; error: Error | null; reload: () => void } {
  const projectId = useProject((p) => p.id);
  const finished = useApp((s) => Object.values(s.jobs).filter((j) => j.projectId === projectId && (j.kind === 'export' || j.kind === 'page') && j.status === 'done').length);
  const deleted = useDeleting((s) => s.times);
  const [state, setState] = useState<{ found: ProjectPages | null; error: Error | null }>({ found: null, error: null });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let current = true;
    const show = (found: ProjectPages) => setState({ found: { ...found, videos: inTurn(found.videos, Object.keys(getProject().sequences)) }, error: null });
    api.pages(projectId).then((found) => current && show(found), (error: Error) => current && setState((s) => ({ ...s, error })));
    return () => void (current = false);
  }, [projectId, finished, deleted, again]);
  return { ...state, reload: () => setAgain((n) => n + 1) };
}

export interface PageForm {
  found: ProjectPages | null;
  error: Error | null;
  reload: () => void;
  draft: Draft;
  change: (fields: Partial<Draft>) => void;
  weight: Weight;
  /** Why it cannot be made yet. */
  stop: string | null;
  busy: boolean;
  /** Resolves with whether it is being made now. */
  start: () => Promise<boolean>;
}

export function usePageForm(): PageForm {
  const projectId = useProject((p) => p.id);
  const pages = useProjectPages();
  useDraft();
  const draft = draftOf(projectId);
  const change = (fields: Partial<Draft>) => useDraft.setState({ ...draftOf(projectId), ...fields });
  const videos = pages.found?.videos;
  useEffect(() => {
    if (!videos) return;
    const { picks, wanted } = draftOf(projectId);
    // With a single video there is nothing to choose.
    const asked = picks.length || wanted.length ? wanted : videos.length === 1 ? [videos[0]!.jobId] : [];
    const more = videos.filter((v) => asked.includes(v.jobId) && !picks.some((p) => p.jobId === v.jobId));
    if (asked.length) change({ picks: [...picks, ...more.map(pick)], wanted: [] });
  }, [videos, draft.wanted]);
  const weight = weigh(videos ?? [], draft.picks);
  const order = orderOf(videos ?? [], draft.picks, draft.title, draft.words);
  const stop = stopOf(order, weight);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (stop || busy) return false;
    setBusy(true);
    try {
      await makePage(order);
      useDraft.setState(empty(projectId));
      return true;
    } catch (error) {
      showError(error);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { ...pages, draft, change, weight, stop, busy, start };
}

/** For whoever does something else meanwhile. In the window it can be seen. */
useApp.subscribe(({ jobs }, { jobs: before }) => {
  if (jobs === before || useExport.getState().open) return;
  for (const job of Object.values(jobs) as Job[]) {
    if (job.kind !== 'page' || job.status !== 'done' || !before[job.id] || before[job.id]!.status === 'done') continue;
    toast(`${job.fileName} is ready.`, { tone: 'ok', detail: `${bytes(job.sizeBytes ?? 0)}. Send it the way you talk to each other: by mail, in a chat, through a shared folder.`, action: { label: 'Show', run: showFiles } });
  }
});
