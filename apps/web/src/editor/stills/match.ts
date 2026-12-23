/** Gives clips the colours of the still that lies over the preview. */
import { findClip, type Clip, type Sequence } from '@cutroom/core';
import { match } from '../../ai/colors';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { filmed, tell } from '../inspector/Matching';
import { shownAt } from '../where';
import { stillIn, useStills } from './store';

/** The selected shots and pictures, or the one on screen when nothing is selected. */
export function matchable(seq: Sequence, frame: number, selection: readonly string[]): Clip[] {
  const chosen = selection.flatMap((id) => findClip(seq, id)?.clip ?? []);
  const clips = chosen.length ? chosen : [shownAt(seq, frame, [])];
  return clips.filter((clip): clip is Clip => clip !== null && filmed(clip));
}

export function whyNoMatch(still: boolean, clips: number): string | undefined {
  if (!still) return 'Keep a still first.';
  return clips ? undefined : 'Select a video or a picture first, or put the playhead on one.';
}

export async function matchToStill(): Promise<void> {
  const still = stillIn(getProject(), useStills.getState().assetId);
  const ids = matchable(getSequence(), currentFrame(), useProjectStore.getState().selection).map((clip) => clip.id);
  if (!still || !ids.length) return;
  const done = await match(ids, { assetId: still.id });
  if (done) tell('Matched to the still', 'It looks like the still already.', done, 'Its colour settings show it.');
}
