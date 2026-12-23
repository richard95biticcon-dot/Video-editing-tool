/** Studio voice: listening to a recording once, and then the edit. The Inspector and the menu of a clip share it. */
import { voicesAmong, type Asset, type VoiceClip } from '@cutroom/core';
import { create } from 'zustand';
import { measure } from '../ai/actions';
import { showError, toast } from '../state/app';
import { getProject, getSequence, run } from '../state/project';
import type { MenuEntry } from '../ui';

/** Recordings that are being listened to. */
export const useHearing = create<Record<string, Promise<void> | undefined>>(() => ({}));

async function listenTo({ id, name }: Asset): Promise<void> {
  try {
    const { voice } = await measure(id, ['voice']);
    if (!voice) toast(`"${name}" is silent from start to end.`, { detail: 'There is no voice in it to improve.' });
  } catch (error) {
    showError(error, `Could not listen to "${name}".`);
  } finally {
    useHearing.setState({ [id]: undefined });
  }
}

/** Listens to the recordings that nobody has listened to yet, which is free and takes a few seconds. */
export async function hear(assets: readonly Asset[]): Promise<void> {
  const unheard = [...new Set(assets)].filter((asset) => !asset.voice || asset.loudness === undefined);
  await Promise.all(unheard.map((asset) => {
    const listening = useHearing.getState()[asset.id] ?? listenTo(asset);
    useHearing.setState({ [asset.id]: listening });
    return listening;
  }));
}

export async function studioVoice(ids: readonly string[], on = true): Promise<void> {
  const { id, activeSequenceId } = getProject();
  const voices = (): VoiceClip[] => voicesAmong(getProject().assets, getSequence(), ids);
  if (on) await hear(voices().map(({ asset }) => asset));
  if (getProject().id !== id) return;
  if (getProject().activeSequenceId !== activeSequenceId) {
    toast('Studio voice was not switched on, because another timeline was opened meanwhile.', { detail: 'Go back and switch it on again. The recording is known now, so it takes no time.' });
    return;
  }
  const clipIds = voices().filter(({ asset }) => !on || asset.voice).map(({ clip }) => clip.id);
  if (clipIds.length) run('studio_voice', { clipIds, on });
}

/** What the menu of a clip offers for a voice. */
export function studioEntries(ids: readonly string[]): MenuEntry[] {
  const voices = voicesAmong(getProject().assets, getSequence(), ids);
  const on = voices.every(({ clip }) => clip.audio.studio);
  return voices.length ? [{ label: 'Studio voice', checked: on, run: () => void studioVoice(ids, !on) }] : [];
}
