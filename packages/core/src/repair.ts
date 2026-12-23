/**
 * Words that are spoken anew: what has to be said so that it does not sound cut in, the hole the old words leave behind, and
 * how the new ones are made to fit into it. Pictures that are filmed anew: from which one to which, and how fast they then play.
 */
import { exactFps } from './time';
import { clampSpeed, clipEnd, findClip, fitExtras, positionOfSourceTime, sourceTimeAt } from './timeline';
import { sentences, type Range, type TimelineWord } from './transcripts';
import type { Asset, Clip, Sequence, TranscriptWord } from './types';

/** Positions in a list of words, both included. */
export interface Span {
  from: number;
  to: number;
}

/** Seconds of silence in which one voice can stop and another begin without a seam. */
const PAUSE = 0.18;
/** The most of the pause beside the old words that goes silent with them. */
const REACH = 0.25;
/** Left free before the next word, so that the new words do not run into it. */
const BREATH = 0.12;
/** How far the new words may go on into the next shot, as long as nobody speaks there. */
const RUN_ON = 1;
/** A pause that got longer by less than this does not have to be closed. */
const NOTICED = 0.35;
/** How much faster a voice can speak before it sounds hurried. */
export const HURRY = 1.1;

/** A word by its clip, its file and its number there. */
export interface WordRef {
  clipId: string;
  assetId: string;
  word: number;
}

/** Where a word is by now, -1 when it is gone. Its clip may have been cut in the meantime, so it is looked for in the others as well. */
export function positionOf(words: readonly TimelineWord[], { clipId, assetId, word }: WordRef): number {
  const same = (w: TimelineWord): boolean => w.assetId === assetId && w.index === word;
  const exact = words.findIndex((w) => same(w) && w.clipId === clipId);
  return exact < 0 ? words.findIndex(same) : exact;
}

/** The sentences these words belong to, from the first word to the last. */
export function sentenceAround(words: readonly TranscriptWord[], { from, to }: Span): Span {
  const around = { from, to };
  let first = 0;
  for (const sentence of sentences([...words])) {
    const last = first + sentence.words.length - 1;
    if (first <= from && from <= last) around.from = first;
    if (first <= to && to <= last) around.to = last;
    first = last + 1;
  }
  return around;
}

/** Whether somebody goes on talking right before or right after these words, so that they would sound cut in when spoken alone. */
export function runsOn(words: readonly TranscriptWord[], { from, to }: Span): boolean {
  const sentence = sentenceAround(words, { from, to });
  const joined = (a: number, b: number): boolean => words[b]!.start - words[a]!.end < PAUSE;
  return (from > sentence.from && joined(from - 1, from)) || (to < sentence.to && joined(to, to + 1));
}

export interface Anew extends Span {
  /** Everything that is spoken, the words around the new ones included. */
  text: string;
}

