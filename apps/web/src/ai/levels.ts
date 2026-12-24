/**
 * How loud the passages of a recording are, so that a clip can play them evenly, and whether somebody speaks in it at all. Both are found out once for each
 * file, are free and take some seconds.
 */
import { allClips, heardFrom, heardLong, heardTracks, speaksIn, spokenLevels, surelyTalks, talks, type Asset, type Project, type Sequence } from '@cutroom/core';
import { useEffect } from 'react';
import { getProject, useProject, useProjectStore } from '../state/project';
import { measure } from './actions';
import { orStopped } from './shots';

/** By the recording and its sound, which is another one after the file has changed. One that could not be measured stays here as well: the task list has said why. */
const asked = new Map<string, Promise<unknown>>();

const once = ({ id, files }: Asset, what: 'levels' | 'silence'): Promise<unknown> => {
  const key = `${what} ${id} ${files.audio ?? ''}`;
  if (!asked.has(key)) asked.set(key, measure(id, [what]).catch(() => {}));
  return asked.get(key)!;
};
const canBeHeard = ({ hasAudio, status }: Asset): boolean => hasAudio && status !== 'offline' && status !== 'error';

/** Of these files, the recordings whose passages are not known and could be, because it is known what is said in them. */
function unknown({ assets }: Project, ids: Iterable<string>): Asset[] {
  const recordings = [...new Set(ids)].flatMap((id) => (assets[id] && !spokenLevels(assets, assets[id]) ? heardFrom(assets, assets[id]).recording : []));
  return [...new Set(recordings)].filter((a) => a.hasTranscript && canBeHeard(a));
}

/** Makes sure that they are known as far as they can be. Never fails: a recording that cannot be read is played as it is. */
export async function ensureLevels(ids: Iterable<string>, signal?: AbortSignal): Promise<void> {
  await orStopped(Promise.all(unknown(getProject(), ids).map((a) => once(a, 'levels'))), signal);
}

/** Listens whether somebody speaks in the shots of a timeline, where nothing says so yet. Files are listened to when they come in, but not those from before the app did that. */
export async function ensureVoices(seq: Sequence, signal?: AbortSignal): Promise<void> {
  const { assets } = getProject();
  const shots = new Set(heardTracks(seq, assets).flatMap((track) => track.clips.flatMap(({ assetId = '' }) => {
    const asset = assets[assetId];
    return asset && canBeHeard(asset) && speaksIn(asset) === undefined && talks(track, asset) && !surelyTalks(track, asset) ? asset : [];
  })));
  await orStopped(Promise.all([...shots].map((asset) => once(asset, 'silence'))), signal);
}

/** Finds it out in the background while these recordings are worked on. */
export function useLevels(assetIds: readonly string[]): void {
  const missing = useProject((p) => unknown(p, assetIds).map((a) => a.id).join(' '));
  useEffect(() => {
    if (missing) void ensureLevels(missing.split(' '));
  }, [missing]);
}

/** The recordings that are heard for a while on these timelines. The check says whether somebody jumps in loudness in them. A voice from a model does not. */
export const heardOn = ({ assets, sequences }: Project, sequenceIds: readonly string[]): string[] => sequenceIds.flatMap((id) => {
  const seq = sequences[id];
  return seq ? heardLong(assets, allClips(seq).map(({ clip }) => clip), seq.fps).flatMap((asset) => (asset.ai?.capability === 'voiceover' ? [] : asset.id)) : [];
});

export function useLevelsOn(sequenceIds: readonly string[]): void {
  const long = useProject((project) => heardOn(project, sequenceIds).join(' '));
  useLevels(long ? long.split(' ') : []);
}

const evenIn = ({ sequences }: Project): string[] =>
  Object.values(sequences).flatMap((seq) => seq.tracks.flatMap((track) => track.clips.flatMap(({ audio, assetId }) => (audio.even && assetId ? assetId : []))));

/** Finds it out for every clip that is to be even, whatever has made it so: a button, the copilot, pasted settings, or another file in its place. Goes on until the returned function is called. */
export function watchLevels(): () => void {
  const look = (project: Project | null): void => void (project && ensureLevels(evenIn(project)));
  look(useProjectStore.getState().project);
  return useProjectStore.subscribe(({ project }, { project: before }) => {
    if (project?.sequences !== before?.sequences || project?.assets !== before?.assets) look(project);
  });
}
