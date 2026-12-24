/**
 * Clips out of a finished cut. Moments are marked in a recording, by what is said there. Where somebody has cut that recording on a timeline already, with
 * several cameras, titles and without the pauses, the clip of a moment is taken from there: it looks like the video it is from, and what was cut out stays out.
 */
import type { Transcripts } from './commands/define';
import { visibleTracks } from './evaluate';
import { clipSource, momentRanges, withRoom } from './faces';
import { shotStarts, SLIP } from './glimpses';
import { fromMoment } from './safe';
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sequenceDuration, sourceTimeAt } from './timeline';
import { audibleClips, lineFrom, lineOf, mergeRanges, subtractRanges, timelineWords, type Range, type TimelineWord } from './transcripts';
import type { Clip, ClipCandidate, Project, Sequence, TranscriptWord } from './types';
import { firstAbove } from './util';

/** Seconds of a recording that a timeline has to play before clips can be cut from it. */
const LEAST = 60;
/** Seconds. What lies between two parts of a moment on the cut belongs to it, such as a laugh that was put in. An advert does not. */
const BETWEEN = 3;
/** This much of a moment has to be on the cut. Of one that was mostly cut out, only a torn piece would be left. */
export const ENOUGH = 0.5;

export interface Cut {
  seq: Sequence;
  /** The recording whose words lead to the moments: the one that is heard most on it, or another one on it that was chosen. */
  assetId: string;
}

const length = (ranges: readonly Range[]): number => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

/** What is played of each recording on a timeline, in seconds of the recording. The one that is heard most comes first. */
export function heardOn(project: Pick<Project, 'assets'>, seq: Sequence): { assetId: string; ranges: Range[] }[] {
  const parts = new Map<string, Range[]>();
  for (const { clip, asset } of audibleClips(project, seq)) {
    if (!parts.has(asset.id)) parts.set(asset.id, []);
    parts.get(asset.id)!.push(clipSource(clip, seq.fps));
  }
  return [...parts].map(([assetId, ranges]) => ({ assetId, ranges: mergeRanges(ranges) })).sort((a, b) => length(b.ranges) - length(a.ranges));
}

/** The files and scenes that are the story on a timeline, not laid over it. */
const pictures = ({ tracks }: Sequence): Set<string> =>
  new Set(tracks.filter((t) => t.role === 'main' && !t.hidden).flatMap((t) => t.clips.flatMap((c) => (c.enabled ? (c.sequenceId ?? (c.kind === 'audio' ? [] : (c.assetId ?? []))) : []))));

/** The timelines that clips can be cut from, the longest first. No ad is one, and no clip. */
export function cutsOf(project: Pick<Project, 'assets' | 'sequences' | 'clip'>): Cut[] {
  return Object.values(project.sequences).flatMap((seq) => {
    if (seq.scene || seq.variant || seq.built?.clip || fromMoment(project, seq)) return [];
    const [most] = heardOn(project, seq);
    return most && length(most.ranges) >= LEAST ? [{ seq, assetId: most.assetId }] : [];
  }).sort((a, b) => sequenceDuration(b.seq) / exactFps(b.seq.fps) - sequenceDuration(a.seq) / exactFps(a.seq.fps) || a.seq.createdAt - b.seq.createdAt);
}

/**
 * The cut that clips are taken from, or null for the recording itself. As long as nobody has chosen, it is one that shows more than the recording does:
 * several cameras, or any picture at all to a sound that was recorded by itself.
 */
export function cutInUse(project: Pick<Project, 'assets' | 'sequences' | 'clip'>): Cut | null {
  const { fromCut, sourceAssetId } = project.clip;
  if (fromCut === null) return null;
  const cuts = cutsOf(project);
  const chosen = cuts.find((c) => c.seq.id === fromCut);
  if (chosen) return sourceAssetId && heardOn(project, chosen.seq).some((h) => h.assetId === sourceAssetId) ? { ...chosen, assetId: sourceAssetId } : chosen;
  return cuts.find(({ seq, assetId }) => {
    const [shown, alone] = [pictures(seq).size, project.assets[assetId]!.kind === 'audio'];
    return sourceAssetId ? assetId === sourceAssetId && alone && shown > 0 : shown > (alone ? 0 : 1);
  }) ?? null;
}

