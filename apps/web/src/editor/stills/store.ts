/** The still that lies over the preview, to compare it with the picture as it is now. */
import { stillsOf, type Asset, type Project } from '@cutroom/core';
import { create } from 'zustand';
import { perProject } from '../../state/perProject';
import { getProject, run } from '../../state/project';
import { closeTrim } from '../trim/store';

interface Comparing {
  /** The stills stand in a row under the preview. */
  open: boolean;
  /** One of them lies over the picture. The row stays while it is taken away for a moment, so the picture keeps its place. */
  on: boolean;
  assetId: string | null;
  /** How much the still covers: of the width from the left, or of the height from the top when the line runs across. */
  line: number;
  across: boolean;
}

export const useStills = create<Comparing>(() => ({ open: false, on: true, assetId: null, line: 0.5, across: false }));
perProject(useStills);
const get = useStills.getState;
const set = useStills.setState;

/** The one to compare with: the chosen one while it is in the library, else the newest that was kept. */
export const stillIn = (project: Pick<Project, 'assets'>, assetId: string | null): Asset | undefined => project.assets[assetId ?? ''] ?? stillsOf(project)[0];

/** Any picture of the library can be laid over the preview, not only what was kept for it. */
export function openStills(assetId: string | null = get().assetId): void {
  // Both show their pictures in the same place.
  closeTrim();
  set({ open: true, on: true, assetId: stillIn(getProject(), assetId)?.id ?? null });
}
export const closeStills = (): void => set({ open: false });

/** Opens the row. After that it takes the still away and puts it back, to see both pictures one after the other in the same place. */
export const flipStill = (): void => (get().open && stillIn(getProject(), get().assetId) ? set(({ on }) => ({ on: !on })) : openStills());

export const setLine = (line: number): void => set({ line: Math.min(1, Math.max(0, line)) });
export const turnLine = (): void => set(({ across }) => ({ on: true, across: !across }));

/** Puts a picture among the stills or takes it out again. It is in the library either way. */
export function keepStill(assetId: string, still: boolean): void {
  if (!run('set_asset', { assetIds: [assetId], still })) return;
  if (still) openStills(assetId);
  else if (get().assetId === assetId) set({ assetId: stillIn(getProject(), null)?.id ?? null });
}
