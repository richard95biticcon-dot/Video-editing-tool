/**
 * What is heard between the words: a laugh, a cheer, a clap, or a line that the transcriber missed. A gap in the words is only a pause where nothing is
 * heard in it. How loud is loud is read from the recording itself, beside the voices in it. Which of them it is, only an ear can tell.
 */
import type { Peaks } from './peaks';
import { mergeRanges, type Range } from './transcripts';
import type { TranscriptWord } from './types';

/** Shorter than this, in seconds, it is a cough, a click, or the rest of a word that ended later than the transcript says. */
const LEAST = 0.4;
/** A laugh is a row of short sounds. With no more than this between them they are heard as one. */
const HOLDS = 0.3;
/** Loudness is taken together over this many seconds on both sides, so that a single high sample does not count. */
const AROUND = 0.05;
/** Words end a little later and begin a little earlier than a transcript says. */
const [AFTER, BEFORE] = [0.1, 0.05];
/** How far it has to come up from the quiet of the recording to its voices. */
const LOUD = 0.5;

/** Seconds that a word takes for each of its letters: at least, and at most. */
const [QUICK, SLOW] = [0.04, 0.13];
/** Seconds by which a word can stand beside its own sound. */
const BESIDE = 0.15;

const round = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/** The level that this share of the recording stays below. */
function quietest(data: Uint8Array, share: number): number {
  const counts = new Uint32Array(256);
  for (const level of data) counts[level]!++;
  let left = data.length * share;
  return Math.max(0, counts.findIndex((count) => (left -= count) < 0));
}

/** The stretches between the words, before the first and after the last in which something is about as loud as the voices. Seconds of the file. */
export function reactionsIn(words: readonly TranscriptWord[], { sampleRate, bucket, data }: Peaks): Range[] {
  const spoken = mergeRanges(words.map(({ start, end }) => ({ start, end })));
  if (!spoken.length || !data.length) return [];
  const rate = sampleRate / bucket;
  const at = (seconds: number) => Math.min(data.length, Math.max(0, Math.round(seconds * rate)));
  const sums = new Float64Array(data.length + 1);
  data.forEach((level, i) => (sums[i + 1] = sums[i]! + level));
  const level = (from: number, to: number) => (to > from ? (sums[to]! - sums[from]!) / (to - from) : 0);

  const levels = spoken.map(({ start, end }) => level(at(start), at(end))).sort((a, b) => a - b);
  const usual = levels[levels.length >> 1]!;
  const quiet = quietest(data, 0.1);
  // Music or noise that is nearly as loud as the voices: what comes between the words cannot be told from it.
  if (usual < quiet * 1.3 || !usual) return [];
  const line = quiet + (usual - quiet) * LOUD;

  const reach = Math.max(1, Math.round(AROUND * rate));
  const gaps = [{ from: 0, to: at(spoken[0]!.start - BEFORE) }, ...spoken.map(({ end }, i) => ({ from: at(end + AFTER), to: i + 1 < spoken.length ? at(spoken[i + 1]!.start - BEFORE) : data.length }))];
  return gaps.flatMap(({ from, to }) => {
    if (to - from < LEAST * rate) return [];
    const loud: Range[] = [];
    for (let i = from; i < to; i++) if (level(Math.max(from, i - reach), Math.min(to, i + reach + 1)) >= line) loud.push({ start: i, end: i + 1 });
    return mergeRanges(loud, HOLDS * rate).flatMap(({ start, end }) => (end - start >= LEAST * rate && level(start, end) >= line ? [{ start: round(start / rate), end: round(end / rate) }] : []));
  });
}

/**
 * The words with the time they really take, and what is heard besides them. A transcriber sometimes puts a word right beside its own sound and gives it
 * next to no time. Taken for a laugh, that sound would be marked as one; taken for a pause, it would be cut out, and the word with it.
 */
export function ownSounds(words: readonly TranscriptWord[], reactions: readonly Range[]): { words: TranscriptWord[]; reactions: Range[] } {
  const timed = [...words];
  /** Whether a word is far too short for its letters, and this is about as long as they take. */
  const fits = (at: number, { start, end }: Range): boolean => {
    const word = timed[at];
    const letters = word?.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
    return !!word && word.end - word.start < letters * QUICK && end - start <= letters * SLOW;
  };
  const others = reactions.filter((sound) => {
    const next = timed.findIndex((w) => w.start >= sound.end - BESIDE);
    const before = next < 0 ? timed.length - 1 : next - 1;
    if (next >= 0 && timed[next]!.start - sound.end <= BESIDE && fits(next, sound)) timed[next] = { ...timed[next]!, start: sound.start };
    else if (before >= 0 && sound.start - timed[before]!.end <= BESIDE && fits(before, sound)) timed[before] = { ...timed[before]!, end: sound.end };
    else return true;
    return false;
  });
  return { words: timed, reactions: others };
}
