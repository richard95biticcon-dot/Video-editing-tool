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
/** The same for one or several, and for both ways of writing English: "colors" is "colour". */
const form = (word: string): string => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word).replace('color', 'colour').replace(/^gray/, 'grey').replace(/^center/, 'centre');
const formed = (list: readonly string[]): string[] => [...new Set([...list, ...list.map(form)])];

/** They only say that somebody wants something: "how do I split a clip", "make it louder". Nothing else typed, they count like any other word. */
const EMPTY: ReadonlySet<string> = new Set([
  'a', 'add', 'an', 'and', 'can', 'change', 'do', 'does', 'fix', 'get', 'give', 'how', 'i', 'is', 'it', 'make', 'me', 'much', 'my', 'our', 'please', 'put', 'some', 'something', 'that', 'the', 'these', 'this', 'to', 'very', 'want', 'what',
]);
/** They count where they are, and may be missing: "fade in", "too loud". */
const SMALL: ReadonlySet<string> = new Set(['as', 'at', 'for', 'from', 'in', 'into', 'little', 'more', 'of', 'on', 'onto', 'too', 'where', 'with']);
/** What nearly everything here is about. It may be missing beside a word that says more: "rotate the video". */
const GENERAL: ReadonlySet<string> = new Set(['clip', 'clips', 'film', 'films', 'footage', 'image', 'images', 'movie', 'photo', 'photos', 'picture', 'pictures', 'shot', 'shots', 'video', 'videos']);

interface Reading {
  label: string;
  /** The label word by word, each in its one form, without the empty ones. */
  plainly: string;
  names: string[];
  initials: string;
  words: string[];
  /** The name and the words as written, to find several of them that belong together. */
  said: string;
  around: string[];
}
/** Read once: the same few hundred things are ranked again with every letter. */
const known = new WeakMap<Findable, Reading>();
function read(item: Findable): Reading {
  let reading = known.get(item);
  if (reading) return reading;
  // "Play forwards; again for faster": what follows only explains.
  const [name = '', explained = ''] = item.label.split(';');
  reading = {
    label: plain(item.label), plainly: split(item.label).filter((word) => !EMPTY.has(word)).map(form).join(' '), names: formed(split(name)), initials: split(name).map((n) => n[0]).join(''), words: formed(split(item.words ?? '')),
    said: [item.label, item.words ?? ''].map((text) => ` ${split(text).join(' ')} `).join('|'), around: formed(split(`${item.group} ${explained} ${item.detail ?? ''}`)),
  };
  known.set(item, reading);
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

function points(word: string, { label, names, initials, words, around }: Reading): number {
  if (names.includes(word)) return 12;
  // A whole word that is known here says more than the beginning of a name: "gif" is not a gift.
  if (words.includes(word)) return 10.5;
  if (names.some((n) => n.startsWith(word))) return 10;
  if (words.some((w) => w.startsWith(word))) return 7;
  if (around.some((a) => a.startsWith(word))) return 5;
  if (word.length > 1 && label.includes(word)) return 4;
  if (word.length > 2 && words.some((w) => w.includes(word))) return 3;
  if (word.length > 1 && initials.startsWith(word)) return 3;
  return word.length > 2 && names.some((n) => inOrder(word, n)) ? 2 : 0;
}

/** Null when one of the typed words is nowhere to be found. */
export function score(query: string, item: Findable): number | null {
  const typed = split(query);
  if (!typed.length) return 0;
  const reading = read(item);
  const telling = typed.filter((word) => !EMPTY.has(word));
  const wanted = telling.length ? telling : typed;
  const about = telling.filter((word) => !SMALL.has(word));
  const certain = about.filter((word) => !GENERAL.has(word));
  const needed = certain.length ? certain : about;
  let sum = 0;
  for (const word of wanted) {
    const got = Math.max(points(word, reading), points(form(word), reading));
    if (!got && needed.includes(word)) return null;
    sum += certain.length && GENERAL.has(word) ? Math.min(got, 3) : got;
  }
  if (!sum) return null;
  // "Add my logo" is about the logo, and "crop the video" about cropping.
  const names = [plain(query).trim(), about.join(' ')];
  const named = names.map((text) => (!text ? 0 : reading.label === text ? 8 : reading.label.startsWith(text) ? 4 : 0));
  if (certain.length && reading.plainly === certain.map(form).join(' ')) named.push(8);
  // "Picture in picture" and "split screen" say more than their words do one by one.
  const together = typed.length > 1 && reading.said.includes(` ${typed.join(' ')} `) ? 6 : 0;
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
