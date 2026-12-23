import { create } from 'zustand';

export interface Asked {
  /** The shots. Without any, those that are marked in the library, or else all there are. */
  ids?: readonly string[];
  /** A song from the library. Without one, the music on the timeline. */
  songId?: string;
}
export const useMontage = create<{ open: Asked | null }>(() => ({ open: null }));

/** The window that puts films and photos onto the beat of a song. */
export const openMontage = (asked: Asked = {}): void => useMontage.setState({ open: asked });
