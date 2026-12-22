/** Cuts long recordings into pieces a speech model can take, and puts its answers together again. */
import type { TranscriptWord } from '@cutroom/core';

/** Samples per second that the model expects. */
export const RATE = 16_000;
/** Longest piece in seconds. The model hears 30 at once; the rest is room for a word that runs over. */
export const LONGEST_PIECE = 28;
/** A cut is looked for from here on. */
const EARLIEST_CUT = 15;

/** Usual level of short stretches of sound, 0..1. */
export function levels(samples: Float32Array, size: number): Float32Array {
  return Float32Array.from({ length: Math.floor(samples.length / size) }, (_, i) => {
    let sum = 0;
    for (let k = i * size; k < (i + 1) * size; k++) sum += samples[k]! * samples[k]!;
    return Math.sqrt(sum / size);
  });
}

/** Where to end a piece so that no word is cut in half: the middle of the quietest fifth of a second, as late as possible. */
export function cutAt(samples: Float32Array): number {
  const size = RATE / 50;
  const level = levels(samples, size);
  const wide = 10;
  let best = Infinity;
  let at = level.length;
  for (let i = Math.floor((EARLIEST_CUT * RATE) / size); i + wide <= level.length; i++) {
    let sum = 0;
    for (let k = i; k < i + wide; k++) sum += level[k]!;
    // Of two pauses that are about equally quiet, the later one makes fewer pieces.
    const cost = sum / wide + 0.0015 * (1 - i / level.length);
    if (cost <= best) [best, at] = [cost, i + wide / 2];
  }
  return Math.min(samples.length, at * size);
}

/** Whether there is anything to hear at all. The model invents words when there is not. */
export const isSilent = (samples: Float32Array): boolean => !levels(samples, RATE / 20).some((v) => v > 0.004);

/** What a model returned for one piece. Times are seconds from its beginning. */
export interface Heard {
  start: number;
  samples: Float32Array;
  words: { text: string; timestamp: [number, number | null] }[];
}

/** Said out of nowhere on music and noise, because the films it learned from end like that. */
const INVENTED = /^(thank you( (so|very) much)?( for watching)?|thanks for watching|please subscribe|subtitles? by .*|bedankt voor het kijken|ondertiteling .*|sous-titres? .*|untertitel .*|you)[.!]*$/i;

const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, '').trim();

/** Words of one piece in order, with times inside the recording, without inventions and loops. */
export function wordsOf({ start, samples, words }: Heard): TranscriptWord[] {
  const length = samples.length / RATE;
  const said: TranscriptWord[] = [];
  for (const { text, timestamp: [from, to] } of words) {
    const clean = text.trim();
    if (!clean || /^[[(♪].*[\])♪]$/.test(clean)) continue;
    const last = said.at(-1);
    // Punctuation on its own belongs to the word before it.
    if (!plain(clean)) {
      if (last) last.text += clean;
      continue;
    }
    const begin = Math.min(length, Math.max(last ? last.end - start : 0, from));
    const end = Math.min(length, Math.max(begin + 0.02, to ?? begin + 0.3));
    if (end > begin) said.push({ text: clean, start: start + begin, end: start + end });
  }
  const whole = said.map((w) => w.text).join(' ');
  if (INVENTED.test(whole)) {
    const loud = levels(samples, RATE / 20);
    const speaking = loud.filter((v) => v > 0.02).length / 20;
    if (speaking < 0.6 || length > 12) return [];
  }
  return withoutLoops(said);
}

/** The same few words four times and more in a row are the model going round in circles. They are kept once. */
export function withoutLoops(words: TranscriptWord[]): TranscriptWord[] {
  const out: TranscriptWord[] = [];
  const text = words.map((w) => plain(w.text));
  for (let i = 0; i < words.length; ) {
    let skip = 0;
    for (let size = 1; size <= 12 && !skip; size++) {
      let times = 1;
      while (i + (times + 1) * size <= words.length && text.slice(i, i + size).every((w, k) => w === text[i + times * size + k])) times++;
      if (times >= (size < 3 ? 5 : 4)) {
        out.push(...words.slice(i, i + size));
        skip = times * size;
      }
    }
    if (skip) i += skip;
    else out.push(words[i++]!);
  }
  return out;
}

/** Puts the pieces in order and makes sure that no word begins before the one ahead of it has ended. */
export function together(pieces: readonly TranscriptWord[][]): TranscriptWord[] {
  const out: TranscriptWord[] = [];
  const round = (v: number) => Math.round(v * 1000) / 1000;
  for (const word of pieces.flat().sort((a, b) => a.start - b.start)) {
    const start = Math.max(word.start, out.at(-1)?.end ?? 0);
    if (word.end - start >= 0.01) out.push({ ...word, start: round(start), end: round(word.end) });
  }
  return out;
}
