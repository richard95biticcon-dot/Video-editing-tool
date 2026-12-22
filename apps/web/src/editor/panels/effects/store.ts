/** What the effects panel shows. It stays as it was left while other panels are open. */
import { create } from 'zustand';
import type { Slot } from './scenes';

interface EffectsState {
  tab: 'looks' | 'effects' | 'motion';
  slot: Slot;
  query: string;
}

export const useEffects = create<EffectsState>(() => ({ tab: 'looks', slot: 'in', query: '' }));
export const setEffects = useEffects.setState;
