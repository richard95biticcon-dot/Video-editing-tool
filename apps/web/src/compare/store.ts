/** Whether the window that says what changed is open, and what the open timeline is compared with there. */
import { create } from 'zustand';
import { pause } from '../state/transport';

/** An earlier version of the project, or another timeline in it. */
export interface Against {
  type: 'version' | 'timeline';
  id: string;
}

export const useCompare = create<{ open: boolean; against: Against | null }>(() => ({ open: false, against: null }));

/** Without `against` it begins with the last version that somebody gave a name. */
export function openCompare(against: Against | null = null): void {
  pause();
  useCompare.setState({ open: true, against });
}
export const closeCompare = (): void => useCompare.setState({ open: false, against: null });
