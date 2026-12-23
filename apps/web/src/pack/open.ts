/** Opens a project that was saved as one file. */
import { PACK_MARK } from '@cutroom/core';
import { create } from 'zustand';
import { api } from '../lib/api';
import { FIRST_MODE, go, projectPath } from '../lib/router';
import { showError, toast } from '../state/app';

/** What is being opened. Null as progress means that all of it has arrived and is being looked at. */
export const useOpening = create<{ now: { name: string; progress: number | null; cancel: () => void } | null }>(() => ({ now: null }));

/** Told from its first bytes: a name can be anything, and a wrong file may be many gigabytes long. */
export async function isPack(file: Blob): Promise<boolean> {
  return (await file.slice(0, PACK_MARK.length + 1).text()) === `${PACK_MARK}\0`;
}

/** With a client it is for them. The file does not say for whom it was made. */
export async function openPack(file: File, clientId?: string): Promise<void> {
  if (useOpening.getState().now) return;
  if (!(await isPack(file))) {
    toast(`"${file.name}" is not a project that was saved by Cutroom.`, { tone: 'error', detail: 'To use a picture, video or sound, start a project and drop it there.' });
    return;
  }
  const abort = new AbortController();
  const show = (progress: number | null) => useOpening.setState({ now: { name: file.name, progress, cancel: () => abort.abort() } });
  show(0);
  try {
    const { project } = await api.openPack(file, { signal: abort.signal, onProgress: (done) => show(done < 1 ? done : null) });
    if (clientId) await api.placeProject(project.id, { clientId });
    go(projectPath(project.id, FIRST_MODE[project.kind]));
  } catch (error) {
    if ((error as Error).name !== 'AbortError') showError(error);
  } finally {
    useOpening.setState({ now: null });
  }
}