/** Where a stretch of a recording is played on a timeline, in seconds there, and how much of it. What is heard twice, such as in a teaser before an episode, counts where the most of it is. */
function placesOn(project: Pick<Project, 'assets'>, seq: Sequence, assetId: string, { start, end }: Range): { places: Range[]; seconds: number } {
  const rate = exactFps(seq.fps);
  const found = audibleClips(project, seq).flatMap(({ clip }) => {
    const shown = clipSource(clip, seq.fps);
    const from = { start: Math.max(start, shown.start), end: Math.min(end, shown.end) };
    if (clip.assetId !== assetId || from.end - from.start <= SLIP) return [];
    return [{ from, at: { start: positionOfSourceTime(clip, from.start, seq.fps) / rate, end: positionOfSourceTime(clip, from.end, seq.fps) / rate } }];
  });
  const stretches = mergeRanges(found.map((f) => f.at), BETWEEN).map((at) => ({ at, from: mergeRanges(found.filter((f) => f.at.start < at.end && f.at.end > at.start).map((f) => f.from)) }));
  const taken: Range[] = [];
  const places = stretches.sort((a, b) => length(b.from) - length(a.from)).flatMap(({ at, from }) => {
    if (length(subtractRanges(from, taken)) < length(from) / 2) return [];
    taken.push(...from);
    return [at];
  });
  return { places: places.sort((a, b) => a.start - b.start), seconds: length(mergeRanges(taken)) };
}

/** Of a stretch of a recording, from 0 to 1, what a cut still plays. `played` is what `heardOn` says about that recording. */
export function shareOn(played: readonly Range[], { start, end }: Range): number {
  const gone = length(subtractRanges([{ start, end }], [...played]));
  return end > start ? 1 - gone / (end - start) : 0;
}

type Speech = Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices'>;
/** A word on a cut, in the seconds of the recording that leads to the moments. */
export type CutWord = TranscriptWord & Pick<TimelineWord, 'assetId' | 'index'>;

/** What was worked out last: while somebody drags the edge of a moment, every step asks for the same words. */
let last: { of: readonly unknown[]; said: CutWord[] } | null = null;

/**
 * What everybody says on a cut, in the seconds of its recording: without what was cut out, and with those who had a microphone of their own. What is said
 * while that recording is not on, such as an advert that was put in, has no place in it.
 */
export function saidOnCut(project: Speech, { seq, assetId }: Cut, transcripts: Transcripts): CutWord[] {
  const of = [project.assets, project.fixes, project.brand, project.people, project.voices, seq, assetId, transcripts];
  if (last?.of.every((v, i) => v === of[i])) return last.said;
  last = { of, said: readCut(project, seq, assetId, transcripts) };
  return last.said;
}

function readCut(project: Speech, seq: Sequence, assetId: string, transcripts: Transcripts): CutWord[] {
  const rate = exactFps(seq.fps);
  const lead = audibleClips(project, seq).filter(({ clip }) => clip.assetId === assetId).map(({ clip }) => clip).sort((a, b) => a.start - b.start);
  const ends = lead.map((clip) => clipEnd(clip) / rate);
  const seen = new Set<string>();
  return timelineWords(project, seq, transcripts).flatMap(({ clipId: _, ...word }) => {
    const clip = lead[firstAbove(ends, (word.start + word.end) / 2)];
    const ref = `${word.assetId}:${word.index}`;
    // What is played twice, such as a teaser before an episode, is said once.
    if (!clip || clip.start / rate > (word.start + word.end) / 2 || seen.has(ref)) return [];
    seen.add(ref);
    const at = (seconds: number) => sourceTimeAt(clip, seconds * rate - clip.start - 0.5, seq.fps);
    return [{ ...word, start: at(word.start), end: at(word.end) }];
  }).sort((a, b) => a.start - b.start);
}

/** What moments in a recording are measured by. */
export interface Spoken {
  words: readonly TranscriptWord[];
  reactions: readonly Range[];
  /** What is said from a second on to the end of that sentence, as corrected. */
  line(at: number): string;
}

/** What is said in a recording, or what is left of it on the cut that clips are taken from. Undefined while nobody has listened to it. */
export function saidFor(project: Speech & Pick<Project, 'sequences' | 'clip'>, assetId: string, transcripts: Transcripts): Spoken | undefined {
  const whole = transcripts[assetId];
  const cut = cutInUse(project);
  if (cut?.assetId !== assetId) return whole && { words: whole.words, reactions: whole.reactions ?? [], line: (at) => lineFrom(project, whole, at) };
  const words = saidOnCut(project, cut, transcripts);
  if (!words.length) return undefined;
  const played = heardOn(project, cut.seq).find((h) => h.assetId === assetId)!.ranges;
  return { words, reactions: (whole?.reactions ?? []).filter((r) => shareOn(played, r) >= ENOUGH), line: (at) => lineOf(words, at) };
}

type Moment = Pick<ClipCandidate, 'assetId' | 'start' | 'end' | 'opening'>;

