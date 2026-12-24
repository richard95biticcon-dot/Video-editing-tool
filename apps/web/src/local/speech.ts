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

/** Listens to one piece. */
export interface Listener {
  /** The language as a code such as "en". */
  language: (samples: Float32Array) => Promise<string>;
  /** Whether it can write this language down. */
  knows: (language: string) => boolean;
  words: (samples: Float32Array, language: string) => Promise<Heard['words']>;
}

/** Said out of nowhere on music and noise, because the films it learned from end like that. */
const INVENTED = /^(thank you( (so|very) much)?( for watching)?|thanks for watching|please subscribe|subtitles? by .*|bedankt voor het kijken|ondertiteling .*|sous-titres? .*|untertitel .*|you)[.!]*$/i;

/**
 * Moves the times of the tokens to where they belong. transformers.js 4.3 gives every token the moment the next one is heard, and says the last
 * moment twice to fill up. Right times begin with two zeros after the `given` tokens, so a version without the mistake is left alone.
 */
export function onTime(times: Float32Array, given: number): void {
  if (times.length < given + 2 || times[given + 1] === 0) return;
  times.copyWithin(given + 1, given, times.length - 1);
  times[given] = 0;
}

/** Shortest silence that counts as a pause. */
const PAUSE = 0.2;
const STEPS = 50;

/** Finds where a word can really be heard. The model leaves no gaps, so every pause is inside the word before or after it. */
function hearing(samples: Float32Array): (begin: number, end: number) => [number, number] {
  const level = levels(samples, RATE / STEPS);
  const sorted = level.slice().sort();
  const share = (part: number) => sorted[Math.floor(sorted.length * part)] ?? 0;
  const voice = share(0.98);
  const quiet = Math.max(share(0.1) * 2.5, voice * 0.03);
  // Music or noise under the voice hides the pauses.
  if (quiet >= voice * 0.3) return (begin, end) => [begin, end];
  return (begin, end) => {
    const sounds: [number, number][] = [];
    for (let i = Math.floor(begin * STEPS); i < Math.min(level.length, Math.ceil(end * STEPS)); i++) {
      if (level[i]! < quiet) continue;
      const last = sounds.at(-1);
      if (last && i - last[1] < PAUSE * STEPS) last[1] = i + 1;
      else sounds.push([i, i + 1]);
    }
    // A short sound on the far side of a pause belongs to the neighbour.
    const short = ([from, to]: [number, number]) => to - from < 4;
    while (sounds.length > 1 && short(sounds[0]!)) sounds.shift();
    while (sounds.length > 1 && short(sounds.at(-1)!)) sounds.pop();
    if (!sounds.length) return [begin, end];
    const [first, last] = [sounds[0]![0] / STEPS, sounds.at(-1)![1] / STEPS];
    return [first - begin >= PAUSE ? first - 0.05 : begin, end - last >= PAUSE ? last + 0.08 : end];
  };
}

const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, '').trim();

/** Words of one piece in order, with times inside the recording, without inventions and loops. */
export function wordsOf({ start, samples, words }: Heard): TranscriptWord[] {
  const length = samples.length / RATE;
  const heard = hearing(samples);
  const said: TranscriptWord[] = [];
  // Most languages put a space before a word, and so does the model. What then comes without one is the rest of a word: "T" and "-shirt".
  const alone = ({ text }: Heard['words'][number]) => /^\s/.test(text);
  const spaced = words.filter(alone).length > words.length / 2;
  for (const word of words) {
    const { text, timestamp: [from, to] } = word;
    const clean = text.trim();
    if (!clean || /^[[(♪].*[\])♪]$/.test(clean)) continue;
    const last = said.at(-1);
    // Punctuation on its own belongs to the word before it.
    if (!plain(clean)) {
      if (last) last.text += clean;
      continue;
    }
    const earliest = Math.min(length, Math.max(last ? last.end - start : 0, from));
    const [begin, end] = heard(earliest, Math.min(length, Math.max(earliest + 0.02, to ?? earliest + 0.3)));
    if (last && spaced && !alone(word)) Object.assign(last, { text: last.text + clean, end: Math.max(last.end, start + end) });
    else if (end > begin) said.push({ text: clean, start: start + begin, end: start + end });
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

/** Seconds. Of anything shorter the model often takes the language for another one. */
const SURE = 6;

/** Writes down something that was said to the app. A few words are taken to be in a language that the person `reads`. */
export async function remark(samples: Float32Array, listener: Listener, reads: readonly string[]): Promise<TranscriptWord[]> {
  if (isSilent(samples)) return [];
  const long = LONGEST_PIECE * RATE;
  const found = await listener.language(samples.slice(0, long));
  const language = reads.includes(found) || samples.length > SURE * RATE ? found : reads.find(listener.knows) ?? found;
  const pieces: TranscriptWord[][] = [];
  for (let start = 0; start < samples.length; ) {
    const rest = samples.subarray(start, start + long);
    const piece = rest.slice(0, start + long < samples.length ? cutAt(rest) : rest.length);
    if (!isSilent(piece)) pieces.push(wordsOf({ start: start / RATE, samples: piece, words: await listener.words(piece, language) }));
    start += piece.length;
  }
  return together(pieces);
}
