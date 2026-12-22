/** Opens the cutout window from anywhere. The window itself is only loaded when somebody needs it. */
import type { Asset } from '@cutroom/core';
import { lazy, Suspense } from 'react';
import { create } from 'zustand';
import { ApiFailure } from '../lib/api';
import { showError } from '../state/app';
import { getProject } from '../state/project';

export const CutOutDialog = lazy(() => import('./CutOutDialog'));

const useCutOut = create<{ open: { assetId: string; answer: (made: Asset | null) => void } | null }>(() => ({ open: null }));

/** Lets the person cut something out of a still picture. Resolves with the new picture, or with nothing when they close the window. */
export function openCutOut(assetId: string): Promise<Asset | null> {
  if (!getProject().assets[assetId]) {
    showError(new ApiFailure('missing', 'This picture is no longer in the project.', 'Choose another one from the library.', 0));
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    useCutOut.getState().open?.answer(null);
    useCutOut.setState({ open: { assetId, answer: (made) => { useCutOut.setState({ open: null }); resolve(made); } } });
  });
}

/** Has to be on the page once for `openCutOut` to work. */
export function CutOutHost() {
  const open = useCutOut((s) => s.open);
  return open && (
    <Suspense>
      <CutOutDialog key={open.assetId} assetId={open.assetId} onDone={open.answer} onClose={() => open.answer(null)} />
    </Suspense>
  );
}
