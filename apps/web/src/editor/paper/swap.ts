/** What could be said in the place of a line that is on the timeline, and how long that takes. */
import { camerasBeside, clipEnd, exactFps, findClip, heardOnce, isPictured, mayTalk, piecesOf, saidBy, timelineWords, withoutCameras, withPartners, type Asset, type Project, type Sequence, type Take, type Transcripts } from '@cutroom/core';
import { byName } from '../panels/media/listing';
import type { Stretch } from './Fix';

export interface SaidNow {
  assetId: string;
  /** The numbers of its words in the transcript. */
  words: ReadonlySet<number>;
  text: string;
  /** On the timeline. */
  seconds: number;
  speed: number;
  /** Whether somebody is seen saying it, on the clip itself or on the picture that is linked to it. */
  seen: boolean;
}

/** What is heard in clips now. Null when nobody is. */
export function saidNow(project: Project, seq: Sequence, transcripts: Transcripts, clipIds: readonly string[]): SaidNow | null {
  const clips = saidBy(project, seq, clipIds).map(({ clip }) => clip);
  const [first, last] = [clips[0], clips.at(-1)];
  if (!first || !last) return null;
  const ids = new Set(clips.map((c) => c.id));
  const words = timelineWords(project, seq, transcripts).filter((w) => ids.has(w.clipId));
  const seen = [...withPartners(seq, clipIds, false)].some((id) => findClip(seq, id)?.clip.kind === 'video');
  return { assetId: first.assetId!, words: new Set(words.map((w) => w.index)), text: words.map((w) => w.text.trim()).join(' '), seconds: (clipEnd(last) - first.start) / exactFps(seq.fps), speed: first.speed, seen };
}

/** Whether somebody may be speaking in one of these clips. */
export const isSpoken = (project: Project, seq: Sequence, clipIds: readonly string[]): boolean => saidBy(project, seq, clipIds).some(({ clip }) => mayTalk(project.assets[clip.assetId!]!));

/**
 * Recordings to choose from. Those in the folder of the one that is heard now come first, because they are its other takes. A voice that nobody filmed
 * cannot be seen saying a line, so `unseen` names those that are left out for that.
 */
export function otherTakes(project: Pick<Project, 'assets' | 'together'>, { assetId, seen }: Pick<SaidNow, 'assetId' | 'seen'>): { read: Asset[]; unread: Asset[]; unseen: Asset[] } {
  const { assets } = project;
  const home = assets[assetId]?.binId;
  const isFar = (a: Asset) => Number(a.binId !== home);
  const all = withoutCameras(project, heardOnce(assets, Object.values(assets).filter(mayTalk)), (id) => Boolean(assets[id]?.hasTranscript));
  const fits = (a: Asset): boolean => !seen || isPictured(a) || camerasBeside(project, a.id).length > 0;
  const talks = all.filter(fits);
  return {
    unseen: all.filter((a) => !fits(a) && !isFar(a)).sort(byName),
    read: talks.filter((a) => a.hasTranscript).sort((a, b) => isFar(a) - isFar(b) || byName(a, b)),
    unread: talks.filter((a) => !a.hasTranscript && !isFar(a)).sort(byName),
  };
}

export const stretchOf = (line: Take): Stretch => ({ assetId: line.assetId, from: line.words[0]!.index, to: line.words.at(-1)!.index });

/** Everything from one choice to another in the same recording, or only the second one. */
export const stretchTo = (from: Stretch | null, to: Stretch): Stretch =>
  (from?.assetId === to.assetId ? { assetId: to.assetId, from: Math.min(from.from, to.from), to: Math.max(from.to, to.to) } : to);

/** Seconds that a stretch of a recording takes on the timeline, with the breath before and after it. */
export function lastsFor(project: Project, transcripts: Transcripts, { assetId, from, to }: Stretch, speed: number): number {
  const words = transcripts[assetId]?.words ?? [];
  const [first, last] = [words[from], words[to]];
  if (!first || !last) return 0;
  return piecesOf(project, transcripts, [{ id: assetId, assetId, start: first.start, end: last.end }], { maxPause: null, stumbles: false }).reduce((sum, p) => sum + p.end - p.start, 0) / speed;
}

/** How much longer or shorter something takes than before, in words. */
export function longerBy(seconds: number, before: number): string {
  const by = Math.round((seconds - before) * 10) / 10;
  return by ? `${Math.abs(by).toFixed(1)} s ${by > 0 ? 'longer' : 'shorter'}` : 'as long as before';
}
