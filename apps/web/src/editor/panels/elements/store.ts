/** What the elements panel shows. It stays as it was left while other panels are open. */
import type { Arrival } from '@cutroom/core';
import { create } from 'zustand';
import { perProject } from '../../../state/perProject';

/** How a new sticker comes: flat or like a print, in its own colours or in those of the brand. */
export interface Dress {
  style: 'clean' | 'inked';
  colors: 'own' | 'brand';
}

/** What new sign-offs come with. */
export interface Closing {
  /** Null until somebody chooses: then it depends on the video. */
  arrives: Arrival | null;
  /** A few words under the logo or the cover. */
  line: string;
  sound: boolean;
}

interface ElementsState extends Dress, Closing {
  tab: 'graphics' | 'stickers' | 'drawn' | 'basics';
  query: string;
}

export const useElements = create<ElementsState>(() => ({ tab: 'graphics', query: '', style: 'clean', colors: 'own', arrives: null, line: '', sound: true }));
export const setElements = useElements.setState;
perProject(useElements, 'query', 'arrives', 'line');
