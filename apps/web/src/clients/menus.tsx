/** What the menus of a project and of a client offer about clients. */
import type { Client } from '@cutroom/core';
import { Plus, Users } from 'lucide-react';
import type { MenuEntry } from '../ui';
import { ClientDot } from './ClientDot';
import { clientsNow } from './store';
import { moveTo, openClientWindow, putClientAway, type Placed } from './windows';

/** For whom a project is. `name` is what a new client may be called. */
export function whoseEntries(project: Placed, name = ''): MenuEntry[] {
  const clients = clientsNow().filter((c) => !c.away || c.id === project.clientId);
  return [
    ...clients.map((client): MenuEntry => ({ label: client.name, icon: <ClientDot client={client} />, ...(client.id === project.clientId ? { checked: true } : {}), run: () => moveTo(project, client) })),
    ...(clients.length ? [{ label: 'No client', checked: !project.clientId, run: () => moveTo(project, null) }, 'line' as const] : []),
    { label: 'New client…', icon: <Plus size={14} />, run: () => openClientWindow({ type: 'client', project, name }) },
  ];
}
export const belongsEntry = (project: Placed, name?: string): MenuEntry => ({ label: 'Belongs to', icon: <Users size={14} />, items: whoseEntries(project, name) });

/** `holds` is what still belongs to the client, in words, or null when nothing does. */
export const clientEntries = (client: Client, holds: string | null): MenuEntry[] => [
  { label: 'Name, colour and note…', run: () => openClientWindow({ type: 'client', client }) },
  { label: client.away ? 'Take back' : 'Put away', run: () => putClientAway(client, !client.away) },
  'line',
  { label: 'Delete…', tone: 'danger', disabled: holds !== null, ...(holds ? { why: `${client.name} still has ${holds}. Move or delete them first, or put ${client.name} away` } : {}), run: () => openClientWindow({ type: 'delete', client }) },
];
