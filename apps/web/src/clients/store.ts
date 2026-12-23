/** The clients that projects are made for. They are read when a screen first needs them, and again whenever one changed, also in another window. */
import type { Client } from '@cutroom/core';
import { useEffect } from 'react';
import { create } from 'zustand';
import { api } from '../lib/api';
import { onServerEvent } from '../lib/events';

/** By name, also those that are put away. Null until they have been read. */
export const useClientList = create<{ list: Client[] | null }>(() => ({ list: null }));

let asked = 0;
export async function readClients(): Promise<Client[]> {
  const turn = ++asked;
  const list = await api.clients();
  // An answer that was overtaken by a later question may be out of date.
  if (turn === asked) useClientList.setState({ list });
  return list;
}
export const loadClients = (): void => void readClients().catch(() => {});

onServerEvent((event) => {
  if (asked && (event.type === 'clients' || event.type === 'hello')) loadClients();
});

const none: Client[] = [];
export function useClients(): Client[] {
  useEffect(() => {
    if (!asked) loadClients();
  }, []);
  return useClientList((s) => s.list ?? none);
}

export const clientsNow = (): Client[] => useClientList.getState().list ?? none;
export const clientOf = (id: string | undefined): Client | null => clientsNow().find((c) => c.id === id) ?? null;
