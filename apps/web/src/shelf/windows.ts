/** Which window of the shelf is open. They are drawn once for the whole app, so that every page can open them. */
import type { ProjectBackup, ProjectKind, ShelfItem } from '@cutroom/core';
import { create } from 'zustand';
import { showError, toast } from '../state/app';
import { draftOf, templateDraft, type Draft } from './actions';
import type { Takeable } from './take';

export interface OfProject {
  id: string;
  name: string;
  kind: ProjectKind;
}
export type Window =
  | { type: 'save'; draft: Draft }
  | { type: 'edit'; item: ShelfItem }
  | { type: 'delete'; item: ShelfItem }
  | { type: 'version'; project: OfProject }
  /** `chosen` is the version that is looked at first. */
  | { type: 'versions'; project: OfProject; chosen?: string }
  | { type: 'pack'; project: OfProject }
  | { type: 'name version' | 'delete version'; projectId: string; version: ProjectBackup; done: () => void };

export const useWindow = create<{ open: Window | null }>(() => ({ open: null }));
export const openWindow = (open: Window): void => useWindow.setState({ open });
export const closeWindow = (): void => useWindow.setState({ open: null });

/** Asks for a name for what is selected, or says what has to be selected first. */
export function saveThis(kind: Takeable): void {
  try {
    openWindow({ type: 'save', draft: draftOf(kind) });
  } catch (error) {
    toast((error as Error).message);
  }
}

export const saveAsTemplate = (projectId: string): void => void templateDraft(projectId).then((draft) => openWindow({ type: 'save', draft }), showError);
