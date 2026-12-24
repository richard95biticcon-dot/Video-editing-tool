/** Names for what is on the timeline: the marker whose name and kind are open on the ruler, and the timeline itself. */
import { create } from 'zustand';
import { perProject } from '../../state/perProject';
import { getSequence, select, setFocus } from '../../state/project';
import { setView } from '../../state/view';
import { scrollToFrame } from './view';

export const useNaming = create<{ markerId: string | null }>(() => ({ markerId: null }));
perProject(useNaming);

export function nameMarker(markerId: string): void {
  setFocus({ type: 'marker', id: markerId });
  scrollToFrame(getSequence().markers.find((m) => m.id === markerId)!.at);
  useNaming.setState({ markerId });
}

export const stopNaming = (): void => useNaming.setState({ markerId: null });

/** The open timeline gets its name where the name stands: at the top of the inspector, which shows the timeline when nothing is selected. */
export function nameTimeline(): void {
  select([]);
  setView({ rightTab: 'inspector' });
  setTimeout(() => document.querySelector<HTMLInputElement>('input[aria-label="Name of the sequence"]')?.select());
}
