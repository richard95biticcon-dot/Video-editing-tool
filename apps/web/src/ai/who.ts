/** Who is who in a recording: whose voice goes with which face. The app finds out by itself as far as it can, and somebody who knows says the rest. */
import { correctedWords, mainVoices, tellingParts, whoIsIn, type Asset, type TranscriptWord, type Who } from '@cutroom/core';
import { useEffect, useMemo } from 'react';
import type { SpokenWord } from '../editor/panels/transcript/text';
import { getProject, useProject, useProjectStore } from '../state/project';
import { ensureFaces } from './actions';
import { ensureShots, orStopped } from './shots';

/** What is said in a recording, by whom, as corrected in this project. */
export const spokenIn = (assetId: string): SpokenWord[] => correctedWords(getProject(), assetId, useProjectStore.getState().transcripts[assetId]?.words ?? []).map((w) => ({ ...w, assetId }));

export const whoNow = (assetId: string): Who => whoIsIn(getProject(), assetId, useProjectStore.getState().transcripts);

/** Whether two people can be told apart by what is heard, and therefore in the picture. */
export const severalSpeak = (assetId: string): boolean => mainVoices(spokenIn(assetId)).length > 1;

/** What is known at the moment. It changes with the words, the names, and every part of the picture that was looked at. */
export function useWho(assetId: string): Who {
  const asset = useProject((p) => p.assets[assetId]);
  const said = useProjectStore((s) => s.transcripts[assetId]);
  const fixes = useProject((p) => p.fixes);
  const spellings = useProject((p) => p.brand.spellings);
  const people = useProject((p) => p.people);
  const voices = useProject((p) => p.voices?.[assetId]);
  const told = useProject((p) => p.knownFaces?.[assetId]);
  return useMemo(() => whoNow(assetId), [assetId, asset, said, fixes, spellings, people, voices, told]);
}

const running = new Map<string, Promise<void>>();

/** Looks for faces where one person speaks for a while, in as many shots as possible. Free, and quick even for hours of film. */
export function lookForPeople(assetId: string, signal?: AbortSignal): Promise<void> {
  const look = async () => {
    await ensureShots([assetId]);
    await ensureFaces([assetId], undefined, (id) => tellingParts(getProject().assets[id]!, spokenIn(id)), 0);
  };
  const work = running.get(assetId) ?? look().finally(() => running.delete(assetId));
  running.set(assetId, work);
  return orStopped(work, signal);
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
