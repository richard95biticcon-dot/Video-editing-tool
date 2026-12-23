import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Shown } from './lists';

/** Whose projects the home page shows. Whoever works for one client all day finds the page as it was left. */
export const useShown = create<{ of: Shown }>()(persist((): { of: Shown } => ({ of: 'all' }), { name: 'cutroom.home', version: 1 }));
export const show = (of: Shown): void => void useShown.setState({ of });
