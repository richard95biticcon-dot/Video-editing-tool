/** A finished cut of the recording, such as an episode with several cameras. While clips are taken from one, the studio reads, plays and shows what is on it. */
import { audibleClips, clipEnd, cutInUse, ENOUGH_ON_CUT, exactFps, heardOn, mergeRanges, momentShows, shareOn, shotsOn, subtractRanges, type Asset, type ClipCandidate, type Cut, type CutShot, type Project, type Range, type Shown } from '@cutroom/core';
import { useMemo } from 'react';
import { lastAtOrBelow } from '../../editor/panels/transcript/text';
import { useProject } from '../../state/project';
import { rangesOf } from './moments';

export interface CutView extends Cut {
  /** What it plays of the recording, in seconds of that. */
  played: Range[];
  /** The same for the ear: a pause that was cut out is played on, because the jump over it would take about as long. */
  toPlay: Range[];
  /** What it shows meanwhile. */
  shots: CutShot[];
  /** Recordings that are heard where this one is not, such as the second half of a long talk. Moments are looked for in one of them at a time. */
  others: string[];
}

/** Seconds that are too short to jump over while something plays, and that somebody has to be heard for while the recording is not on. */
const [SHORT, PART] = [1, 30];

function othersOn(assets: Project['assets'], { seq, assetId }: Cut): string[] {
  const heard = audibleClips({ assets }, seq);
  const times = (id: string): Range[] => mergeRanges(heard.filter(({ asset }) => asset.id === id).map(({ clip }) => ({ start: clip.start, end: clipEnd(clip) })));
  const covered = times(assetId);
  const left = (id: string): number => subtractRanges(times(id), covered).reduce((sum, r) => sum + r.end - r.start, 0) / exactFps(seq.fps);
  return [...new Set(heard.map(({ asset }) => asset.id))].filter((id) => id !== assetId && left(id) >= PART);
}

function viewOf(assets: Project['assets'], cut: Cut): CutView {
  const played = heardOn({ assets }, cut.seq).find((h) => h.assetId === cut.assetId)!.ranges;
  return { ...cut, played, toPlay: mergeRanges(played, SHORT), shots: shotsOn({ assets }, cut), others: othersOn(assets, cut) };
}

/** Worked out once for each state of the project, because many parts of the studio ask on every change of it. */
let last: { of: unknown[]; cut: CutView | null } | undefined;

export function cutNow({ assets, sequences, clip }: Pick<Project, 'assets' | 'sequences' | 'clip'>): CutView | null {
  const of = [assets, sequences, clip.fromCut, clip.sourceAssetId];
  if (last && of.every((v, i) => v === last!.of[i])) return last.cut;
  const cut = cutInUse({ assets, sequences, clip });
  last = { of, cut: cut && viewOf(assets, cut) };
  return last.cut;
}

export interface Used {
  films: Shown[];
  sounds: string[];
  /** Moments whose clip has nothing to look at but what the recipe puts there. */
  bare: number;
}

/** What the clips of these moments show and let hear: the recording itself, or what is on the finished cut they are taken from. */
export function usedBy(project: Pick<Project, 'assets' | 'sequences' | 'clip'>, moments: readonly ClipCandidate[]): Used {
  const cut = cutNow(project);
  const each = moments.map((m) => momentShows(project, m, cut));
  const films = new Map<string, Range[]>();
  for (const { assetId, ranges } of each.flatMap((u) => u.films)) films.set(assetId, [...(films.get(assetId) ?? []), ...ranges]);
  return { films: [...films].map(([assetId, ranges]) => ({ assetId, ranges })), sounds: [...new Set(each.flatMap((u) => u.sounds))], bare: each.filter((u) => u.bare).length };
}

export const useCut = (): CutView | null => useProject(cutNow);
/** The same while this is its recording. */
export function useCutOf(asset: Asset | undefined): CutView | null {
  const cut = useCut();
  return cut && cut.assetId === asset?.id ? cut : null;
}

/** What a cut shows at a second of the recording. A player that was sent to the start of a shot says that it is a millionth before it. */
export function shotAt(shots: readonly CutShot[], seconds: number): CutShot | undefined {
  const shot = shots[lastAtOrBelow(shots, seconds + 1e-3, (s) => s.start)];
  return shot && seconds < shot.end ? shot : undefined;
}
export const secondOf = (shot: CutShot, seconds: number): number => shot.at + (seconds - shot.start) * shot.rate;

/** The picture that goes with a second of the recording: a camera of the cut, or the recording itself. */
export function usePictureAt(asset: Asset): (seconds: number) => { asset: Asset; at: number } {
  const cut = useCutOf(asset);
  const assets = useProject((p) => p.assets);
  return useMemo(() => (seconds) => {
    const shot = cut && shotAt(cut.shots, seconds);
    const film = shot && assets[shot.assetId];
    return film ? { asset: film, at: secondOf(shot, seconds) } : { asset, at: seconds };
  }, [cut, assets, asset]);
}

/** What is played of a moment: without what was cut out. One that is mostly gone there is played as it was recorded, and its clip is made that way. */
export function playedOf(moment: ClipCandidate, cut: CutView | null): Range[] {
  const ranges = rangesOf(moment);
  if (!cut || shareOn(cut.played, moment) < ENOUGH_ON_CUT) return ranges;
  return ranges.flatMap((r) => cut.toPlay.flatMap((p) => {
    const part = { start: Math.max(r.start, p.start), end: Math.min(r.end, p.end) };
    return part.end - part.start > 0.05 ? [part] : [];
  }));
}

export const secondsIn = (ranges: readonly Range[]): number => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

/** Seconds of a recording in which moments are looked for. */
export const secondsToRead = ({ id, duration }: Asset, cut: CutView | null): number => (cut?.assetId === id ? secondsIn(cut.played) : duration);

/** The last seconds of what is played. */
export function endOf(ranges: readonly Range[], seconds: number): Range[] {
  let left = seconds;
  const end: Range[] = [];
  for (const r of [...ranges].reverse()) {
    if (left <= 0) break;
    end.unshift({ start: Math.max(r.start, r.end - left), end: r.end });
    left -= r.end - r.start;
  }
  return end;
}

/** Seconds of a moment that were cut out, and whether it is mostly gone. Null where nothing worth a word is missing. */
export function goneOf(moment: ClipCandidate, cut: CutView | null): { seconds: number; mostly: boolean } | null {
  if (!cut) return null;
  const share = shareOn(cut.toPlay, moment);
  const seconds = (1 - share) * (moment.end - moment.start);
  return seconds < SHORT ? null : { seconds, mostly: shareOn(cut.played, moment) < ENOUGH_ON_CUT };
}
