/** What the menus of a clip and of a project offer for the shelf. */
import { saysWho, type Clip, type ShelfItem } from '@cutroom/core';
import { History, LayoutTemplate, Package } from 'lucide-react';
import { ClientDot } from '../clients/ClientDot';
import { clientsNow } from '../clients/store';
import { api } from '../lib/api';
import { showError } from '../state/app';
import { getProject, getSequence, useProjectStore } from '../state/project';
import type { MenuEntry } from '../ui';
import { lacks, type Takeable } from './take';
import { openWindow, saveAsTemplate, saveThis, type OfProject } from './windows';

const AS: [Takeable, string][] = [['piece', 'As a piece…'], ['title', 'Its title style…'], ['look', 'Its look…'], ['effects', 'Its effects…']];

/** For the selected clips. */
export function saveEntry(clips: Clip[]): MenuEntry {
  const seq = getSequence();
  const { client } = useProjectStore.getState();
  return { label: `Save for ${client?.name ?? 'every project'}`, items: AS.filter(([kind]) => !lacks(kind, getProject(), seq, clips)).map(([kind, label]) => ({ label: kind === 'piece' && clips.length > 1 ? 'Together, as a piece…' : label, run: () => saveThis(kind) })) };
}

const giveTo = (item: ShelfItem, clientId: string | null): void => void api.changeOnShelf(item.id, { clientId }).catch(showError);
/** Whose it is, once there are clients. */
const belongs = (item: ShelfItem): MenuEntry => {
  const clients = clientsNow().filter((c) => !c.away || c.id === item.clientId);
  return !!clients.length && {
    label: 'Belongs to',
    items: [
      ...clients.map((client): MenuEntry => ({ label: client.name, icon: <ClientDot client={client} />, ...(client.id === item.clientId ? { checked: true } : {}), run: () => giveTo(item, client.id) })),
      'line',
      { label: saysWho(item.kind) ? 'No client' : 'Every project', checked: !item.clientId, run: () => giveTo(item, null) },
    ],
  };
};

/** For one thing on the shelf. */
export const itemEntries = (item: ShelfItem): MenuEntry[] => [
  { label: 'Rename or add a note…', run: () => openWindow({ type: 'edit', item }) },
  belongs(item),
  'line',
  { label: 'Delete…', tone: 'danger', run: () => openWindow({ type: 'delete', item }) },
];

export const versionEntries = (project: OfProject): MenuEntry[] => [
  { label: 'Versions…', icon: <History size={14} />, run: () => openWindow({ type: 'versions', project }) },
  { label: 'Save as a template…', icon: <LayoutTemplate size={14} />, run: () => saveAsTemplate(project.id) },
  { label: 'Save as one file…', icon: <Package size={14} />, run: () => openWindow({ type: 'pack', project }) },
];
