/**
 * Numbers somebody says, offered as a graphic at that moment. Every word on it was said, and a number keeps the value it was said with. What would
 * say something else without the rest of its sentence is left out: a missing offer costs nothing, a wrong one in an ad does.
 */
import { isFiller } from './captions';
import { CHART_BEGINS, cardSeconds, cardTroubles, readChart, readFigure, type Figure } from './cards';
import { sentences } from './transcripts';
import type { TranscriptWord } from './types';

export interface SpokenNumber {
  /** Seconds, on the clock of the words: from the first word of the number to its last, and the end of its sentence. */
  start: number;
  end: number;
  until: number;
  /** The sentence, as it was said. */
  said: string;
  /** The number, as it is written on the graphic. */
  number: string;
  template: 'number' | 'ring' | 'bars';
  fields: Record<string, string>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Words that matter

const set = (words: string): ReadonlySet<string> => new Set(words.split(' '));
const SMALL = new Map('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((word, i) => [word, i]));
const TENS = new Map('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((word, i) => [word, (i + 2) * 10]));
const SCALES = new Map([['hundred', 100], ['thousand', 1e3], ['million', 1e6], ['billion', 1e9]]);
const PERCENT = /^(?:(?:percent|per cent|prozent|procent|pour cent|por ciento)\b|%)/;
const MONEY = new Map([['dollar', '$'], ['dollars', '$'], ['bucks', '$'], ['euro', '€'], ['euros', '€']]);
const DIGITS = /^([$€£¥₹])?(\d+(?:[.,’'\u202f]\d+)*)(%|€|k|m|bn|b|x)?$/i;

/** After these a number is a name: "step 3", "day 30". */
const NAMES = set('number no nr episode step part chapter version day week month year page question lesson tip level phase round room season size grade type model section unit flight gate channel bus route highway top stage class option row volume act scene take hook rule reason item');
const MONTHS = set('january february march april may june july august september october november december januar februar märz mai juni juli oktober dezember');
/** Before a number, these make it a guess, or less than nothing. */
const VAGUE = set('few couple several half quarter minus negative plus between');
const RANGE = set('to or bis oder');
/** Before one of these, a number does not say what it counts. */
const PLAIN = set("a an the of in on at to for from by with and or but is are was were be been it i you he she we they this that these those my your our their his her its it's as if then than so not no per each every now today here there something odd plus am pm a.m p.m o'clock uhr");
/** Without these a sentence says something else. */
const CHANGES = /\b(?:not|never|no|nobody|none|nothing|neither|without|if|unless|until|whether|could|would|might|maybe|perhaps|should|imagine|suppose|except|instead|wrong|false|myth|lie|nicht|nie|kein\w*|ohne|wenn|falls|würde\w*|könnte\w*|pas|jamais|sans|si|nunca|sin)\b|n['’]t\b/i;
const MOVES = /\b(?:w[eo]nt|go(?:es|ing)?|gr[eo]w\w*|r[oi]se\w*|risen|dropp?\w*|f[ea]ll\w*|cut\w*|jump\w*|increas\w*|decreas\w*|reduc\w*|improv\w*|shr[aiu]nk\w*|climb\w*|mov\w*|took|taken?|brought|got|gotten|scal\w*|lower\w*|rais\w*|slash\w*|up|down)\b/i;
/** A thought can end before one of these. */
const JOINS = set('and but because so which while who und aber weil');
/** Said out of habit at the start of a sentence. On a graphic they lead nowhere. */
const OPENERS = /^(?:(?:and|but|so(?! (?:far|many|much|few))|because|also|then|honestly|actually|basically|i mean|you know|did you know(?: that)?|okay|ok|yeah|und|aber)\b,?\s*|(?:look|listen|see|now|well|yes)\s*,\s*)+/i;
/** What makes a number more or less than it is stays with it. */
const ABOUT = /(?:\b(?:more than|less than|fewer than|at least|at most|up to|as many as|almost|nearly|over|under|about|around|roughly|only|just|by|above|below|mehr als|fast|über|rund|etwa)\b\s*)+$/i;

const EDGES = /^[^\p{L}\p{N}$€£¥₹%]+|[^\p{L}\p{N}$€£¥₹%]+$/gu;
const STOP = /[,;:.!?…–—]["”’)]*$/;

// ---------------------------------------------------------------------------------------------------------------------
// Numbers

interface Token {
  raw: string;
  text: string;
  /** Which word of the sentence it belongs to. */
  word: number;
  /** Something ends after it. */
  stop: boolean;
}

/** "Seventy-three" are two numbers to add up, "two-week" is one word. A dash on its own is none. */
function tokensOf(words: readonly TranscriptWord[]): Token[] {
  return words.flatMap(({ text }, word) => {
    const raw = text.normalize('NFKC').replace(EDGES, '');
    const parts = raw.split('-');
    const all = parts.length > 1 && parts.every((part) => [SMALL, TENS, SCALES].some((known) => known.has(part.toLowerCase()))) ? parts : [raw];
    return raw ? all.map((part, i) => ({ raw: part, text: part.toLowerCase(), word, stop: i === all.length - 1 && STOP.test(text) })) : [];
  });
}

const grouped = (value: number): string => String(value).replace(/\B(?=(\d{3})+$)/g, ',');
/** Digits for what was said in words. Millions stay a word, as they do on a poster. */
function written(value: number): string {
  const scale = [...SCALES].findLast(([, worth]) => worth >= 1e6 && value >= worth && value % (worth / 100) === 0);
  return scale ? `${value / scale[1]} ${scale[0]}` : Number.isInteger(value) ? grouped(value) : String(value);
}

/** An English number in words: "two hundred and fifty thousand", "one point two million", "three and a half". */
function inWords(tokens: Token[], from: number): { value: number; next: number } | null {
  let [total, current, next, least] = [0, 0, from, Infinity];
  const at = (i: number): string => (i === from || !tokens[i - 1]?.stop ? (tokens[i]?.text ?? '') : '');
  if (at(next) === 'a' && SCALES.has(at(next + 1))) [current, next] = [1, next + 1];
  else if (!SMALL.has(at(next)) && !TENS.has(at(next))) return null;
  for (let open = true; ; next++) {
    const word = at(next);
    const [small, tens, scale] = [SMALL.get(word), TENS.get(word), SCALES.get(word)];
    if (small !== undefined && (open || (small > 0 && small < 10 && current % 100 >= 20 && current % 10 === 0))) [current, open] = [current + small, false];
    else if (tens && open) [current, open] = [current + tens, false];
    else if (scale === 100 && current > 0 && current < 100) [current, open] = [current * 100, true];
    else if (scale && scale > 100 && current > 0 && scale < least) [total, current, least, open] = [total + current * scale, 0, scale, true];
    else if (word === 'and' && open && next > from && (SMALL.get(at(next + 1)) || TENS.has(at(next + 1)))) continue;
    else if (word === 'point' && SMALL.has(at(next + 1))) {
      let part = '';
      while ((SMALL.get(at(next + 1)) ?? 10) < 10) part += SMALL.get(at(++next));
      [current, open] = [Number(`${current}.${part}`), false];
    } else if (word === 'and' && at(next + 1) === 'a' && at(next + 2) === 'half') [total, current, next, open] = [total + (current ? 0 : least / 2), current && current + 0.5, next + 2, false];
    else break;
  }
  return { value: Math.round((total + current) * 1000) / 1000, next };
}

/** Digits, or a number in words, with nothing but what is written onto it. */
function plainAt(tokens: Token[], from: number): { lead: string; number: string; tail: string; next: number } | null {
  if (!tokens[from]) return null;
  const digits = DIGITS.exec(tokens[from].raw);
  if (digits) return { lead: digits[1] ?? '', number: digits[2]!, tail: digits[3] ?? '', next: from + 1 };
  const spelled = inWords(tokens, from);
  return spelled && { lead: '', number: written(spelled.value), tail: '', next: spelled.next };
}

interface Found {
  /** First and last token. */
  from: number;
  to: number;
  text: string;
  figure: Figure;
  /** It does not say what it is, so the word after it has to. */
  bare: boolean;
}

/** The number that begins at this token, with the unit that belongs to it. */
function numberAt(tokens: Token[], from: number): Found | null {
  const plain = plainAt(tokens, from);
  if (!plain) return null;
  let { lead, number, tail, next } = plain;
  /** The words after it, as far as nothing ends before them. */
  const peek = (count: number): string => {
    const out: string[] = [];
    for (let i = next; i < next + count && tokens[i] && !tokens[i - 1]!.stop; i++) out.push(tokens[i]!.text);
    return out.join(' ');
  };
  const scale = SCALES.get(peek(1));
  if (scale && !tail) [number, next] = [scale < 1e6 && Number.isInteger(Number(number) * scale) ? grouped(Number(number) * scale) : `${number} ${peek(1)}`, next + 1];
  if (!lead && !tail) {
    const [percent, money] = [PERCENT.exec(peek(2))?.[0], MONEY.get(peek(1))];
    if (percent) [tail, next] = ['%', next + percent.split(' ').length];
    // "29 Euro" is German, where the sign comes last.
    else if (money) [lead, tail, next] = tokens[next]!.raw === 'Euro' ? ['', ' €', next + 1] : [money, '', next + 1];
  }
  let [text, bare] = [lead + number + tail, !lead && !/[%€x]/i.test(tail)];
  const link = bare && !tail && /^(?:out of|in|von)\b/.exec(peek(2))?.[0];
  const whole = link && plainAt(tokens, next + link.split(' ').length);
  if (whole && !whole.lead && !whole.tail && Number(whole.number.replace(/\D/g, '')) > 1) {
    const share = readFigure(`${number} ${link} ${whole.number}`);
    const after = tokens[whole.next - 1]!.stop ? '' : (tokens[whole.next]?.text ?? '');
    // "3 in 5 minutes" are not a part of five.
    if (share?.share && readFigure(`${whole.number} ${after}`)?.unit !== 'time') [text, next, bare] = [share.text, whole.next, false];
  }
  if (bare && !tail && peek(1).length > 2 && readFigure(`${number} ${peek(1)}`)?.unit === 'time') [text, next, bare] = [`${number} ${tokens[next]!.raw}`, next + 1, false];
  const figure = readFigure(text);
  return figure && { from, to: next - 1, text, figure, bare };
}

/** Whether it is a guess, a range, a date or the name of something, or too small to be worth a graphic. */
function isNoAmount(words: readonly TranscriptWord[], tokens: Token[], all: Found[], { from, to, text, figure, bare }: Found): boolean {
  const before = tokens[from - 1]?.stop ? '' : (tokens[from - 1]?.text ?? '');
  const after = tokens[to]!.stop ? '' : (tokens[to + 1]?.text ?? '');
  const other = (at: number) => all.find((found) => found.from === at || found.to === at);
  const loose = tokens[from]!.text === 'a';
  if (VAGUE.has(before) || other(from - 1) || other(to + 1) || (RANGE.has(after) && other(to + 2)) || (RANGE.has(before) && other(from - 2))) return true;
  if (before === 'and' && tokens[(other(from - 2)?.from ?? 0) - 1]?.text === 'between') return true;
  // Ages, and prices in two parts.
  if (/old$/.test(after) || tokens.slice(to + 1, to + 5).some((token) => token.text === 'cents')) return true;
  if (/^100\s?%$/.test(text)) return !after || /^(?:sure|certain|agree\w*|right|correct|with|on|behind|honest|there|worth|sicher)$/.test(after);
  if (loose && (figure.unit === 'time' || /^(?:times|reasons|things|ways|questions)$/.test(after))) return true;
  if (!bare) return figure.digits === 0 || (figure.digits === 1 && figure.unit === 'time');

  const year = /^\d{4}$/.test(text) || !/\d/.test(tokens[from]!.raw) ? figure.value >= 1900 && figure.value < 2100 : false;
  const word = tokens[from]!.word;
  const name = words[word - 1]?.text ?? '';
  return figure.value < (/^(?:times|stars|mal|sterne)$/.test(after) ? 2 : 10) || !after || PLAIN.has(after) || NAMES.has(before) || MONTHS.has(before) || MONTHS.has(after) || /^[248]k$/i.test(text)
    || (year && (figure.value % 100 > 0 || !after.endsWith('s') || /^(?:in|since|by|until|from|of|the|before|after|around)$/.test(before)))
    // "Model 3", "iPhone 15".
    || (!STOP.test(name) && name !== 'I' && (word > 1 ? /\p{Lu}/u : /.\p{Lu}/u).test(name));
}

/** Which of several numbers a sentence is about. */
const weight = ({ figure: { share, unit, value }, bare }: Found): number => (share !== null ? 4 : bare ? (value < 10 ? 3 : 2 + Math.log10(value) / 20) : unit === 'time' ? 1 : 3);

// ---------------------------------------------------------------------------------------------------------------------
// Graphics

/** Longer than the first and a text ends with its thought. The second is what a graphic has room for. */
const LENGTH = { label: [40, 56], text: [40, 96] } as const;
const [LONGEST_NAME, LONGEST_TITLE] = [60, 78];

const upper = (text: string): string => text.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

function inSentence(words: readonly TranscriptWord[]): SpokenNumber[] {
  const joined = (from: number, to: number): string => words.slice(from, to).map((w) => w.text.trim()).join(' ').replace(/\s+/g, ' ');
  /** Words as they stand on a graphic, without what is left over at the end. */
  const line = (from: number, to: number): string => joined(from, to).replace(/[\s,;:.!?…–—-]+$/, '').trim();
  const opening = (from: number, to: number): string => upper(joined(from, to).replace(OPENERS, '').replace(/[\s,;:.!?…–—-]+$/, '').trim());
  const said = line(0, words.length);
  const tokens = tokensOf(words);
  const all: Found[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const found = numberAt(tokens, i);
    if (found) all.push(found);
    i = found?.to ?? i;
  }
  // A question says nothing, unless it only asks whether one knew.
  if (!all.length || (/\?["”’)]*$/.test(words.at(-1)!.text) && !/^(?:(?:and|so|but)\s+)?did you know\b/i.test(said))) return [];

  const [first, after] = [(n: Found) => tokens[n.from]!.word, (n: Found) => tokens[n.to]!.word + 1];
  /** Whether one thought ends and another begins before this word. */
  const ends = (i: number): boolean => i > 0 && (STOP.test(words[i - 1]!.text) || JOINS.has((words[i]?.text ?? '').toLowerCase().replace(EDGES, '')));
  const places = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i).filter((i) => i === from || i === to || ends(i));
  /** The most of a stretch that has room, by where it begins or ends. Null when what is cut off would change what is said. */
  const fitting = (options: number[], text: (at: number) => string, lost: (at: number) => string, [usual, most]: readonly [number, number]): string | null => {
    const whole = text(options[0]!);
    const kept = [usual, most].map((room) => options.find((at) => text(at) && text(at).length <= room)).find((at) => at !== undefined);
    if (kept !== undefined && !CHANGES.test(lost(kept))) return text(kept);
    return whole.length <= most ? whole : null;
  };
  /** What comes before a number, at least the words that make it more or less than it is. */
  const ahead = (from: number, to: number): string | null => {
    const about = upper(ABOUT.exec(line(from, to))?.[0].trim() ?? '');
    return fitting(places(from, to), (at) => (at === to ? about : opening(at, to)), (at) => line(from, at), LENGTH.label) ?? (CHANGES.test(line(from, to)) ? null : about);
  };
  const behind = (from: number, to: number): string | null => fitting(places(from, to).reverse(), (at) => line(from, at), (at) => line(at, to), LENGTH.text);
  /** The name of a bar: one thought, before its number or after it. */
  const naming = (from: number, to: number, inFront: boolean): string | null => {
    const all = places(from, to);
    const at = inFront ? all.findLast((i) => i < to && opening(i, to)) ?? from : (all[1] ?? to);
    const [name, lost] = inFront ? [opening(at, to), line(from, at)] : [line(from, at), line(at, to)];
    return CHANGES.test(lost) || name.length > LONGEST_NAME ? null : upper(name.replace(/^(?:of|der|des)\s+/i, '').replace(/\s+(?:and|but|while|und|aber|only|just)$/i, ''));
  };

  const make = (from: Found, to: Found, number: string, template: SpokenNumber['template'], fields: Record<string, string>): SpokenNumber =>
    ({ start: words[first(from)]!.start, end: words[after(to) - 1]!.end, until: words.at(-1)!.end, said, number, template, fields });
  /** A chart whose lines come out as they are meant. A name with a number in it can be read in another way. */
  const chart = (kind: 'ring' | 'bars', title: string, rows: { name: string; number: string; picked?: boolean }[]): Record<string, string> | null => {
    const fields = { title, data: rows.map((row) => `${row.picked ? '* ' : ''}${row.name} ${row.number}`).join('\n') };
    const read = readChart(fields.data).rows;
    const right = read.length === rows.length && read.every((row, i) => row.label === rows[i]!.name && row.figures[0]?.text === rows[i]!.number);
    return right && !cardTroubles({ template: kind, width: 1, fields }).length ? fields : null;
  };

  // "We went from 12 orders a day to 140": two bars.
  for (const [i, a] of all.entries()) {
    const b = all[i + 1];
    if (!b || tokens[a.from - 1]?.text !== 'from' || tokens[b.from - 1]?.text !== 'to' || b.from - a.to > 7 || !MOVES.test(line(0, first(a)))) continue;
    // "From 30 to 5 percent" are both percent.
    const unit = /^([$€£¥₹]?)[\d.,]+(.*)$/.exec(b.text);
    const was = a.bare && !b.bare && unit ? `${unit[1]}${a.text}${unit[2]}` : a.text;
    const title = opening(0, words.length);
    const fields = title.length <= LONGEST_TITLE && chart('bars', title, [{ name: 'From', number: was }, { name: 'To', number: b.text, picked: true }]);
    return fields ? [make(a, b, `${was} to ${b.text}`, 'bars', fields)] : [];
  }

  const good = all.filter((found) => !isNoAmount(words, tokens, all, found));
  // "62% said it does not leak and 48% said it stays hot": a bar for each, named by the words after it, or before it.
  if (good.length > 1 && good.length <= 5 && good.every((n) => n.text.endsWith('%'))) {
    const inFront = good.slice(0, -1).every((n) => ends(after(n))) && after(good.at(-1)!) === words.length;
    const names = good.map((n, i) => (inFront ? naming(i ? after(good[i - 1]!) : 0, first(n), true) : tokens[n.to]!.stop ? null : naming(after(n), good[i + 1] ? first(good[i + 1]!) : words.length, false)));
    const title = inFront ? '' : ahead(0, first(good[0]!));
    // One word on its own, such as "with", is no title.
    const fields = title !== null && names.every(Boolean) && chart('bars', title.includes(' ') || CHANGES.test(title) ? title : '', names.map((name, i) => ({ name: name!, number: good[i]!.text })));
    return fields ? [make(good[0]!, good.at(-1)!, good.map((n) => n.text).join(', '), 'bars', fields)] : [];
  }

  // With the end of a thought between them, each number gets its own part of the sentence. Without, the strongest is shown, and the others are in its words.
  const groups: Found[][] = [];
  for (const n of good) {
    const last = groups.at(-1)?.at(-1);
    if (last && !places(after(last), first(n)).some(ends)) groups.at(-1)!.push(n);
    else groups.push([n]);
  }
  if (groups.length > 1 && CHANGES.test(said)) return [];
  return groups.flatMap((group, i) => {
    const [previous, next] = [groups[i - 1]?.at(-1), groups[i + 1]?.[0]];
    const from = previous ? places(after(previous), first(group[0]!)).findLast(ends)! : 0;
    const to = next ? places(after(group.at(-1)!), first(next)).find(ends)! : words.length;
    const n = group.reduce((a, b) => (weight(b) > weight(a) ? b : a));
    const [label, text] = [ahead(from, first(n)), behind(after(n), to)];
    // "Over 90 days" says nothing without the rest of its sentence.
    if (label === null || text === null || !/\p{L}/u.test(label + text) || (groups.length > 1 && !`${label} ${text}`.trim().includes(' '))) return [];
    const share = / (?:out of|in|von) /.test(n.text) || (n.text.endsWith('%') && /^(?:of|der|des|von|de|des)\b/i.test(text));
    const ring = share && text ? chart('ring', label, [{ name: text, number: n.text }]) : null;
    return [make(n, n, n.text, ring ? 'ring' : 'number', ring ?? { label, value: n.text, text })];
  });
}

/** The numbers in what is said, in the order they are said. Digits in every language, numbers in words in English. */
export const spokenNumbers = (words: readonly TranscriptWord[]): SpokenNumber[] =>
  sentences(words.filter((word) => !isFiller(word.text)), { maxWords: 200 }).flatMap((sentence) => inSentence(sentence.words));

export interface SpokenCard {
  template: SpokenNumber['template'];
  /** Seconds. */
  at: number;
  duration: number;
  fields: Record<string, string | number>;
}

/** How long a number stands at least, when another one follows it closely. */
const LEAST = 1.2;
const thousandth = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/**
 * Where their graphics go, ready for `add_card`: each counts while its number is said, and stays until the sentence is over and it could be read,
 * or the next one comes. `length` is that of the video in seconds, which none of them makes longer.
 */
export const spokenCards = (numbers: readonly SpokenNumber[], length = Infinity): SpokenCard[] => numbers.map(({ start, end, until, template, fields }, i) => {
  const at = thousandth(Math.max(0, start - CHART_BEGINS));
  const all = { ...fields, build: Math.round(Math.min(1.5, Math.max(0.5, end - start)) * 10) / 10 };
  const next = numbers[i + 1] ? Math.max(LEAST, numbers[i + 1]!.start - CHART_BEGINS - at) : Infinity;
  return { template, at, duration: thousandth(Math.min(10, next, length - at, Math.max(cardSeconds({ template, width: 1, fields: all }), until - at + 0.4))), fields: all };
});
