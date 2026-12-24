/**
 * Which app somebody looks at in the preview, and whether as a post or an ad. That only changes what is drawn over the picture. Where a video runs is
 * set in the inspector, because captions and checks go by it.
 */
import type { Sequence } from '@cutroom/core';
import { create } from 'zustand';
import { perProject } from '../../state/perProject';
import { setView } from '../../state/view';

export interface LookAt {
  /** An app's place for videos, or "all" for everywhere the video will run. Not given: as it is set for the video. */
  placement?: string;
  runsAs?: 'post' | 'ad';
}

export const useLookAt = create<LookAt>(() => ({}));
perProject(useLookAt);

export function lookAt(change: LookAt): void {
  useLookAt.setState(change);
  setView({ safeZones: true });
}

/** The picture shows what is set for the video again. */
export const lookAsSet = (): void => useLookAt.setState({}, true);

/** The timeline as it would be if it ran where somebody looks. */
export function seenAs({ placement: set, clearOf, ...seq }: Sequence, { placement = set, runsAs }: LookAt): Sequence {
  const one = placement !== undefined && placement !== 'all';
  // Whoever looks at one app wants to see what that one covers, and no other.
  return { ...seq, ...(one ? { placement } : {}), ...(clearOf && (!one || placement === set) ? { clearOf } : {}), ...(runsAs ? { runsAs } : {}) };
}
