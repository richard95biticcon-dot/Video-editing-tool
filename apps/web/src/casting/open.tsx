/** Opens the window in which somebody is put in front of the camera, from anywhere. It is only loaded when it is needed. */
import type { Asset } from '@cutroom/core';
import { lazy, Suspense } from 'react';
import { create } from 'zustand';

const CastingDialog = lazy(() => import('./CastingDialog'));

export interface Start {
  /** Pictures of the product. Left out: those of the ad. */
  products?: string[];
  /** A photo of whoever it is. */
  photo?: string;
}

const useCasting = create<{ open: { start: Start; answer: (person: Asset | null) => void } | null }>(() => ({ open: null }));

/** Resolves with the picture of the person that was chosen, or with nothing when the window is closed. */
export const openCasting = (start: Start = {}): Promise<Asset | null> =>
  new Promise((resolve) => {
    useCasting.getState().open?.answer(null);
    useCasting.setState({ open: { start, answer: (person) => { useCasting.setState({ open: null }); resolve(person); } } });
  });

/** Has to be on the page once for `openCasting` to work. */
export function CastingHost() {
  const open = useCasting((s) => s.open);
  return open && <Suspense><CastingDialog start={open.start} onDone={open.answer} /></Suspense>;
}
