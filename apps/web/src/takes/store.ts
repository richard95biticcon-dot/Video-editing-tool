/** Whether the window that puts takes next to each other is open, and with which ones. */
import { findClip, type Asset } from '@cutroom/core';
import { create } from 'zustand';
import { pickAssets } from '../kit';
import { plural } from '../lib/format';
import { toast } from '../state/app';
import { perProject } from '../state/perProject';
import { getProject, getSequence, useProjectStore } from '../state/project';
import { pause } from '../state/transport';
import { canStand, firstOf, LEAST, MOST, type Place } from './which';

export interface Opened {
  ids: string[];
  /** The clip on the open timeline that a take is wanted for. */
  clipId: string | null;
  place?: Place | undefined;
}

export const useTakes = create<{ open: Opened | null }>(() => ({ open: null }));
perProject(useTakes);

export function openTakes(ids: string[], clipId: string | null = null, place?: Place): void {
  pause();
  useTakes.setState({ open: { ids, clipId, place } });
}
export const closeTakes = (): void => useTakes.setState({ open: null });

const known = (ids: readonly string[]): Asset[] => ids.map((id) => getProject().assets[id]).filter(canStand);

/** Lets the person choose what to put next to this one, or everything when there is no such one yet. */
export async function chooseTakes(first: Asset | null, clipId: string | null = null, place?: Place): Promise<void> {
  const { id: projectId } = getProject();
  const picked = await pickAssets({
    title: first ? `What do you want to compare "${first.name}" with?` : 'Which takes do you want to compare?', about: first ? 'One to three other pictures or videos.' : 'Two to four pictures or videos.',
    kinds: ['video', 'image'], multiple: true, fits: (a) => canStand(a) && a.id !== first?.id,
  });
  if (!picked.length || useProjectStore.getState().project?.id !== projectId) return;
  const ids = [...(first ? [first.id] : []), ...picked];
  if (ids.length < LEAST) toast('One take alone cannot be compared.', { detail: 'Choose at least two pictures or videos.' });
  else openTakes(ids.slice(0, MOST), clipId, place);
  if (ids.length > MOST) toast(`The first ${MOST} are shown.`, { detail: `More than ${MOST} next to each other would be too small. ${plural(ids.length - MOST, 'other one', 'other ones')} can be added when you take one away.` });
}

/** Everything that is known about the shot of a file, or else what the person puts next to it. */
export function openTakesOf(asset: Asset, clipId: string | null = null, place?: Place): void {
  const first = firstOf(getProject().assets, asset, clipId ? findClip(getSequence(), clipId)?.clip : undefined);
  if (first.length < LEAST) void chooseTakes(asset, clipId, place);
  else openTakes(first.map((a) => a.id), clipId, place);
}

/** For whoever asks without pointing at something: what is selected on the timeline or in the library counts, and if that is no help, the person chooses. */
export function openTakesOfSelection(files: readonly string[]): void {
  const [clipId] = useProjectStore.getState().selection;
  const clip = clipId ? findClip(getSequence(), clipId)?.clip : undefined;
  const [shown] = known(clip?.assetId ? [clip.assetId] : []);
  const chosen = known(files);
  if (shown) openTakesOf(shown, clip!.id);
  else if (chosen.length >= LEAST) openTakes(chosen.slice(0, MOST).map((a) => a.id));
  else if (chosen[0]) openTakesOf(chosen[0]);
  else void chooseTakes(null);
}
