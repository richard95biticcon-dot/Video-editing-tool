/** Chapters: the markers of that kind. They go into the finished file, and as a list of times under the video. */
import { clockTime, exactFps } from './time';
import { sequenceDuration } from './timeline';
import type { Sequence } from './types';

export interface Chapter {
  /** Seconds from the start of the file. It lasts until the next one begins. */
  start: number;
  title: string;
}

/** What comes before the first one that was set. A list of times has to begin at 0:00. */
const OPENING = 'Intro';
/** What YouTube asks for before it shows any. */
const FEWEST = 3;
const SHORTEST = 10;

/**
 * Those of a timeline, or of a stretch of it in frames, whose end is not part of it. Without any markers for them there are none, and none where one
 * holds for the whole video. The first one begins with the video when what comes before it is too short for a chapter, such as a title card.
 */
export function chaptersOf(seq: Sequence, { from, to }: { from: number; to: number } = { from: 0, to: sequenceDuration(seq) }): Chapter[] {
  const rate = exactFps(seq.fps);
  // Of two on the same frame the one with a name counts.
  const marks = seq.markers.filter((m) => m.kind === 'chapter' && m.at < to).sort((a, b) => a.at - b.at || a.name.length - b.name.length).filter((m, i, all) => m.at !== all[i + 1]?.at);
  // One that had begun before the stretch goes on in it.
  const [first, ...rest] = marks.map((m, i): Chapter => ({ start: Math.max(0, m.at - from) / rate, title: m.name.replace(/\s+/g, ' ').trim() || `Chapter ${i + 1}` })).filter((_, i, all) => all[i + 1]?.start !== 0);
  if (!first || (!rest.length && first.start < SHORTEST)) return [];
  return first.start < SHORTEST ? [{ ...first, start: 0 }, ...rest] : [{ start: 0, title: OPENING }, first, ...rest];
}

/** A first name for one that begins where this is said: the first sentence, as far as a line holds it. One that is too long ends where it takes a breath. */
export function chapterTitle(said: string): string {
  const sentence = /^.*?[.!?…](?=\s|$)/su.exec(said)?.[0] ?? said;
  const line = /^.{1,60}(?=\s|$)/su.exec(sentence)?.[0] ?? sentence.slice(0, 60);
  const breath = line.length < sentence.length ? /^.{16,}(?=[,;:–—]\s)/su.exec(line)?.[0] : undefined;
  return (breath ?? line).replace(/[\s.,;:!…–—-]+$/u, '');
}

/** The second that is named for it. A frame or two before a full second still counts as that one. */
const second = ({ start }: Chapter): number => Math.floor(start + 0.1);
export const chapterTime = (chapter: Chapter): string => clockTime(second(chapter), 0);

/** To paste under a video: a time and a title in every line. */
export const chapterList = (chapters: readonly Chapter[]): string => chapters.map((c) => `${chapterTime(c)} ${c.title}`).join('\n');

/** Why YouTube would show none of them, or null. `seconds`: how long the video is. */
export function chaptersUnseen(chapters: readonly Chapter[], seconds: number): string | null {
  if (chapters.length < FEWEST) return `YouTube only shows chapters when there are ${FEWEST} or more.`;
  const short = chapters.find((c, i) => (chapters[i + 1] ? second(chapters[i + 1]!) : seconds) - second(c) < SHORTEST);
  return short ? `YouTube shows none of them when one is shorter than ${SHORTEST} seconds, like "${short.title}".` : null;
}
