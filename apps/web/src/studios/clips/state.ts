/** What this studio shows, and the one search that can be running. None of it belongs to the project. */
import { correctedWords, ENOUGH_ON_CUT, isBacking, saidFor, saidLines, saidOnCut, sentences, shareOn, type Asset, type ClipCandidate, type ClipWorkspace, type Project, type TranscriptWord } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import type { SpokenWord } from '../../editor/panels/transcript/text';
import { loadPeaks, usePeaks } from '../../lib/media';
import { getProject, run, useProject, useProjectStore } from '../../state/project';
import { cutNow, useCutOf } from './cuts';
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

/** Long recordings, and sound-only ones: a podcast without a picture still makes clips. The music under a video does not. */
export const canClip = (asset: Asset): boolean => (asset.kind === 'video' || asset.kind === 'audio') && asset.hasAudio && !isBacking(asset);

/** The recording being worked on: the one that was picked, else that of a finished cut, else the longest one there is. */
export function sourceOf(project: Pick<Project, 'clip' | 'assets' | 'sequences'>): Asset | undefined {
  const { clip, assets } = project;
  const picked = clip.sourceAssetId ? assets[clip.sourceAssetId] : undefined;
  return picked ?? assets[cutNow(project)?.assetId ?? ''] ?? Object.values(assets).filter(canClip).sort((a, b) => b.duration - a.duration)[0];
}
export const useSource = (): Asset | undefined => useProject(sourceOf);

/** The recording as numbered lines, or what is left of it on the cut that clips are taken from. Loudness is left out when the waveform cannot be read. */
export async function readLines(assetId: string): Promise<Line[]> {
  const project = getProject();
  const { transcripts } = useProjectStore.getState();
  const waveform = project.assets[assetId]?.files.peaks;
  const peaks = waveform ? await loadPeaks(waveform).catch(() => null) : null;
  if (cutNow(project)?.assetId !== assetId) return transcripts[assetId] ? linesOf(project, transcripts[assetId], peaks) : [];
  const said = saidFor(project, assetId, transcripts);
  return said ? saidLines(sentences([...said.words]), said.reactions, loudnessFor(assetId, said.words) ? peaks : null) : [];
}

/** How loud a line is can be told from the recording it was said into, and not from one that heard it from afar. */
const loudnessFor = (assetId: string, words: readonly TranscriptWord[]): boolean => (words as SpokenWord[]).every((w) => w.assetId === assetId);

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
  const words = useSpoken(asset);
  const cut = useCutOf(asset);
  const peaks = usePeaks(asset);
  return useMemo(() => {
    if (!asset || !said || !words) return null;
    const reactions = cut ? said.reactions?.filter((r) => shareOn(cut.played, r) >= ENOUGH_ON_CUT) : said.reactions;
    return saidLines(sentences(words), reactions, loudnessFor(asset.id, words) ? peaks : null);
  }, [asset?.id, said, words, cut, peaks]);
}

/** What is said in the recording, as corrected in this project, or what is left of it on the cut that clips are taken from. Null while it has no transcript. */
export function useSpoken(asset: Asset | undefined): SpokenWord[] | null {
  const transcripts = useProjectStore((s) => s.transcripts);
  const said = asset && transcripts[asset.id]?.words;
  const corrections = useCorrections();
  const assets = useProject((p) => p.assets);
  const cut = useCutOf(asset);
  // Only with a cut do other files matter: everybody can have a microphone of their own there.
  return useMemo(() => {
    if (!asset || !said) return null;
    return cut ? saidOnCut({ ...corrections, assets }, cut, transcripts) : correctedWords(corrections, asset.id, said).map((w) => ({ ...w, assetId: asset.id }));
  }, [asset?.id, said, corrections, cut, cut && transcripts]);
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
