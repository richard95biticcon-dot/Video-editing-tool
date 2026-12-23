/** What this studio shows, and the one search that can be running. None of it belongs to the project. */
import { correctedWords, type Asset, type ClipCandidate, type ClipWorkspace, type Project } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import type { SpokenWord } from '../../editor/panels/transcript/text';
import { loadPeaks, usePeaks } from '../../lib/media';
import { getProject, run, useProject, useProjectStore } from '../../state/project';
import { linesOf, type Line } from './moments';

export type Step = ClipWorkspace['step'];
export type Show = 'open' | 'kept' | 'rejected';
export type Sort = 'score' | 'time' | 'length';
export type Tab = 'look' | 'words' | 'post' | 'check';

interface ClipsView {
  /** The moment being looked at. */
  chosen: string | null;
  show: Show;
  sort: Sort;
  /** A heading of the step Style that somebody searched for, until it is in view. */
  part: string | null;
  /** What is open beside a finished clip. It stays for the next clip, so that one can go through all of them. */
  tab: Tab;
}
export const useClips = create<ClipsView>(() => ({ chosen: null, show: 'open', sort: 'score', part: null, tab: 'look' }));
export const setClips = useClips.setState;

export const goTo = (step: Step): void => void (getProject().clip.step !== step && run('set_clip_settings', { step }));

/** Opens the step Style at one of its headings. */
export function showStyle(part: string): void {
  setClips({ part });
  goTo('style');
}

/** Opens the finished clip that is open with this beside it. */
export function showTab(tab: Tab): void {
  setClips({ tab });
  goTo('review');
}

/** Long recordings, and sound-only ones: a podcast without a picture still makes clips. */
export const canClip = (asset: Asset): boolean => (asset.kind === 'video' || asset.kind === 'audio') && asset.hasAudio;

/** The recording being worked on: the one that was picked, else the longest one there is. */
export function sourceOf({ clip, assets }: Pick<Project, 'clip' | 'assets'>): Asset | undefined {
  const picked = clip.sourceAssetId ? assets[clip.sourceAssetId] : undefined;
  return picked ?? Object.values(assets).filter(canClip).sort((a, b) => b.duration - a.duration)[0];
}
export const useSource = (): Asset | undefined => useProject(sourceOf);

/** The recording as numbered lines. Loudness is left out when the waveform cannot be read. */
export async function readLines(assetId: string): Promise<Line[]> {
  const project = getProject();
  const said = useProjectStore.getState().transcripts[assetId];
  const waveform = project.assets[assetId]?.files.peaks;
  return said ? linesOf(project, said, waveform ? await loadPeaks(waveform).catch(() => null) : null) : [];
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
  const said = useProjectStore((s) => (asset ? s.transcripts[asset.id] : undefined));
  const corrections = useCorrections();
  const peaks = usePeaks(asset);
  return useMemo(() => (said ? linesOf(corrections, said, peaks) : null), [said, corrections, peaks]);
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
