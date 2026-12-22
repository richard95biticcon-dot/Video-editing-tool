/** What is on the shelf. It is read when a screen first needs it, and again whenever it changed, also in another window. */
import { sameName, type ShelfItem, type ShelfItemOf, type ShelfKind } from '@cutroom/core';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { api } from '../lib/api';
import { onServerEvent } from '../lib/events';

interface ShelfState {
  /** Newest first. Null until it has been read. */
  items: ShelfItem[] | null;
  error: string | null;
}

export const useShelfStore = create<ShelfState>(() => ({ items: null, error: null }));
const { getState: get, setState: set } = useShelfStore;

let asked = 0;
/** Throws when it cannot be read. */
export async function readShelf(): Promise<ShelfItem[]> {
  const turn = ++asked;
  try {
    const items = await api.shelf();
    // An answer that was overtaken by a later question may be out of date.
    if (turn === asked) set({ items, error: null });
    return items;
  } catch (error) {
    if (turn === asked) set({ error: (error as Error).message });
    throw error;
  }
}
export const loadShelf = (): void => void readShelf().catch(() => {});

onServerEvent((event) => {
  if (asked && (event.type === 'shelf' || event.type === 'hello')) loadShelf();
});

const none: ShelfItem[] = [];
/** Everything of one kind, newest first. Null until it has been read. */
export function useShelf<K extends ShelfKind>(kind: K): ShelfItemOf<K>[] | null {
  const items = useShelfStore((s) => s.items ?? (s.error ? none : null));
  useEffect(() => {
    if (!asked) loadShelf();
  }, []);
  return useMemo(() => items && items.filter((item): item is Extract<ShelfItem, { kind: K }> => item.kind === kind) as unknown as ShelfItemOf<K>[], [items, kind]);
}

export const savedAs = (kind: ShelfKind, name: string): ShelfItem | undefined => get().items?.find((item) => item.kind === kind && sameName(item.name, name));
