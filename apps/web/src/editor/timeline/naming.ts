/** The marker whose name and kind are open on the ruler. */
import { create } from 'zustand';
import { perProject } from '../../state/perProject';
import { getSequence, setFocus } from '../../state/project';
import { scrollToFrame } from './view';

export const useNaming = create<{ markerId: string | null }>(() => ({ markerId: null }));
perProject(useNaming);

export function nameMarker(markerId: string): void {
  setFocus({ type: 'marker', id: markerId });
  scrollToFrame(getSequence().markers.find((m) => m.id === markerId)!.at);
  useNaming.setState({ markerId });
}

export const stopNaming = (): void => useNaming.setState({ markerId: null });
