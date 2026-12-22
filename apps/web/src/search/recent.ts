/** What was used from the search lately, the last one first. It belongs to this computer. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const KEEP = 24;

export const useRecent = create<{ ids: string[] }>()(persist(() => ({ ids: [] as string[] }), { name: 'cutroom.search', version: 1 }));
export function remember(id: string): void {
  useRecent.setState(({ ids }) => ({ ids: [id, ...ids.filter((other) => other !== id)].slice(0, KEEP) }));
}