const ENDING = /[.,!?…:;]+["”’)]*$/;

/** What to say so that `typed` takes the place of these words: that alone, or the whole sentence with it. */
export function spokenAnew(words: readonly TranscriptWord[], span: Span, typed: string, whole = runsOn(words, span)): Anew {
  const { from, to } = whole ? sentenceAround(words, span) : span;
  const said = (start: number, end: number): string[] => words.slice(start, end).map((w) => w.text.trim());
  const fresh = typed.trim().replace(/\s+/g, ' ');
  // Without its full stop a voice would leave the sentence hanging in the air.
  const ending = ENDING.test(fresh) ? '' : (ENDING.exec(words[span.to]!.text.trim())?.[0] ?? '');
  return { from, to, text: [...said(from, span.from), fresh + ending, ...said(span.to + 1, to + 1)].join(' ') };
}

/** Timeline seconds. */
export interface Hole {
  /** Between these the old words are not heard any more. */
  start: number;
  end: number;
  /** From the first of the old words to the end of the last. */
  at: number;
  until: number;
  /** When the new words have to be over so that nothing has to move: within the shot, and when they may go on into the next one. */
  latest: number;
  farthest: number;
}

/** The hole that old words leave. `shot` is the part of the timeline their recording is seen or heard in without a break. */
export function holeFor(words: readonly TimelineWord[], { from, to }: Span, shot: Range): Hole {
  const at = words[from]!.start;
  const until = Math.max(...words.slice(from, to + 1).map((w) => w.end));
  const before = Math.max(shot.start, Math.min(at, words[from - 1]?.end ?? 0));
  const next = Math.max(until, words[to + 1]?.start ?? Infinity);
  const latest = Math.max(until, Math.min(shot.end, next - BREATH));
  return {
    start: at - Math.min((at - before) / 2, REACH),
    end: until + Math.min((Math.min(shot.end, next) - until) / 2, REACH),
    at, until, latest,
    farthest: Math.max(latest, Math.min(shot.end + RUN_ON, next - BREATH)),
  };
}

export interface Fitted {
  /** Playback speed of the new words. */
  speed: number;
  /** Seconds the timeline has to get longer for them, or shorter when negative. */
  by: number;
}

/**
 * Fits words that take `seconds` to say into a hole: as they are, a little faster, and when that is not enough the timeline makes
 * room. `free` tells whether they may go on into the next shot.
 */
export function fitWords(seconds: number, { at, until, latest, farthest }: Hole, free: boolean): Fitted {
  const spare = until - at - seconds;
  if (spare > NOTICED) return { speed: 1, by: -spare };
  const speed = Math.max(1, seconds / ((free ? farthest : latest) - at));
  return speed <= HURRY ? { speed, by: 0 } : { speed: HURRY, by: seconds / HURRY - (latest - at) };
}

/** The part of a spoken file from the first sound to the last, without the silence that services leave around it. */
export function spokenPart({ duration, silences }: Pick<Asset, 'duration' | 'silences'>, words: readonly TranscriptWord[] = []): Range {
  // What was measured is right to the hundredth. The times of the words are often a guess.
  const lead = silences ? (silences.find(([from, to]) => from < 0.05 && to < duration)?.[1] ?? 0) : (words[0]?.start ?? 0);
  const tail = silences ? (silences.find(([from, to]) => to > duration - 0.05 && from > lead)?.[0] ?? duration) : (words.at(-1)?.end ?? duration);
  return tail > lead ? { start: Math.max(0, lead - 0.03), end: Math.min(duration, tail + 0.08) } : { start: 0, end: duration };
}

/** Shorter pieces of silence say nothing about a room. */
const QUIET = 0.4;

/** The longest stretch of a recording in which nobody speaks: what the room itself sounds like. Null when there is hardly any. */
export function quietStretch({ duration, silences }: Pick<Asset, 'duration' | 'silences'>, words: readonly TranscriptWord[]): Range | null {
  const gaps: Range[] = [];
  // At its very beginning and end somebody still handles the camera.
  let from = 0.3;
  for (const { start, end } of [...words, { start: duration - 0.2, end: duration }]) {
    if (start - 0.1 - from >= QUIET) gaps.push({ start: from, end: start - 0.1 });
    from = Math.max(from, end + 0.15);
  }
  const still = silences?.filter(([start, end]) => end - start >= QUIET);
  const quiet = still ? gaps.flatMap((gap) => still.map(([start, end]) => ({ start: Math.max(gap.start, start), end: Math.min(gap.end, end) }))) : gaps;
  return quiet.reduce<Range | null>((best, next) => (next.end - next.start >= (best ? best.end - best.start : QUIET) ? next : best), null);
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

/** The bad part of a clip, by the pictures at its two ends, so that it is found again after the clip was moved, trimmed or cut. Seconds in the file. */
export interface Flaw {
  clipId: string;
  from: number;
  /** The first picture behind it. */
  to: number;
}

/** Between two frames of the timeline. */
export const flawIn = (clip: Clip, from: number, to: number, fps: number): Flaw => ({ clipId: clip.id, from: sourceTimeAt(clip, from - clip.start, fps), to: sourceTimeAt(clip, to - clip.start, fps) });

/** The frames of the timeline it takes up now, held to its clip. A speed ramp is searched, which ends a little early. */
export const framesOf = (clip: Clip, { from, to }: Flaw, fps: number): [from: number, to: number] => [Math.floor(positionOfSourceTime(clip, from, fps) + 0.02), Math.floor(positionOfSourceTime(clip, to, fps) + 0.02)];

/** Between which frames the bad part of a clip probably lies: where the in and the out point mark a part of it, otherwise a second around the playhead. */
export function guessFlaw(clip: Clip, { inPoint, outPoint, fps }: Pick<Sequence, 'inPoint' | 'outPoint' | 'fps'>, playhead: number): [from: number, to: number] {
  const [start, end] = [clip.start, clipEnd(clip)];
  if (inPoint !== null && outPoint !== null && inPoint < end && outPoint > start && (inPoint > start || outPoint < end)) return [Math.max(start, inPoint), Math.min(end, outPoint)];
  const half = Math.max(1, Math.min(Math.round(exactFps(fps) / 2), Math.floor(clip.duration / 4)));
  // With a good picture on both sides, where there is room for that.
  const middle = Math.max(start + 1 + half, Math.min(end - 1 - half, playhead));
  return [Math.max(start, middle - half), Math.min(end, middle + half)];
}

/** What has to be filmed again so that a stretch of a clip can be laid over. All of it in seconds. */
export interface Mend {
  /** The stretch on the timeline. */
  at: number;
  duration: number;
  /** In the file: the last good picture before the stretch, and the first good one after it. Null when the shot is over by then, so the new one may end as it likes. */
  first: number;
  last: number | null;
  /** From the first picture to the last, both included. */
  seconds: number;
  /** How much of that is over when the stretch begins. */
  lead: number;
}

/** Whether a clip goes on where the one before it stops, as after a cut with the razor. */
const goesOn = (before: Clip | undefined, after: Clip | undefined, fps: number): boolean =>
  !!before && !!after && before.assetId === after.assetId && clipEnd(before) === after.start && Math.abs(sourceTimeAt(before, before.duration, fps) - sourceTimeAt(after, 0, fps)) < 0.02;

/** Where a stretch between two frames of the timeline can be mended from. Null when no good picture is left at either end. */
export function mendFor(seq: Sequence, clipId: string, from: number, to: number): Mend | null {
  const { clip, track, index } = findClip(seq, clipId) ?? {};
  if (!clip?.assetId || !track || (clip.speed === 0 && !clip.ramp)) return null;
  const [start, end] = [Math.max(clip.start, from), Math.min(clipEnd(clip), to)];
  const opens = start === clip.start && !goesOn(track.clips[index! - 1], clip, seq.fps);
  const closes = end === clipEnd(clip) && !goesOn(clip, track.clips[index! + 1], seq.fps);
  if (end <= start || (opens && closes)) return null;
  // The very first picture of a shot stands in for one before it: with footage that was made, it is the one that was given.
  const first = opens ? start : start - 1;
  const rate = exactFps(seq.fps);
  const shows = (frame: number): number => sourceTimeAt(clip, frame - clip.start, seq.fps);
  return { at: start / rate, duration: (end - start) / rate, first: shows(first), last: closes ? null : shows(end), seconds: ((closes ? end : end + 1) - first) / rate, lead: (start - first) / rate };
}

/**
 * Where to begin in new footage of this length, and how fast to play it, so that its first and its last picture fall on the good
 * ones. Without a picture to arrive at, it plays as it was made, unless it is too short for that.
 */
export function playMend({ seconds, lead, last }: Pick<Mend, 'seconds' | 'lead' | 'last'>, length: number): { from: number; speed: number } {
  const speed = last === null ? Math.min(1, length / seconds) : length / seconds;
  return { from: lead * speed, speed };
}

/** Settles a clip that was cut to its media before that existed. What came out longer or shorter than it was ordered plays faster or slower. */
export function settleTimed(clip: Clip, { duration }: Pick<Asset, 'duration'>, fps: number): void {
  const off = clip.timed?.seconds && duration ? duration / clip.timed.seconds : 1;
  delete clip.timed;
  clip.sourceIn *= off;
  clip.speed = clampSpeed(clip.speed * off);
  if (duration) clip.duration = Math.max(1, Math.min(clip.duration, Math.floor(((duration - clip.sourceIn) / clip.speed) * exactFps(fps) + 1e-3)));
  fitExtras(clip);
}
