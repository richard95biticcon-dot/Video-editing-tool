/** Studio voice, and voices as loud as each other: listening to a recording once, and then the edit. The Inspector and the menu of a clip share it. */
import { evenedLoudness, findClip, spokenLevels, VOICE_LEVEL, voicesAmong, type Asset, type VoiceClip } from '@cutroom/core';
import { create } from 'zustand';
import { measure } from '../ai/actions';
import { ensureLevels } from '../ai/levels';
import { showError, toast } from '../state/app';
import { getProject, getSequence, run, runEdits, type Edit } from '../state/project';
import type { MenuEntry } from '../ui';

/** Recordings that are being listened to. */
export const useHearing = create<Record<string, Promise<void> | undefined>>(() => ({}));

const isKnown = ({ voice, loudness }: Asset): boolean => Boolean(voice) && loudness !== undefined;

async function listenTo(asset: Asset): Promise<void> {
  const { id, name } = asset;
  try {
    const passages = ensureLevels([id]);
    const { voice } = isKnown(asset) ? asset : await measure(id, ['voice']);
    if (!voice) toast(`"${name}" is silent from start to end.`, { detail: 'There is no voice in it to improve.' });
    await passages;
  } catch (error) {
    showError(error, `Could not listen to "${name}".`);
  } finally {
    useHearing.setState({ [id]: undefined });
  }
}

/** Listens to the recordings that nobody has listened to yet, which is free and takes a few seconds. */
export async function hear(assets: readonly Asset[]): Promise<void> {
  const unheard = [...new Set(assets)].filter((asset) => !isKnown(asset) || (asset.hasTranscript && !spokenLevels(getProject().assets, asset)));
  await Promise.all(unheard.map((asset) => {
    const listening = useHearing.getState()[asset.id] ?? listenTo(asset);
    useHearing.setState({ [asset.id]: listening });
    return listening;
  }));
}

const voicesNow = (ids: readonly string[]): VoiceClip[] => voicesAmong(getProject().assets, getSequence(), ids);

/** Listens to the recordings of these clips. False when nothing can be done with that any more, which it says. */
async function heard(ids: readonly string[], undone: string): Promise<boolean> {
  const { id, activeSequenceId } = getProject();
  await hear(voicesNow(ids).map(({ asset }) => asset));
  if (getProject().id !== id) return false;
  const here = getProject().activeSequenceId === activeSequenceId;
  if (!here) toast(`${undone}, because another timeline was opened meanwhile.`, { detail: 'Go back and do it again. The recording is known now, so it takes no time.' });
  return here;
}

export async function studioVoice(ids: readonly string[], on = true): Promise<void> {
  if (on && !(await heard(ids, 'Studio voice was not switched on'))) return;
  const clipIds = voicesNow(ids).filter(({ asset }) => !on || asset.voice).map(({ clip }) => clip.id);
  if (clipIds.length) run('studio_voice', { clipIds, on });
}

/** Plays every passage of the recordings equally loud, or as it was recorded. */
export async function evenPassages(ids: readonly string[], even: boolean): Promise<void> {
  if (!even || (await heard(ids, 'The passages were not evened out'))) run('set_audio', { clipIds: [...ids], even });
}

/** Smaller steps than this nobody hears, dB. The most a clip can be turned up. */
const HEARD = 0.5;
const MOST = 12;

/** Brings clips to the level of a voice, and every passage of a voice in them. */
export async function levelVoices(ids: readonly string[]): Promise<void> {
  if (!(await heard(ids, 'The volume was not changed'))) return;
  const { assets } = getProject();
  const voices = new Set(voicesNow(ids).map(({ clip }) => clip.id));
  let faint: string | undefined;
  const edits = ids.flatMap((id): Edit[] => {
    const clip = findClip(getSequence(), id)?.clip;
    const asset = assets[clip?.assetId ?? ''];
    if (!clip || asset?.loudness === undefined) return [];
    const levels = voices.has(id) ? spokenLevels(assets, asset) : undefined;
    const even = Boolean(levels?.length);
    const wanted = VOICE_LEVEL - evenedLoudness(asset.loudness, levels);
    if (wanted > MOST + HEARD) faint = asset.name;
    const volume = Math.round(Math.min(MOST, Math.max(-60, wanted)) * 10) / 10;
    const right = Math.abs(clip.audio.volume - volume) < HEARD && !clip.keyframes['audio.volume']?.length && (clip.audio.even || !even);
    return right ? [] : [{ name: 'set_audio', input: { clipIds: [id], volume, ...(even && { even }) } }];
  });
  if (edits.length) runEdits('Level the volume', edits);
  else if (faint) toast(`"${faint}" is as loud as a clip can be made.`, { detail: 'Record it again closer to the microphone, or turn the others down to it with "Balance everything" in the Mixer.' });
  else toast(`${ids.length > 1 ? 'They are all' : 'It is'} at the level of a voice already, ${VOICE_LEVEL} LUFS.`, { detail: 'Nothing had to change.' });
}

/** What the menu of a clip offers for a voice. */
export function studioEntries(ids: readonly string[]): MenuEntry[] {
  const voices = voicesAmong(getProject().assets, getSequence(), ids);
  const on = voices.every(({ clip }) => clip.audio.studio);
  return voices.length ? [{ label: 'Studio voice', checked: on, run: () => void studioVoice(ids, !on) }] : [];
}