/** The stretches of a cut that make the clip of a moment: those of the teaser first, then those of the moment, with a little room around the words. Null when most of it is not there. */
export function momentOn(project: Pick<Project, 'assets'>, seq: Sequence, { assetId, start, end, opening }: Moment): Range[][] | null {
  const { places, seconds } = placesOn(project, seq, assetId, { start, end });
  if (seconds < (end - start) * ENOUGH) return null;
  const shots = shotStarts(project, seq).map((frame) => frame / exactFps(seq.fps));
  const teaser = opening ? placesOn(project, seq, assetId, opening) : null;
  return [
    ...(opening && teaser!.seconds >= (opening.end - opening.start) * ENOUGH ? [teaser!.places.map((r) => withRoom(r, 0.04, 0.1, shots))] : []),
    places.map((r) => withRoom(r, 0.06, 0.18, shots)),
  ].map((ranges) => ranges.map((r) => ({ start: Math.max(0, r.start), end: r.end })));
}

const isPicture = (clip: Clip): clip is Clip & { assetId: string } => (clip.kind === 'video' || clip.kind === 'image') && clip.enabled && !!clip.assetId;
/** What is seen on a timeline while somebody talks, without what is laid over it. */
const mainPictures = (seq: Sequence) => visibleTracks(seq).filter((t) => t.role === 'main').flatMap((t) => t.clips.filter(isPicture));

/** What a cut shows during a stretch of the recording that is heard on it. */
export interface CutShot extends Range {
  /** The film or the picture, and the second of it that belongs to `start`. */
  assetId: string;
  at: number;
  /** Seconds of the film for each second of the recording. */
  rate: number;
}

/** The pictures of a cut in the seconds of its recording, so that they can be shown while the recording itself plays. */
export function shotsOn(project: Pick<Project, 'assets'>, { seq, assetId }: Cut): CutShot[] {
  const pictures = mainPictures(seq);
  const ends = pictures.map(clipEnd);
  return audibleClips(project, seq).flatMap(({ clip }) => {
    const shots: CutShot[] = [];
    if (clip.assetId !== assetId || clip.reversed) return shots;
    for (let i = firstAbove(ends, clip.start); i < pictures.length && pictures[i]!.start < clipEnd(clip); i++) {
      const shot = pictures[i]!;
      const [from, to] = [Math.max(clip.start, shot.start), Math.min(clipEnd(clip), ends[i]!)];
      const [start, end] = [sourceTimeAt(clip, from - clip.start, seq.fps), sourceTimeAt(clip, to - clip.start, seq.fps)];
      const at = sourceTimeAt(shot, from - shot.start, seq.fps);
      if (end > start) shots.push({ start, end, assetId: shot.assetId, at, rate: (sourceTimeAt(shot, to - shot.start, seq.fps) - at) / (end - start) });
    }
    return shots;
  }).sort((a, b) => a.start - b.start);
}

export interface Shown {
  assetId: string;
  /** Seconds of the file. */
  ranges: Range[];
}

/** The films that the clip of a moment shows, and the recordings that are heard in it. `bare`: there is nothing to look at but what the recipe puts there. */
export function momentShows(project: Pick<Project, 'assets' | 'sequences' | 'clip'>, moment: Moment, cut: Cut | null = cutInUse(project)): { films: Shown[]; sounds: string[]; bare: boolean } {
  const seq = cut?.seq;
  const rate = seq ? exactFps(seq.fps) : 1;
  const places = seq && momentOn(project, seq, moment)?.flat().map((r) => ({ start: r.start * rate, end: r.end * rate }));
  if (!places) {
    const film = project.assets[moment.assetId]?.kind === 'video';
    return { films: film ? [{ assetId: moment.assetId, ranges: momentRanges(moment) }] : [], sounds: [moment.assetId], bare: !film };
  }
  const films = new Map<string, Range[]>();
  for (const clip of visibleTracks(seq).flatMap((t) => t.clips)) {
    if (clip.kind !== 'video' || !clip.enabled || !clip.assetId) continue;
    const parts = places.flatMap((r) => {
      const [from, to] = [Math.max(clip.start, r.start), Math.min(clipEnd(clip), r.end)];
      if (from >= to) return [];
      const [a, b] = [sourceTimeAt(clip, from - clip.start, seq.fps), sourceTimeAt(clip, to - clip.start, seq.fps)];
      return [{ start: Math.min(a, b), end: Math.max(a, b) }];
    });
    if (parts.length) films.set(clip.assetId, mergeRanges([...(films.get(clip.assetId) ?? []), ...parts]));
  }
  const within = (clip: Clip) => places.some((r) => clip.start < r.end && clipEnd(clip) > r.start);
  const sounds = new Set(audibleClips(project, seq).filter(({ clip }) => within(clip)).map(({ asset }) => asset.id));
  return { films: [...films].map(([assetId, ranges]) => ({ assetId, ranges })), sounds: [...sounds], bare: !mainPictures(seq).some(within) };
}
