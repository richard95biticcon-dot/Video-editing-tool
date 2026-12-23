/** The place in the picture that an effect works on, while it is shown as a box to move, size and turn. */
import { PLACED, findClip } from '@cutroom/core';
import { create } from 'zustand';
import { perProject } from '../../state/perProject';
import { getSequence, run } from '../../state/project';
import { pauseOn } from '../../state/transport';
import { setView } from '../../state/view';
import { openSection } from '../inspector/section';

/** The effect whose box is on the picture while the overlay is "place". */
export const usePlaced = create<{ effectId: string }>(() => ({ effectId: '' }));
perProject(usePlaced);

export function showPlace(clipId: string, effectId: string): void {
  const clip = findClip(getSequence(), clipId)?.clip;
  // On a surface the picture is not where the box would be.
  if (!clip || clip.surface) return;
  pauseOn(clip);
  usePlaced.setState({ effectId });
  setView({ overlay: 'place' });
}

/** Adds an effect and opens its settings. One that works on a single place says at once where that is. */
export function addEffect(clipIds: string[], type: string, show = false): void {
  const done = run('add_effect', { clipIds, type });
  if (!done) return;
  openSection('effects', show);
  const [only, another] = done.output.added;
  if (only && !another && PLACED.has(type)) showPlace(only.clipId, only.effectId);
}
