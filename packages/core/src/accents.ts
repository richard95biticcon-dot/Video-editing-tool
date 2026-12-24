/** Words between *asterisks* have the accent colour. Here they are found as they read, and what comes in their place leaves the stars in pairs. */
import { UNSPACED } from './captions';

/** As the letters are drawn, see raster/layout.ts in the engine: a star without a partner is a star. */
const PAIR = /\*(?=\S)([^*]*[^*\s])\*/g;
/** Stand for the two stars of a pair, so that nothing takes them for other stars. */
const [ON, OFF] = ['\u0001', '\u0002'];
const MARKS = `[${ON}${OFF}]*`;

const marked = (text: string): string => text.replace(PAIR, `${ON}$1${OFF}`);
const bare = (text: string): string => text.replace(/[\u0001\u0002]/g, '');
/** A pair begins and ends with a letter, and around nothing there is none. */
const starred = (text: string): string => text.replace(/\u0001(\s*)([^\u0001\u0002]*?)(\s*)\u0002/g, (_, before: string, words: string, after: string) => `${before}${words && `*${words}*`}${after}`);

/** What a person reads. */
export const unstarred = (text: string): string => bare(marked(text));

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
/** A letter or a digit of a script that has spaces between its words. Only beside one of those does a word have to end. */
const LETTER = `(?!${UNSPACED.source})[\\p{L}\\p{N}]`;

/** A web address, a mail address or the name of an account. Where words have no spaces between them, it ends with the first of those. */
const ADDRESS = new RegExp([
  `(?:https?://|www\\.)(?:(?!${UNSPACED.source})[^\\s\\u0001\\u0002])+`,
  `(?:${LETTER}|[._%+-])*@(?:${LETTER}|[._-])+`,
  `(?:${LETTER}|-)+(?:\\.(?:${LETTER}|-)+)*\\.(?:(?!${UNSPACED.source})\\p{L}){2,}(?:/(?:(?!${UNSPACED.source})[^\\s\\u0001\\u0002])*)?`,
].join('|'), 'giu');

interface Found {
  from: number;
  to: number;
  /** It is a part of an address that leads somewhere, such as "halden" in "halden.example". */
  inAddress: boolean;
}

/**
 * These words wherever they stand by themselves in a marked text: neither inside of a longer word nor of a longer number, so not "$12" in "$12.90". Chinese,
 * Japanese and Thai have no spaces that would show it, and Korean joins its endings to a word, so there they are found inside of others too.
 */
function wholeWords(words: string, flags: string): RegExp {
  const letters = words.match(/\s+|[^]/gu)!.map((c) => (/\s/.test(c) ? '\\s+' : c === '*' ? '\\*?' : c.replace(/[.+?^${}()|[\]\\]/, '\\$&')));
  const [first, last] = [words.replace(/^[\s*]+/, '').charAt(0), words.replace(/[\s*]+$/, '').slice(-1)];
  const before = UNSPACED.test(first) ? '' : `(?<!${LETTER}${MARKS})`;
  const after = UNSPACED.test(last) || HANGUL.test(last) ? '' : `(?!${MARKS}${LETTER})`;
  const [less, more] = [/^\d/.test(words) ? `(?<!\\d[.,]${MARKS})` : '', /\d$/.test(words) ? `(?!${MARKS}[.,]\\d)` : ''];
  return new RegExp(`${before}${less}${letters.join(MARKS)}${after}${more}`, flags);
}

/**
 * Finds words, in capitals or not. Where `by` is written already they are part of it, such as "Halden" in "Halden Pro", and are not found. Where it is
 * written in other capitals, all of it is.
 */
function finder(find: string, by = ''): (all: string) => Found[] {
  const own = unstarred(by);
  const [wanted, written] = [wholeWords(find, 'giu'), /[^\s*]/.test(by) && wholeWords(own, 'giu')];
  // Who looks for an address means the address.
  const address = new RegExp(ADDRESS.source, 'iu').test(find);
  const spans = (all: string, of: RegExp) => [...all.matchAll(of)].map((m) => ({ from: m.index, to: m.index + m[0].length }));
  return (all) => {
    const [addresses, done] = [address ? [] : spans(all, ADDRESS), written ? spans(all, written) : []];
    const around = (list: typeof done, hit: (typeof done)[0]) => list.find(({ from, to }) => from <= hit.from && hit.to <= to);
    return spans(all, wanted).map((hit) => around(done, hit) ?? hit)
      .filter((hit, i, list) => hit.from !== list[i - 1]?.from && (!own || bare(all.slice(hit.from, hit.to)) !== own))
      .map((hit) => ({ ...hit, inAddress: !!around(addresses, hit) }));
  };
}

/** A text as it reads, cut where these words begin and end: every second piece says them. Where `by` stands already there is no cut. */
export function piecesAround(text: string, find: string, by?: string): string[] {
  const all = marked(text);
  const hits = /[^\s*]/.test(find) ? finder(find, by)(all) : [];
  const shown = hits.some((h) => !h.inAddress) ? hits.filter((h) => !h.inAddress) : hits;
  return [0, ...shown.flatMap((h) => [h.from, h.to])].map((from, i, cuts) => bare(all.slice(from, cuts[i + 1])));
}

/** Where words were taken out of a marked text. */
const GONE = '\u0003';

/** Closes a text up where words went: no line, no blank and no pair of stars stays behind for nothing. */
const closedUp = (text: string): string => text
  .replace(/\u0001([\s\u0003]*)\u0002/g, '$1')
  .replace(/\u0001([\s\u0003]+)/g, '$1\u0001').replace(/([\s\u0003]+)\u0002/g, '\u0002$1')
  .replace(/(^|\n)[^\S\n]*\u0003[^\S\n]*(\n|$)/g, (_, before: string, after: string) => (before && after ? '\n' : ''))
  .replace(/([^\S\n]?)\u0003([^\S\n]?)/g, (found, before: string, after: string, at: number, all: string) => {
    const [last, next] = [all[at - 1] ?? '\n', all[at + found.length] ?? '\n'];
    return last === '\n' || next === '\n' || (!after && /[,.;:!?)]/.test(next)) ? '' : before && after ? ' ' : before + after;
  });

/**
 * Puts other words in the place of these, unless they are written there already. They stay coloured where all of these were, and else they bring stars of
 * their own. A name inside of an address is left alone, because another address leads somewhere else; `left` hears of it.
 */
export function swapper(find: string, by: string, swapped: () => void = () => {}, left: () => void = () => {}): (text: string) => string {
  if (!/[^\s*]/.test(find)) return (text) => text.split(find).join(by);
  const [hits, own] = [finder(find, by), /[^\s*]/.test(by) ? marked(by) : GONE];
  return (text) => {
    const all = marked(text);
    const lit = (at: number) => at > 0 && all.lastIndexOf(ON, at - 1) > all.lastIndexOf(OFF, at - 1);
    let [out, done] = ['', 0];
    for (const { from, to, inAddress } of hits(all)) {
      (inAddress ? left : swapped)();
      if (inAddress) continue;
      const found = all.slice(from, to);
      out += all.slice(done, from) + (bare(found) === found && bare(own) === own ? own : `${lit(from) ? OFF : ''}${own}${lit(to) ? ON : ''}`);
      done = to;
    }
    return starred(own === GONE && done ? closedUp(out + all.slice(done)) : out + all.slice(done));
  };
}
