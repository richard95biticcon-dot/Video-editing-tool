/** Scripts that are written without spaces between words. Where a word ends in them, how many there are and how wide they are is found by their signs. */

/** Chinese, Japanese, Thai, Lao, Khmer, Burmese. */
export const UNSPACED = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
/** With the signs between their words. */
const TIGHT = new RegExp(`${UNSPACED.source}|[\u3000-\u303f\uff00-\uffef]`);
/** Signs that stand for a whole syllable, and the letters of the others. */
const [SYLLABLES, LETTERS] = [/[\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/g, /(?=[\p{L}\p{N}])[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff]/gu];
/** How much of a word each of them is. */
const [A_SYLLABLE, A_LETTER] = [0.5, 0.3];
const WIDE = /[\u3000-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/g;
const OPENS = /^[\p{Ps}\p{Pi}]+$/u;

let segmenter: Intl.Segmenter | undefined;

/** Splits a stretch of such a script into words; everything else stays whole, with its punctuation. */
export function withoutSpaces(chunk: string): string[] {
  if (!UNSPACED.test(chunk)) return [chunk];
  const out: string[] = [];
  let opening = '';
  for (const { segment, isWordLike } of (segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' })).segment(chunk)) {
    // Punctuation belongs to the word before it, as in every other language, and what opens a bracket to the one after it.
    if (OPENS.test(segment)) opening += segment;
    else if (isWordLike || opening || !out.length) {
      out.push(opening + segment);
      opening = '';
    } else out[out.length - 1] += segment;
  }
  if (opening) out.push((out.pop() ?? '') + opening);
  return out;
}

/** Whether two words that follow each other are set with a space between them. */
export const spaced = (before: string, after: string): boolean => !(TIGHT.test(before.slice(-1)) && TIGHT.test(after.slice(0, 1)));

/** About how many words a text has, for the time it takes to say or to read them. Two signs of Chinese or Japanese are about one. */
export function countWords(text: string): number {
  const others = text.split(/\s+/).flatMap((part) => part.split(UNSPACED)).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const signs = (text.match(SYLLABLES)?.length ?? 0) * A_SYLLABLE + (text.match(LETTERS)?.length ?? 0) * A_LETTER;
  return signs ? Math.max(1, Math.round(others + signs)) : others;
}

/** How long a line is, in letters of other scripts: those of East Asia are twice as wide, and signs above or below a letter take no room. */
export const lengthInLetters = (text: string): number => text.length + (text.match(WIDE)?.length ?? 0) - (text.match(/\p{M}/gu)?.length ?? 0);
