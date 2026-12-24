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
/** Seconds without a sound inside a word, such as before the t of "after", and between two words that are said in one go. */
const [WITHIN, TOUCH] = [0.1, 0.02];
/** Seconds by which a caption can be late before anybody sees it. */
const NOTICED = 0.05;

const round = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/** The level that this share of the recording stays below. */
function quietest(data: Uint8Array, share: number): number {
  const counts = new Uint32Array(256);
  for (const level of data) counts[level]!++;
  let left = data.length * share;
  return Math.max(0, counts.findIndex((count) => (left -= count) < 0));
}

/** How loud a recording is between two places of its waveform, and from which level on that is about as loud as the voices in it. Null where that cannot be told. */
function loudness(spoken: readonly Range[], { sampleRate, bucket, data }: Peaks) {
  if (!spoken.length || !data.length) return null;
  const rate = sampleRate / bucket;
  const at = (seconds: number) => Math.min(data.length, Math.max(0, Math.round(seconds * rate)));
  const sums = new Float64Array(data.length + 1);
  data.forEach((level, i) => (sums[i + 1] = sums[i]! + level));
  const level = (from: number, to: number) => (to > from ? (sums[to]! - sums[from]!) / (to - from) : 0);

  const levels = spoken.map(({ start, end }) => level(at(start), at(end))).sort((a, b) => a - b);
  const usual = levels[levels.length >> 1]!;
  const quiet = quietest(data, 0.1);
  // Music or noise that is nearly as loud as the voices: what comes between the words cannot be told from it.
  return usual < quiet * 1.3 || !usual ? null : { rate, at, level, line: quiet + (usual - quiet) * LOUD };
}

/** The stretches between the words, before the first and after the last in which something is about as loud as the voices. Seconds of the file. */
export function reactionsIn(words: readonly TranscriptWord[], peaks: Peaks): Range[] {
  const spoken = mergeRanges(words.map(({ start, end }) => ({ start, end })));
  const heard = loudness(spoken, peaks);
  if (!heard) return [];
  const { rate, at, level, line } = heard;
  const reach = Math.max(1, Math.round(AROUND * rate));
  const gaps = [{ from: 0, to: at(spoken[0]!.start - BEFORE) }, ...spoken.map(({ end }, i) => ({ from: at(end + AFTER), to: i + 1 < spoken.length ? at(spoken[i + 1]!.start - BEFORE) : peaks.data.length }))];
  return gaps.flatMap(({ from, to }) => {
    if (to - from < LEAST * rate) return [];
    const loud: Range[] = [];
    for (let i = from; i < to; i++) if (level(Math.max(from, i - reach), Math.min(to, i + reach + 1)) >= line) loud.push({ start: i, end: i + 1 });
    return mergeRanges(loud, HOLDS * rate).flatMap(({ start, end }) => (end - start >= LEAST * rate && level(start, end) >= line ? [{ start: round(start / rate), end: round(end / rate) }] : []));
  });
}

const lettersOf = ({ text }: TranscriptWord): number => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
/** Whether a word is far too short for its letters. */
const isSqueezed = (word: TranscriptWord): boolean => word.end - word.start < lettersOf(word) * QUICK;

/**
 * Words begin where they are heard to begin. The free transcriber gives a word after a rest next to no time at its very end, sometimes two or three in a
 * row. Their caption would flash up late, and what is heard of them before would pass for a pause and be cut out.
 */
export function ownTimes(words: readonly TranscriptWord[], peaks: Peaks): TranscriptWord[] {
  const heard = loudness(mergeRanges(words.map(({ start, end }) => ({ start, end }))), peaks);
  if (!heard) return [...words];
  const { rate, at, level, line } = heard;
  const reach = Math.max(1, Math.round(AROUND * rate));
  const timed = [...words];
  for (let i = 0, next = 1; i < words.length; i = next, next++) {
    if (!isSqueezed(words[i]!)) continue;
    while (next < words.length && isSqueezed(words[next]!) && words[next]!.start - words[next - 1]!.end < TOUCH) next++;
    const run = words.slice(i, next);
    const [from, end, letters] = [run[0]!.start, run.at(-1)!.end, run.reduce((sum, w) => sum + lettersOf(w), 0)];
    const free = Math.max(words[i - 1]?.end ?? 0, end - letters * SLOW);
    let loud = at(from);
    for (let k = loud - 1; k >= at(free) && loud - k <= WITHIN * rate; k--) if (level(Math.max(0, k - reach), Math.min(peaks.data.length, k + reach + 1)) >= line) loud = k;
    const start = Math.max(free, loud / rate);
    if (from - start < NOTICED) continue;
    let now = start;
    run.forEach((word, k) => {
      const begins = now;
      now += ((end - start) * lettersOf(word)) / letters;
      timed[i + k] = { ...word, start: round(begins), end: round(now) };
    });
  }
  return timed;
}

/**
 * The words with the time they really take, and what is heard besides them. A transcriber sometimes puts a word right beside its own sound and gives it
 * next to no time. Taken for a laugh, that sound would be marked as one; taken for a pause, it would be cut out, and the word with it.
 */
export function ownSounds(words: readonly TranscriptWord[], reactions: readonly Range[]): { words: TranscriptWord[]; reactions: Range[] } {
  const timed = [...words];
  /** Whether this is about as long as the letters of a squeezed word take. */
  const fits = (at: number, { start, end }: Range): boolean => !!timed[at] && isSqueezed(timed[at]!) && end - start <= lettersOf(timed[at]!) * SLOW;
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
