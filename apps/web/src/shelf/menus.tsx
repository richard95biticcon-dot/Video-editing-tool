/** What the menus of a clip and of a project offer for the shelf. */
import type { Clip, ShelfItem } from '@cutroom/core';
import { History, LayoutTemplate, Package } from 'lucide-react';
import { getProject, getSequence } from '../state/project';
import type { MenuEntry } from '../ui';
import { lacks, type Takeable } from './take';
import { openWindow, saveAsTemplate, saveThis, type OfProject } from './windows';

const AS: [Takeable, string][] = [['piece', 'As a piece…'], ['title', 'Its title style…'], ['look', 'Its look…'], ['effects', 'Its effects…']];

/** For the selected clips. */
export function saveEntry(clips: Clip[]): MenuEntry {
  const seq = getSequence();
  return { label: 'Save for every project', items: AS.filter(([kind]) => !lacks(kind, getProject(), seq, clips)).map(([kind, label]) => ({ label: kind === 'piece' && clips.length > 1 ? 'Together, as a piece…' : label, run: () => saveThis(kind) })) };
}

/** For one thing on the shelf. */
export const itemEntries = (item: ShelfItem): MenuEntry[] => [
  { label: 'Rename or add a note…', run: () => openWindow({ type: 'edit', item }) },
  'line',
  { label: 'Delete…', tone: 'danger', run: () => openWindow({ type: 'delete', item }) },
];

export const versionEntries = (project: OfProject): MenuEntry[] => [
  { label: 'Versions…', icon: <History size={14} />, run: () => openWindow({ type: 'versions', project }) },
  { label: 'Save as a template…', icon: <LayoutTemplate size={14} />, run: () => saveAsTemplate(project.id) },
  { label: 'Save as one file…', icon: <Package size={14} />, run: () => openWindow({ type: 'pack', project }) },
];
