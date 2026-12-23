/** Which words of the captions to pick out, by simple rules and without any AI: numbers and prices first, then names, then words that promise or warn. */
import type { CaptionWord } from './types';

const STRONG = new Set(`free never always only best worst first last nothing everything everyone nobody stop secret secrets mistake mistakes wrong truth proof proven guarantee guaranteed
instantly finally love hate easy easier easiest fast faster fastest cheap cheaper cheapest better bigger biggest more less most half double twice money cash profit revenue save saves saved saving
lose loses lost win wins won fail failed failure broke rich expensive warning danger dangerous illegal banned impossible insane crazy shocking surprising honest honestly real regret problem problems
fix fixed solved solution pain fear afraid new today tonight now tomorrow forever immediately exactly why`.split(/\s+/));
/** Numbers in words, and what a number counts. They belong to the number before them. */
const LARGE = ['hundred', 'thousand', 'million', 'billion', 'trillion'];
const NUMBERS = new Set([...LARGE, ...'zero two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')]);
const UNITS = new Set([...LARGE, ...`percent dollars dollar euros euro pounds pound cents bucks seconds second minutes minute hours hour days day weeks week months month years year times x people customers
k grams kilos litres liters metres meters miles km degrees`.split(/\s+/)]);

const bare = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[’]/g, '\'').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
type Said = Pick<CaptionWord, 'text' | 'emphasis' | 'bleep'>;

/** Also "eighty-four" and "ten-minute". */
function inWords(word: string): boolean {
  const [first, ...rest] = word.split('-');
  return NUMBERS.has(first!) && rest.every((part) => part === 'one' || NUMBERS.has(part) || UNITS.has(part));
}

/** How much a word says, from 0. A year is a number that rarely matters. */
function weigh(text: string, names: ReadonlySet<string>): number {
  if (/[$€£¥%]/.test(text) && /\d/.test(text)) return 6;
  const word = bare(text);
  if (/\d/.test(word)) return /^(19|20)\d\d$/.test(word) ? 2 : 5;
  if (names.has(word)) return 4;
  return inWords(word) ? 3.5 : STRONG.has(word) ? 3 : 0;
}

/** The strongest words of one caption, as positions: one, or a number with what it counts. */
function strongest(words: readonly Said[], names: ReadonlySet<string>): { weight: number; at: number[] } | null {
  const weights = words.map((w) => (w.bleep ? 0 : weigh(w.text, names)));
  const weight = Math.max(0, ...weights);
  if (!weight) return null;
  // Between equals the later one: that is where a sentence puts its weight.
  let first = weights.lastIndexOf(weight);
  while (first > 0 && weights[first - 1]! >= 3.5 && UNITS.has(bare(words[first]!.text))) first--;
  const at = [first];
  if (weights[first]! >= 3.5) while (words[at.at(-1)! + 1] && UNITS.has(bare(words[at.at(-1)! + 1]!.text))) at.push(at.at(-1)! + 1);
  return { weight, at };
}

/**
 * Chooses what stands out in captions: the strongest places first, at most one caption in every `every`, and no word again right after it was shown.
 * Captions where something stands out already count, and are left alone.
 */
export function chooseStrong(captions: readonly (readonly Said[])[], every: number, names: readonly string[] = []): (number[] | null)[] {
  const known = new Set(names.flatMap((name) => name.split(/\s+/)).map(bare).filter((name) => name.length > 2));
  const taken = captions.map((words) => words.some((w) => w.emphasis));
  const chosen: (number[] | null)[] = captions.map(() => null);
  const last = new Map<string, number[]>();
  const found = captions.flatMap((words, i) => { const best = taken[i] ? null : strongest(words, known); return best ? [{ i, ...best, said: best.at.map((at) => bare(words[at]!.text)).join(' ') }] : []; });
  for (const { i, at, said } of found.sort((a, b) => b.weight - a.weight || a.i - b.i)) {
    if (taken.slice(Math.max(0, i - every + 1), i + every).some(Boolean) || last.get(said)?.some((other) => Math.abs(other - i) < every * 4)) continue;
    taken[i] = true;
    chosen[i] = at;
    last.set(said, [...(last.get(said) ?? []), i]);
  }
  return chosen;
}

/** Every number of the captions as positions in each, with what it counts. A number goes on in the next caption where the captions are short. */
export function chooseNumbers(captions: readonly (readonly Said[])[]): (number[] | null)[] {
  const chosen = captions.map((): number[] => []);
  const said = captions.flatMap((words, i) => words.map(({ text, bleep }, at) => ({ i, at, text, word: bleep ? '' : bare(text) })));
  let counting = false;
  said.forEach(({ i, at, word }, n) => {
    const [before, after] = [said[n - 1], said[n + 1]?.word ?? ''];
    // "One" alone is hardly ever a number.
    const number = /\d/.test(word) || inWords(word) || (word === 'one' && (after === 'percent' || LARGE.includes(after)));
    const goesOn = counting && !/[.!?,;:]$/.test(before!.text) && (UNITS.has(word) || (inWords(after) && (word === 'point' || (word === 'and' && LARGE.includes(before!.word)))));
    counting = number || goesOn;
    if (counting) chosen[i]!.push(at);
  });
  return chosen.map((at) => (at.length ? at : null));
}
