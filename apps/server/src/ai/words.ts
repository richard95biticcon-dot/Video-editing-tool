/** Word timings for captions, from whatever a vendor returns, or worked out from the text when it returns nothing. */
import type { TranscriptWord } from '@cutroom/core';

/** Characters with their times, the way ElevenLabs reports them. */
export interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

/** Scripts written without spaces between words: Chinese, Japanese, Thai, Lao, Khmer, Burmese. */
const UNSPACED = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
/** Directions such as [whispers], <laugh>, <#0.4#> and <short pause> steer the voice and are not spoken. */
const TAG = /\[[^\]]*\]|<[^<>]{1,40}>/g;

export const spokenText = (script: string): string => script.replace(TAG, ' ').replace(/\s+/g, ' ').trim();

/** For voices that would read "[excited]" aloud. */
export const withoutDirections = (script: string): string => script.replace(/\[[^\]]*\] ?/g, '').trim();

/** Vendors number speakers in ways of their own. A recording with a single voice needs no names at all. */
export function nameSpeakers(words: TranscriptWord[]): TranscriptWord[] {
  const labels = [...new Set(words.flatMap((w) => w.speaker ?? []))];
  return words.map(({ speaker, ...word }) => (speaker && labels.length > 1 ? { ...word, speaker: `Speaker ${labels.indexOf(speaker) + 1}` } : word));
}

