/** Who is who in a recording: whose voice goes with which face. The app finds out by itself as far as it can, and somebody who knows says the rest. */
import { allClips, correctedWords, mainVoices, ranWith, saidDuring, tellingParts, whoIsIn, type Asset, type CommandInput, type Sequence, type TranscriptWord, type Who } from '@cutroom/core';
import { useEffect, useMemo } from 'react';
import type { SpokenWord } from '../editor/panels/transcript/text';
import { getProject, getSequence, run, useProject, useProjectStore } from '../state/project';
import { ensureFaces } from './actions';
import { ensureShots, orStopped } from './shots';
import type { How } from './sound';

/** What is said in a recording, by whom, as corrected in this project. */
export const spokenIn = (assetId: string): SpokenWord[] => correctedWords(getProject(), assetId, useProjectStore.getState().transcripts[assetId]?.words ?? []).map((w) => ({ ...w, assetId }));

export const whoNow = (assetId: string): Who => whoIsIn(getProject(), assetId, useProjectStore.getState().transcripts);

const saidWhile = (assetId: string) => saidDuring(getProject(), assetId, useProjectStore.getState().transcripts);

/** Whether two people can be told apart by what is heard, and therefore in the picture. A camera goes by what a microphone beside it has heard. */
export const severalSpeak = (assetId: string): boolean => mainVoices(saidWhile(assetId)).length > 1;

/** What is known at the moment. It changes with the words, the names, and every part of the picture that was looked at, on the cameras beside it as well. */
export function useWho(assetId: string): Who {
  const assets = useProject((p) => p.assets);
  const said = useProjectStore((s) => s.transcripts);
  const fixes = useProject((p) => p.fixes);
  const spellings = useProject((p) => p.brand.spellings);
  const people = useProject((p) => p.people);
  const voices = useProject((p) => p.voices);
  const told = useProject((p) => p.knownFaces);
  const together = useProject((p) => p.together);
  return useMemo(() => whoNow(assetId), [assetId, assets, said, fixes, spellings, people, voices, told, together]);
}

/** Whether other cameras ran beside this one. Each was left running on somebody, and how their mouth moves says who that is. */
const oneOfSeveral = (assetId: string): boolean => ranWith(getProject(), assetId).some((r) => r.assetId !== assetId && getProject().assets[r.assetId]?.kind === 'video');

const running = new Map<string, Promise<void>>();

/** Looks for faces where one person speaks for a while, in as many shots as possible. Free, and quick even for hours of film. */
export function lookForPeople(assetId: string, signal?: AbortSignal): Promise<void> {
  const look = async () => {
    const mouths = oneOfSeveral(assetId);
    if (!mouths) await ensureShots([assetId]);
    await ensureFaces([assetId], undefined, (id) => tellingParts(getProject().assets[id]!, saidWhile(id)), 0, mouths);
  };
  const work = running.get(assetId) ?? look().finally(() => running.delete(assetId));
  running.set(assetId, work);
  return orStopped(work, signal);
}

/** Makes sure that it is known who is who in these films, as far as that can be found out. */
export async function ensureWho(assetIds: readonly string[], signal?: AbortSignal): Promise<void> {
  const unknown = assetIds.filter((id) => severalSpeak(id) && !whoNow(id).always);
  // The task list says what went wrong with a file. The others still help.
  await Promise.all(unknown.map((id) => lookForPeople(id, signal).catch((error: Error) => { if (error.name === 'AbortError') throw error; })));
}

/** Of several films the one to point at faces in: not a camera that shows one person all the time, about which there is nothing to say. */
export const filmOfMany = (assetIds: readonly string[]): string | undefined => assetIds.find((id) => !whoNow(id).always) ?? assetIds[0];

export const filmsOn = (seq: Sequence): string[] => [...new Set(allClips(seq).flatMap(({ clip }) => (clip.kind === 'video' && clip.assetId ? [clip.assetId] : [])))];

/** Puts name labels on the open timeline once it is known who is in the picture when: a name on the face of somebody else is worse than none. */
export async function labelSpeakers(input: CommandInput<'add_name_labels'> = {}, { run: how, signal }: How = {}) {
  const seq = getSequence();
  await ensureWho(filmsOn(seq), signal);
  return run('add_name_labels', input, { ...how, on: seq.id });
}

/** Those that were looked at without anybody asking. Whoever stopped that does not get it a second time. */
const looked = new Set<string>();

/** Finds out in the background who is who, as soon as the words tell several people apart. */
export function usePeopleKnown(asset: Asset | undefined, words: readonly TranscriptWord[] | null): void {
  const due = useMemo(() => (asset?.kind === 'video' && words && mainVoices(words).length > 1 ? asset.id : null), [asset?.kind, asset?.id, words]);
  useEffect(() => {
    if (!due || looked.has(due)) return;
    looked.add(due);
    // The task list says what went wrong, and everything works without it.
    lookForPeople(due).catch(() => {});
  }, [due]);
}
