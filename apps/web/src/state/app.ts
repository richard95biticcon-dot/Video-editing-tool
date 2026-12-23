import type { Job, ModelInfo, ProviderId, Settings, SpendSummary } from '@cutroom/core';
import { create } from 'zustand';
import { api, ApiFailure } from '../lib/api';
import { onServerEvent } from '../lib/events';

export interface Toast {
  id: number;
  tone: 'info' | 'ok' | 'error' | 'ai';
  title: string;
  detail?: string;
  action?: { label: string; run: () => void };
  /** Milliseconds, or null to stay until closed. */
  life: number | null;
}

export type SettingsPage = 'keys' | 'models' | 'spend' | 'shortcuts' | 'assistants' | 'general';

interface AppState {
  connected: boolean;
  settings: Settings | null;
  models: ModelInfo[] | null;
  spend: SpendSummary | null;
  jobs: Record<string, Job>;
  toasts: Toast[];
  settingsOpen: false | SettingsPage;
  shortcutsOpen: boolean;
}

export const useApp = create<AppState>(() => ({
  connected: false, settings: null, models: null, spend: null, jobs: {}, toasts: [], settingsOpen: false, shortcutsOpen: false,
}));

const set = useApp.setState;

let nextToast = 1;
export function toast(title: string, options: Partial<Omit<Toast, 'id' | 'title'>> = {}): number {
  const id = nextToast++;
  const tone = options.tone ?? 'info';
  const entry: Toast = { tone, life: tone === 'error' ? 9000 : 4500, ...options, id, title };
  // The same message twice in a row is noise.
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.title !== title || t.detail !== options.detail).slice(-3), entry] }));
  if (entry.life !== null) setTimeout(() => closeToast(id), entry.life);
  return id;
}

/** A failed job is reported by whoever waited for it or by the task list, whichever is first. Not by both. */
export const alreadyTold = (message: string | undefined): boolean =>
  Boolean(message) && useApp.getState().toasts.some((t) => t.tone === 'error' && `${t.title} ${t.detail ?? ''}`.includes(message!));

export const closeToast = (id: number): void => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

/** Shows any thrown thing in a form a person can act on. Cancelled work is not an error. */
export function showError(error: unknown, title?: string): void {
  if ((error as Error)?.name === 'AbortError') return;
  const { message, hint, code } = error as Partial<ApiFailure>;
  if (alreadyTold(message)) return;
  toast(title ?? message ?? 'Something went wrong.', {
    tone: 'error',
    detail: [title ? message : undefined, hint].filter(Boolean).join(' '),
    ...(code === 'no_key' ? { action: { label: 'Add key', run: () => openSettings('keys') } } : {}),
    ...(code === 'budget' ? { action: { label: 'Change limit', run: () => openSettings('spend') } } : {}),
  });
}

export const openSettings = (page: SettingsPage = 'keys'): void => set({ settingsOpen: page });

export async function loadSettings(): Promise<void> {
  try {
    const [settings, models, spend] = await Promise.all([api.settings(), api.models(), api.spend()]);
    set({ settings, models, spend });
  } catch (error) {
    if ((error as ApiFailure).code !== 'offline') showError(error, 'Settings could not be loaded.');
  }
}

export function hasKey(provider: ProviderId): boolean {
  return provider === 'local' || (useApp.getState().settings?.providers.find((p) => p.id === provider)?.hasKey ?? false);
}

/** The answer to an order can be slower than the news of what has happened since, so whatever was said last counts. */
export const setJobs = (jobs: Job[]): void => set((s) => ({ jobs: { ...s.jobs, ...Object.fromEntries(jobs.filter((j) => (s.jobs[j.id]?.updatedAt ?? 0) <= j.updatedAt).map((j) => [j.id, j])) } }));

onServerEvent((event) => {
  if (event.type === 'job') set((s) => ({ jobs: { ...s.jobs, [event.job.id]: event.job } }));
  else if (event.type === 'job-removed') {
    set((s) => {
      const { [event.jobId]: _gone, ...jobs } = s.jobs;
      return { jobs };
    });
  } else if (event.type === 'spend') set({ spend: event.spend });
  else if (event.type === 'settings') void loadSettings();
});

/** Resolves when a job has finished one way or another. Rejects with its error unless it is done. */
export function jobDone(id: string, signal?: AbortSignal): Promise<Job> {
  return new Promise((resolve, reject) => {
    const check = (job: Job | undefined): boolean => {
      if (!job || job.status === 'queued' || job.status === 'running') return false;
      stop();
      if (job.status === 'done') resolve(job);
      else reject(new ApiFailure(job.error?.code ?? job.status, job.error?.message ?? `${job.title} was cancelled.`, job.error?.hint, 0));
      return true;
    };
    const unsubscribe = useApp.subscribe((s) => check(s.jobs[id]));
    const aborted = () => {
      stop();
      reject(new DOMException('Stopped waiting', 'AbortError'));
    };
    const stop = () => {
      unsubscribe();
      signal?.removeEventListener('abort', aborted);
    };
    signal?.addEventListener('abort', aborted, { once: true });
    check(useApp.getState().jobs[id]);
  });
}
