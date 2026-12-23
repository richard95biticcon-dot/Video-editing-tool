/** Another file in the place of clips. Their timing, position, effects and animation stay. */
import { canReplace, findClip, type Clip, type ClipLocation } from '@cutroom/core';
import { pickAsset } from '../kit';
import { showError, toast } from '../state/app';
import { getSequence, run, select } from '../state/project';
import { whenUsable } from '../state/uploads';

const HOLDS: ReadonlySet<Clip['kind']> = new Set(['video', 'image', 'audio', 'sequence', 'solid']);

/** Whether a clip shows or plays something that a file can stand in for. */
export const isReplaceable = (clip: Pick<Clip, 'kind'>): boolean => HOLDS.has(clip.kind);

const placesOf = (ids: readonly string[]): ClipLocation[] => ids.flatMap((id) => findClip(getSequence(), id) ?? []).filter(({ clip }) => isReplaceable(clip));

/** Puts a file into clips. Where pictures and sounds are chosen, a film takes the place of the pictures. */
export async function replaceWith(ids: readonly string[], assetId: string, from = 0): Promise<void> {
  try {
    const sequenceId = getSequence().id;
    const asset = await whenUsable(assetId);
    // Reading a long file takes a while. Somebody may have gone somewhere else in the meantime.
    if (getSequence().id !== sequenceId) return;
    const places = placesOf(ids);
    const seen = places.filter(({ track }) => track.kind === 'video');
    const heard = places.filter(({ track }) => track.kind === 'audio');
    const clipIds = (asset.kind === 'audio' || !seen.length ? heard : seen).filter(({ track }) => canReplace(asset, track.kind === 'audio')).map(({ clip }) => clip.id);
    if (!clipIds.length) {
      toast(asset.kind === 'audio' ? 'Select a sound clip to replace its sound.' : 'Select a picture clip to replace what it shows.');
      return;
    }
    if (run('replace_media', { clipIds, assetId, from })) select(clipIds);
  } catch (error) {
    showError(error);
  }
}

/** Lets somebody choose the file. What is chosen with the first clip and is of the same sort gets it too. */
export async function askReplacement(ids: readonly string[]): Promise<void> {
  const [first] = placesOf(ids);
  if (!first) return;
  const sound = first.track.kind === 'audio';
  const alike = placesOf(ids).filter(({ track }) => track.kind === first.track.kind);
  const assetId = await pickAsset({
    title: alike.length > 1 ? `Replace ${alike.length} clips` : `Replace "${first.clip.name}"`, about: 'Timing, position, effects and animation stay as they are.',
    kinds: sound ? ['audio'] : ['video', 'image'], fits: (asset) => asset.id !== first.clip.assetId,
  });
  if (assetId) await replaceWith(alike.map(({ clip }) => clip.id), assetId);
}
