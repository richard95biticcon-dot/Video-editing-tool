/** How the editor is laid out on this computer. Remembered between visits; never part of a project. */
import type { GenerateRequest } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ScopeKind } from '../editor/preview/plots';
import { perProject } from './perProject';

export type LeftTab = 'media' | 'generate' | 'text' | 'captions' | 'elements' | 'effects' | 'transitions' | 'audio' | 'transcript';
export type RightTab = 'inspector' | 'copilot';
export type Tool = 'select' | 'blade' | 'slip' | 'slide' | 'roll' | 'stretch' | 'forward';

export interface ViewState {
  leftTab: LeftTab;
  leftOpen: boolean;
  leftWidth: number;
  rightTab: RightTab;
  /** The copilot beside the Ads and Clips studios. In the editor it is a tab. */
  copilotOpen: boolean;
  copilotWidth: number;
  rightOpen: boolean;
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
  /** What the handles on the picture change. "pick" waits for a click that chooses a colour, "mark" for a box around something, "draw" for an outline, "route" for the places of a way, "place" is where an effect works. */
  overlay: 'transform' | 'crop' | 'mask' | 'pick' | 'mark' | 'draw' | 'route' | 'place';
  /** Preview detail relative to the space it has. */
  quality: 1 | 0.5 | 0.25;
  /** The picture without colour and effects, to compare. */
  bypass: boolean;
  /** Sections that would stutter are drawn beforehand while nobody does anything. */
  drawAhead: boolean;
  /** Waveform and the like, beside the picture. */
  scopes: ScopeKind[];
  /** The copilot shows its plan and waits for a yes before it changes anything. */
  planFirst: boolean;
  /** The searchable list of every clip, beside the timeline. */
  clipList: boolean;
  clipListWidth: number;
  /** What was said about the video, beside the picture. */
  notes: boolean;
}

export const useView = create<ViewState>()(
  persist(
    (): ViewState => ({
      leftTab: 'media', leftOpen: true, leftWidth: 340, rightTab: 'inspector', copilotOpen: false, copilotWidth: 380, rightOpen: true, rightWidth: 330, timelineHeight: 340,
      zoom: 60, tool: 'select', snapping: true, rippleTrim: false, safeZones: false, guides: false, overlay: 'transform', quality: 1, bypass: false, scopes: [], planFirst: false,
      // While the app itself is being built, every reload would make all of them anew.
      drawAhead: !import.meta.env.DEV,
      clipList: false, clipListWidth: 300, notes: false,
    }),
    { name: 'cutroom.view', version: 1, partialize: ({ tool: _tool, overlay: _overlay, bypass: _bypass, ...rest }) => rest },
  ),
);

/** Whoever turns to a page of the right panel wants to see it, so that opens the panel too. */
export const setView = (change: Partial<ViewState> | ((now: ViewState) => Partial<ViewState>)): void => void useView.setState((now) => {
  const next = typeof change === 'function' ? change(now) : change;
  return next.rightTab && next.rightOpen === undefined ? { ...next, rightOpen: true } : next;
});

/** Set while `overlay` is "pick": receives the colour under the click. */
let picking: { use: (hex: string) => void; filmed: readonly string[] } | null = null;
/** `filmed`: these clips show their footage as it is in the file meanwhile, without grade, effects and key. */
export function pickColor(use: (hex: string) => void, filmed: readonly string[] = []): void {
  picking = { use, filmed };
  setView({ overlay: 'pick' });
}
export const pickedAsFilmed = (): readonly string[] => picking?.filmed ?? [];
export function finishPick(hex: string | null): void {
  const use = picking?.use;
  picking = null;
  if (hex) use?.(hex);
  setView({ overlay: 'transform' });
}

/** A request on its way to the copilot. It takes it as soon as it is on screen. */
export const useDraft = create<{ draft: { text: string; send: boolean } | null }>(() => ({ draft: null }));
perProject(useDraft);

/** Opens the copilot with a request filled in, or sends it right away. */
export function askCopilot(text: string, send = false): void {
  useDraft.setState({ draft: { text, send } });
  setView({ rightTab: 'copilot', copilotOpen: true });
}

export function openLeft(tab: LeftTab): void {
  setView({ leftTab: tab, leftOpen: true });
}

/** Something to make, on its way to the Generate panel, which takes it as soon as it is on screen. */
export type MakeDraft = Pick<GenerateRequest, 'capability' | 'prompt' | 'inputs' | 'params'>;
export const useMakeDraft = create<{ draft: MakeDraft | null }>(() => ({ draft: null }));
perProject(useMakeDraft);

export function openGenerate(draft: MakeDraft): void {
  useMakeDraft.setState({ draft });
  openLeft('generate');
}

/** The export window. Without ids it is about the open sequence. */
export const useExport = create<{ open: boolean; sequenceIds?: string[] }>(() => ({ open: false }));
export const openExport = (sequenceIds?: string[]): void => useExport.setState({ open: true, ...(sequenceIds?.length ? { sequenceIds } : {}) }, true);
export const closeExport = (): void => useExport.setState({ open: false }, true);

/** The file the media panel should go to and point out. The panel clears it once it has. */
export const useReveal = create<{ assetId: string | null }>(() => ({ assetId: null }));

export function showInLibrary(assetId: string): void {
  useReveal.setState({ assetId });
  openLeft('media');
}
