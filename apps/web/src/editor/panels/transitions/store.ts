/** What the cuts panel shows. It stays as it was left while other panels are open. */
import { create } from 'zustand';

/** Where a chosen transition goes: the cut that is meant, a new cut at the playhead, or every cut of a track. */
export type Scope = 'cut' | 'playhead' | 'track';

interface CutsState {
  tab: 'transitions' | 'rhythm';
  scope: Scope;
  /** The place somebody stepped to. It is meant for as long as the playhead stays on it. */
  stepped: { clipId: string; where: 'start' | 'end'; at: number } | null;
  /** The track whose cuts are moved onto the beat. Null for the one that suits best. */
  beatTrack: string | null;
  every: '1' | '2' | '4';
  /** Seconds a cut may move at most. */
  within: number;
  strength: number;
  sentences: boolean;
}

export const useCuts = create<CutsState>(() => ({ tab: 'transitions', scope: 'cut', stepped: null, beatTrack: null, every: '1', within: 0.4, strength: 1, sentences: false }));
export const setCuts = useCuts.setState;
