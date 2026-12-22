/** What this studio shows, and the one search that can be running. None of it belongs to the project. */
import type { Asset, ClipCandidate, ClipWorkspace, Peaks, Project } from '@cutroom/core';
import { correctedWords, decodePeaks } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import type { SpokenWord } from '../../editor/panels/transcript/text';
import { usePeaks } from '../../lib/media';
import { getProject, run, useProject, useProjectStore } from '../../state/project';
import { linesOf, type Line } from './moments';

export type Step = ClipWorkspace['step'];
export type Show = 'open' | 'kept' | 'rejected';
export type Sort = 'score' | 'time' | 'length';

interface ClipsView {
  /** The moment being looked at. */
  chosen: string | null;
  show: Show;
  sort: Sort;
}
export const useClips = create<ClipsView>(() => ({ chosen: null, show: 'open', sort: 'score' }));
export const setClips = useClips.setState;

export const goTo = (step: Step): void => void run('set_clip_settings', { step });

/** Long recordings, and sound-only ones: a podcast without a picture still makes clips. */
export const canClip = (asset: Asset): boolean => (asset.kind === 'video' || asset.kind === 'audio') && asset.hasAudio;

/** The recording being worked on: the one that was picked, else the longest one there is. */
export function sourceOf({ clip, assets }: Pick<Project, 'clip' | 'assets'>): Asset | undefined {
  const picked = clip.sourceAssetId ? assets[clip.sourceAssetId] : undefined;
  return picked ?? Object.values(assets).filter(canClip).sort((a, b) => b.duration - a.duration)[0];
}
export const useSource = (): Asset | undefined => useProject(sourceOf);

const peaksOf = async (asset: Asset): Promise<Peaks | null> => {
  if (!asset.files.peaks) return null;
  const response = await fetch(asset.files.peaks);
  return response.ok ? decodePeaks(new Uint8Array(await response.arrayBuffer())) : null;
};

/** The recording as numbered lines. Loudness is left out when the waveform cannot be read. */
export async function readLines(assetId: string): Promise<Line[]> {
  const project = getProject();
  const words = useProjectStore.getState().transcripts[assetId]?.words;
  return words ? linesOf(project, assetId, words, await peaksOf(project.assets[assetId]!).catch(() => null)) : [];
}

/** What a project says about its transcripts: corrected words, spellings, and who speaks. */
function useCorrections(): Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'> {
  const fixes = useProject((p) => p.fixes);
  const brand = useProject((p) => p.brand);
  const people = useProject((p) => p.people);
  const voices = useProject((p) => p.voices);
  return useMemo(() => ({ fixes, brand, ...(people ? { people } : {}), ...(voices ? { voices } : {}) }), [fixes, brand.spellings, people, voices]);
}

export function useLines(asset: Asset | undefined): Line[] | null {
  const words = useProjectStore((s) => (asset ? s.transcripts[asset.id]?.words : undefined));
  const corrections = useCorrections();
  const peaks = usePeaks(asset);
  return useMemo(() => (asset && words ? linesOf(corrections, asset.id, words, peaks) : null), [asset?.id, words, corrections, peaks]);
}

/** What is said in the recording, as corrected in this project. Null while it has no transcript. */
export function useSpoken(asset: Asset | undefined): SpokenWord[] | null {
  const words = useProjectStore((s) => (asset ? s.transcripts[asset.id]?.words : undefined));
  const corrections = useCorrections();
  return useMemo(() => (asset && words ? correctedWords(corrections, asset.id, words).map((w) => ({ ...w, assetId: asset.id })) : null), [asset?.id, words, corrections]);
}

const RANK: Record<Sort, (a: ClipCandidate, b: ClipCandidate) => number> = {
  score: (a, b) => b.score - a.score || a.start - b.start,
  time: (a, b) => a.start - b.start,
  length: (a, b) => a.end - a.start - (b.end - b.start),
};

export const SHOWS: Record<Show, (c: ClipCandidate) => boolean> = {
  open: (c) => c.status !== 'rejected',
  kept: (c) => c.status === 'kept' || c.status === 'made',
  rejected: (c) => c.status === 'rejected',
};

/** The moments on the list, in the order they are shown. */
export function listed(candidates: ClipCandidate[], assetId: string | undefined, show: Show, sort: Sort): ClipCandidate[] {
  return candidates.filter((c) => c.assetId === assetId && SHOWS[show](c)).sort(RANK[sort]);
}
