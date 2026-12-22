/** How the editor is laid out on this computer. Remembered between visits; never part of a project. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LeftTab = 'media' | 'generate' | 'text' | 'captions' | 'elements' | 'effects' | 'transitions' | 'audio' | 'transcript';
export type RightTab = 'inspector' | 'copilot';
export type Tool = 'select' | 'blade' | 'slip' | 'slide' | 'roll' | 'stretch' | 'forward';

interface ViewState {
  leftTab: LeftTab;
  leftOpen: boolean;
  leftWidth: number;
  rightTab: RightTab;
  rightWidth: number;
  timelineHeight: number;
  /** Pixels per second. */
  zoom: number;
  tool: Tool;
  snapping: boolean;
  /** Which later clips follow when something is trimmed or deleted. */
  rippleTrim: boolean;
  safeZones: boolean;
  guides: boolean;
  /** Preview detail relative to the space it has. */
  quality: 1 | 0.5 | 0.25;
}

export const useView = create<ViewState>()(
  persist(
    (): ViewState => ({
      leftTab: 'media', leftOpen: true, leftWidth: 340, rightTab: 'inspector', rightWidth: 330, timelineHeight: 340,
      zoom: 60, tool: 'select', snapping: true, rippleTrim: false, safeZones: false, guides: false, quality: 1,
    }),
    { name: 'cutroom.view', version: 1, partialize: ({ tool: _tool, ...rest }) => rest },
  ),
);

export const setView = useView.setState;

export function openLeft(tab: LeftTab): void {
  setView({ leftTab: tab, leftOpen: true });
}