/** A dash or dots between two spaces. Nobody says it, so it stays with the word before it. */
const MUTE = /^[-–—…·•|/"'“”‘’.,;:!?()]+$/;

/** Splits a stretch without spaces into words; everything else stays whole, with its punctuation. */
function pieces(chunk: string): string[] {
  if (!UNSPACED.test(chunk)) return [chunk];
  const out: string[] = [];
  for (const { segment, isWordLike } of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(chunk)) {
    // Punctuation belongs to the word before it, as in every other language.
    if (isWordLike || !out.length) out.push(segment);
    else out[out.length - 1] += segment;
  }
  return out;
}

export const splitWords = (text: string): string[] =>
  spokenText(text).split(' ').filter(Boolean).flatMap(pieces).reduce<string[]>((out, word) => {
    if (out.length && MUTE.test(word)) out[out.length - 1] += ` ${word}`;
    else out.push(word);
    return out;
  }, []);

export function wordsFromAlignment({ characters, character_start_times_seconds: starts, character_end_times_seconds: ends }: Alignment): TranscriptWord[] {
  const out: TranscriptWord[] = [];
  let current: { text: string; from: number }[] = [];
  const flush = () => {
    let index = 0;
    for (const piece of current.length ? pieces(current.map((c) => c.text).join('')) : []) {
      const count = [...piece].length;
      const first = current[index]!;
      const last = current[Math.min(index + count, current.length) - 1]!;
      const start = starts[first.from] ?? 0;
      if (out.length && MUTE.test(piece)) out.at(-1)!.text += ` ${piece}`;
      else out.push({ text: piece, start, end: Math.max(start, ends[last.from] ?? start) });
      index += count;
      if (index >= current.length) break;
    }
    current = [];
  };
  let closing: string | null = null;
  characters.forEach((character, i) => {
    if (closing) {
      if (character === closing) closing = null;
      return;
    }
    if (character === '[' && characters.indexOf(']', i) > i) {
      flush();
      closing = ']';
    } else if (/^\s*$/.test(character)) flush();
    else current.push({ text: character, from: i });
  });
  flush();
  return out;
}

/** Some vendors time bare words and return the punctuated text beside them. This puts the two together. */
export function withPunctuation(text: string, words: TranscriptWord[]): TranscriptWord[] {
  let at = 0;
  return words.map((word) => {
    const found = text.toLowerCase().indexOf(word.text.toLowerCase(), at);
    // A word further away than a few characters is a different one that only looks the same.
    if (found < 0 || found - at > 12) return word;
    const end = found + word.text.length;
    const before = /[“"'‘(¿¡]*$/.exec(text.slice(at, found))![0];
    const after = /^[^\s\p{L}\p{N}“‘(¿¡]*/u.exec(text.slice(end))![0];
    at = end + after.length;
    return { ...word, text: before + text.slice(found, end) + after };
  });
}

/** How long a word takes compared with others: its vowel groups, plus a little for every letter. Digits are read out. */
function weight(word: string): number {
  const letters = word.replace(/[^\p{L}\p{N}]/gu, '');
  const digits = letters.replace(/\D/g, '').length;
  const vowels = letters.match(/[aeiouyáàâäãåæéèêëíìîïóòôöõøúùûüœαεηιουωаеёиоуыэюяіїє]+/gi)?.length ?? 0;
  const dense = [...letters].filter((c) => UNSPACED.test(c)).length;
  return 0.35 + Math.max(vowels, letters ? 1 : 0) * 0.5 + letters.length * 0.07 + digits * 0.9 + dense * 0.4;
}

const pauseAfter = (word: string): number => (/[.!?…。！？]["'”’)]*$/.test(word) ? 1.6 : /[,;:，、；：–—]["'”’)]*$/.test(word) ? 0.7 : 0);

/**
 * Spreads the words of a script over a recording of it. `silences` are the quiet stretches measured in the recording: the
 * longest ones are matched, in order, to the places where the punctuation asks for a pause, so an error cannot grow over
 * more than a sentence or two.
 */
export function estimateWords(script: string, duration: number, silences: [number, number][] = []): TranscriptWord[] {
  const words = splitWords(script);
  if (!words.length || duration <= 0) return [];
  const lead = silences.find(([from, to]) => from <= 0.02 && to < duration)?.[1] ?? 0;
  const tail = silences.find(([from, to]) => to >= duration - 0.02 && from > lead)?.[0] ?? duration;
  const breaks = matchPauses(words, silences.filter(([from, to]) => from > lead + 0.02 && to < tail - 0.02), lead, tail);
  const out: TranscriptWord[] = [];
  let index = 0;
  let start = lead;
  for (const { after, silence } of [...breaks, { after: words.length - 1, silence: [tail, tail] as [number, number] }]) {
    out.push(...spread(words.slice(index, after + 1), start, silence[0]));
    index = after + 1;
    start = silence[1];
  }
  return out;
}

/** Picks which measured pause belongs to which punctuation mark: the assignment, in order, that fits the speaking rate best. */
function matchPauses(words: string[], silences: [number, number][], lead: number, tail: number): { after: number; silence: [number, number] }[] {
  const marks = words.flatMap((word, i) => (i < words.length - 1 && pauseAfter(word) ? [i] : []));
  if (!marks.length || !silences.length) return [];
  const spoken: number[] = [0];
  for (const word of words) spoken.push(spoken.at(-1)! + weight(word));
  const quietBefore = (time: number) => silences.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(to, time) - from), 0);
  const speech = tail - lead - quietBefore(tail);
  // Where each mark would fall, and where each silence falls, as a share of the time in which someone is speaking.
  const want = marks.map((i) => spoken[i + 1]! / spoken.at(-1)!);
  const have = silences.map(([from]) => (from - lead - quietBefore(from)) / speech);
  // Leaving out a mark or a silence costs a fixed amount; pairing costs the distance between the two.
  const SKIP_MARK = marks.map((i) => (pauseAfter(words[i]!) > 1 ? 0.12 : 0.03));
  const SKIP_SILENCE = 0.04;
  const cost = Array.from({ length: marks.length + 1 }, () => new Array<number>(silences.length + 1).fill(0));
  for (let m = marks.length; m >= 0; m--) {
    for (let s = silences.length; s >= 0; s--) {
      if (m === marks.length) cost[m]![s] = (silences.length - s) * SKIP_SILENCE;
      else if (s === silences.length) cost[m]![s] = cost[m + 1]![s]! + SKIP_MARK[m]!;
      else cost[m]![s] = Math.min(cost[m + 1]![s + 1]! + Math.abs(want[m]! - have[s]!), cost[m + 1]![s]! + SKIP_MARK[m]!, cost[m]![s + 1]! + SKIP_SILENCE);
    }
  }
  const out: { after: number; silence: [number, number] }[] = [];
  for (let m = 0, s = 0; m < marks.length && s < silences.length; ) {
    const total = cost[m]![s]!;
    if (Math.abs(total - (cost[m + 1]![s + 1]! + Math.abs(want[m]! - have[s]!))) < 1e-9) out.push({ after: marks[m++]!, silence: silences[s++]! });
    else if (Math.abs(total - (cost[m + 1]![s]! + SKIP_MARK[m]!)) < 1e-9) m++;
    else s++;
  }
  return out;
}

/** Divides a stretch of continuous speech between its words by weight. Unmatched punctuation still gets a short breath. */
function spread(words: string[], from: number, to: number): TranscriptWord[] {
  const gaps = words.map((word, i) => (i < words.length - 1 ? pauseAfter(word) * 0.5 : 0));
  const total = words.reduce((sum, word, i) => sum + weight(word) + gaps[i]!, 0);
  const unit = Math.max(0, to - from) / total;
  let at = from;
  return words.map((text, i) => {
    const start = at;
    const end = start + weight(text) * unit;
    at = end + gaps[i]! * unit;
    return { text, start: Number(start.toFixed(3)), end: Number(end.toFixed(3)) };
  });
}
