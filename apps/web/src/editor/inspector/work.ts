/** Work that takes a while and is started by a button in the editor. It outlives the panel, so its button stays busy when somebody comes back to it. */
import { create } from 'zustand';
import { showError } from '../../state/app';
import { getProject, useProjectStore } from '../../state/project';

export interface Going {
  signal: AbortSignal;
  stop: () => void;
}
/** What is going on, by its name. */
const useGoing = create<Record<string, Going | undefined>>(() => ({}));
export const useWorkNow = (id: string): Going | undefined => useGoing((s) => s[id]);

/** One of a kind at a time. It ends when somebody stops it or closes the project. */
export function startWork(id: string, work: (signal: AbortSignal) => Promise<unknown>): void {
  if (useGoing.getState()[id]) return;
  const control = new AbortController();
  const { signal } = control;
  const stop = () => control.abort();
  const { id: projectId } = getProject();
  const unwatch = useProjectStore.subscribe(({ project }) => project?.id !== projectId && stop());
  useGoing.setState({ [id]: { signal, stop } });
  work(signal).catch((error) => signal.aborted || showError(error)).finally(() => {
    unwatch();
    useGoing.setState({ [id]: undefined });
  });
}

export const useWork = (id: string): [busy: boolean, start: (work: (signal: AbortSignal) => Promise<unknown>) => void] => [!!useWorkNow(id), (work) => startWork(id, work)];
