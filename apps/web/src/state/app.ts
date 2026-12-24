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
  /** What the button does is as good later as it is now, so the earlier messages have it too. Never for an undo. */
  lasting?: boolean;
  /** Milliseconds, or null to stay until closed. */
  life: number | null;
}

/** A message as it can be read again later. */
export type Said = Pick<Toast, 'id' | 'tone' | 'title' | 'detail' | 'action'> & { at: number };

export type SettingsPage = 'keys' | 'models' | 'spend' | 'shortcuts' | 'assistants' | 'general';

interface AppState {
  connected: boolean;
  settings: Settings | null;
  models: ModelInfo[] | null;
  spend: SpendSummary | null;
  jobs: Record<string, Job>;
  toasts: Toast[];
  /** The last messages of this project, the newest first, for whoever looked elsewhere. */
  said: Said[];
  settingsOpen: false | SettingsPage;
}

export const useApp = create<AppState>(() => ({
  connected: false, settings: null, models: null, spend: null, jobs: {}, toasts: [], said: [], settingsOpen: false,
}));

const set = useApp.setState;

const REMEMBERED = 30;
/** Anything shorter is only a nod, such as "Clip copied." */
const SHORTEST = 4500;

/** Long enough to be read at leisure, and longer where there is something to decide. */
export const timeToRead = (text: string, decides: boolean): number => Math.min(20_000, 2500 + text.length * 55 + (decides ? 2500 : 0));

let nextToast = 1;
export function toast(title: string, options: Partial<Omit<Toast, 'id' | 'title'>> = {}): number {
  const id = nextToast++;
  const tone = options.tone ?? 'info';
  const given = options.life === undefined ? (tone === 'error' ? 9000 : SHORTEST) : options.life;
  const life = given === null || given < SHORTEST ? given : Math.max(given, timeToRead(`${title} ${options.detail ?? ''}`, Boolean(options.action)));
  const entry: Toast = { tone, ...options, id, title, life };
  // The same message twice in a row is noise.
  const same = (t: Said | Toast) => t.title === title && t.detail === options.detail;
  set((s) => ({
    toasts: [...s.toasts.filter((t) => !same(t)).slice(-3), entry],
    said: [{ id, tone, title, at: Date.now(), ...(options.detail && { detail: options.detail }), ...(options.lasting && options.action && { action: options.action }) }, ...s.said.filter((t) => !same(t))].slice(0, REMEMBERED),
  }));
  if (life !== null) {
    clocks.set(id, { left: life, since: Date.now() });
    if (!held) start(id);
  }
  return id;
}

// Messages wait while somebody points at them, and while the window is out of sight.
const clocks = new Map<number, { left: number; since: number; timer?: ReturnType<typeof setTimeout> }>();
let held = false;

function start(id: number): void {
  const clock = clocks.get(id)!;
  clock.since = Date.now();
  clock.timer = setTimeout(() => closeToast(id), clock.left);
}

export function holdToasts(hold: boolean): void {
  if (hold === held) return;
  held = hold;
  for (const [id, clock] of clocks) {
    if (!hold) start(id);
    else {
      clearTimeout(clock.timer);
      clock.left -= Date.now() - clock.since;
    }
  }
}

/** A failed job is reported by whoever waited for it or by the task list, whichever is first. Not by both. */
export const alreadyTold = (message: string | undefined): boolean =>
  Boolean(message) && useApp.getState().toasts.some((t) => t.tone === 'error' && `${t.title} ${t.detail ?? ''}`.includes(message!));

export function closeToast(id: number): void {
  clearTimeout(clocks.get(id)?.timer);
  clocks.delete(id);
  set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

/** Shows any thrown thing in a form a person can act on. Cancelled work is not an error. */
export function showError(error: unknown, title?: string, action?: Toast['action']): void {
  if ((error as Error)?.name === 'AbortError') return;
  const { message, hint, code } = error as Partial<ApiFailure>;
  if (alreadyTold(message)) return;
  toast(title ?? message ?? 'Something went wrong.', {
    tone: 'error',
    detail: [title ? message : undefined, hint].filter(Boolean).join(' '),
    ...(code === 'no_key' ? { action: { label: 'Open API keys', run: () => openSettings('keys') } } : {}),
    ...(code === 'budget' ? { action: { label: 'Change limit', run: () => openSettings('spend') } } : {}),
    ...(action ? { action } : {}),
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
