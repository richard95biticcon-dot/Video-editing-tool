/** How well something fits what was typed. A few letters are enough, in any order, and so are the words other editors use. */
import { plain } from '@cutroom/core';

export interface Findable {
  id: string;
  label: string;
  /** The heading it stands under. Typing that finds everything under it. */
  group: string;
  /** Other names for it. They are not shown. */
  words?: string;
  detail?: string | undefined;
  /** Why it cannot be done right now. It is still found, below what can be. */
  blocked?: string | undefined;
}

const split = (text: string): string[] => plain(text).split(/[^\p{L}\p{N}%:+]+/u).filter(Boolean);

interface Reading {
  label: string;
  names: string[];
  words: string[];
  /** The name and the words as written, to find several of them that belong together. */
  said: string;
  around: string[];
}
/** Read once: the same few hundred things are ranked again with every letter. */
const known = new WeakMap<Findable, Reading>();
function read(item: Findable): Reading {
  let reading = known.get(item);
  if (!reading) known.set(item, (reading = { label: plain(item.label), names: split(item.label), words: split(item.words ?? ''), said: [item.label, item.words ?? ''].map((text) => ` ${split(text).join(' ')} `).join('|'), around: [...split(item.group), ...split(item.detail ?? '')] }));
  return reading;
}

/** Whether the letters appear in this order, beginning at the start of a word: "trns", "stp". */
function inOrder(letters: string, name: string): boolean {
  if (name[0] !== letters[0]) return false;
  let at = 0;
  for (const letter of letters) {
    at = name.indexOf(letter, at) + 1;
    if (!at) return false;
  }
  return true;
}

function points(word: string, { label, names, words, around }: Reading): number {
  if (names.includes(word)) return 12;
  if (names.some((n) => n.startsWith(word))) return 10;
  if (words.includes(word)) return 8;
  if (words.some((w) => w.startsWith(word))) return 7;
  if (around.some((a) => a.startsWith(word))) return 5;
  if (word.length > 1 && label.includes(word)) return 4;
  if (word.length > 2 && words.some((w) => w.includes(word))) return 3;
  if (word.length > 1 && names.map((n) => n[0]).join('').startsWith(word)) return 3;
  return word.length > 2 && names.some((n) => inOrder(word, n)) ? 2 : 0;
}

/** Words that may be missing: "remove the background", "how do I split a clip", "circle something". */
const SMALL: ReadonlySet<string> = new Set([
  'a', 'add', 'an', 'and', 'as', 'at', 'can', 'change', 'do', 'for', 'get', 'how', 'i', 'in', 'is', 'it', 'little', 'make', 'me', 'more', 'my', 'of', 'on', 'please', 'put', 'some', 'something', 'the', 'this', 'to', 'too', 'very', 'want', 'with',
]);

/** Null when one of the typed words is nowhere to be found. */
export function score(query: string, item: Findable): number | null {
  const wanted = split(query);
  if (!wanted.length) return 0;
  const reading = read(item);
  let sum = 0;
  for (const word of wanted) {
    const got = points(word, reading);
    if (!got && !SMALL.has(word)) return null;
    sum += got;
  }
  if (!sum) return null;
  const all = plain(query).trim();
  // "Add my logo" is about the logo.
  const about = wanted.filter((word) => !SMALL.has(word)).join(' ');
  const named = [all, about].map((text) => (!text ? 0 : reading.label === text ? 8 : reading.label.startsWith(text) ? 4 : 0));
  // "Picture in picture" and "split screen" say more than their words do one by one.
  const together = wanted.length > 1 && reading.said.includes(` ${wanted.join(' ')} `) ? 6 : 0;
  // An average, so that a second word narrows the list down instead of lifting whatever has many words.
  return sum / wanted.length + together + Math.max(...named) - (item.blocked ? 3 : 0);
}

/** The best first, and in the order of the list where they fit equally well. What was used lately counts for more. `recent` holds ids, the last one used first. */
export function ranked<T extends Findable>(query: string, items: readonly T[], recent: readonly string[] = []): T[] {
  const lately = (id: string): number => {
    const at = recent.indexOf(id);
    return at < 0 ? 0 : 3 - (2 * at) / recent.length;
  };
  return items
    .map((item, i) => ({ item, i, fits: score(query, item) }))
    .filter((hit): hit is typeof hit & { fits: number } => hit.fits !== null)
    .map((hit) => ({ ...hit, fits: hit.fits + lately(hit.item.id) }))
    .sort((a, b) => b.fits - a.fits || a.i - b.i)
    .map((hit) => hit.item);
}
