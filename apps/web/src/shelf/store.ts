/**
 * What is on the shelf. It is read when a screen first needs it, and again whenever it changed, also in another window. While a project is
 * open it holds only what may be used there: what is kept for another client is not in the browser then, for no list and no tool to show.
 */
import { sameName, type ShelfItem, type ShelfItemOf, type ShelfKind } from '@cutroom/core';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { api } from '../lib/api';
import { onServerEvent } from '../lib/events';
import { onOtherPlace, placeNow } from '../state/perProject';
import { useProjectStore } from '../state/project';

interface ShelfState {
  /** Newest first. Null until it has been read. */
  items: ShelfItem[] | null;
  error: string | null;
}

export const useShelfStore = create<ShelfState>(() => ({ items: null, error: null }));
const { getState: get, setState: set } = useShelfStore;

let asked = 0;
/** For which place it was asked last. Null: not yet, or not since another project was opened. */
let askedFor: string | null = null;
/** Throws when it cannot be read. */
export async function readShelf(): Promise<ShelfItem[]> {
  const turn = ++asked;
  askedFor = placeNow();
  try {
    const items = await api.shelf(useProjectStore.getState().project?.id);
    // An answer that was overtaken by a later question may be out of date.
    if (turn === asked) set({ items, error: null });
    return items;
  } catch (error) {
    if (turn === asked) set({ error: (error as Error).message });
    throw error;
  }
}
export const loadShelf = (): void => void readShelf().catch(() => {});

onOtherPlace(() => {
  asked++;
  askedFor = null;
  set({ items: null, error: null });
});
onServerEvent((event) => {
  if (askedFor !== null && (event.type === 'shelf' || event.type === 'hello')) loadShelf();
});

/** For screens that show some of it: reads it when nobody has yet. */
export function useLoadedShelf(): ShelfItem[] | null {
  const items = useShelfStore((s) => s.items ?? (s.error ? none : null));
  useEffect(() => {
    if (!items && askedFor === null) loadShelf();
  }, [items]);
  return items;
}

const none: ShelfItem[] = [];
/** Everything of one kind, newest first. Null until it has been read. */
export function useShelf<K extends ShelfKind>(kind: K): ShelfItemOf<K>[] | null {
  const items = useLoadedShelf();
  return useMemo(() => items && items.filter((item): item is Extract<ShelfItem, { kind: K }> => item.kind === kind) as unknown as ShelfItemOf<K>[], [items, kind]);
}

/** Two things may have the same name when they belong to different clients. Null: kept for every project. */
export const savedAs = (kind: ShelfKind, name: string, clientId: string | null): ShelfItem | undefined =>
  get().items?.find((item) => item.kind === kind && (item.clientId ?? null) === clientId && sameName(item.name, name));
