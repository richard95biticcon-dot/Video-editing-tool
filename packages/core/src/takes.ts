/**
 * Tells takes apart: which lines were said again, which were only begun, and which were meant for the people behind the camera. Judged by
 * the words alone, so that it works on this computer and for free. Every verdict has a reason that a person can check and overrule.
 */
import { isFiller } from './captions';
import type { Sentence } from './transcripts';
import type { TranscriptWord } from './types';

export interface TakeWord extends TranscriptWord {
  /** Position in the transcript of its recording. */
  index: number;
}

export interface Take extends Sentence<TakeWord> {
  assetId: string;
}

export interface Judged extends Take {
  /** Why it is better left out. Undefined for a line to keep. */
  out?: string;
  /** Position, in the list that was judged, of the take that is kept instead. */
  instead?: number;
}

export const SAID_AGAIN = 'Said again later';
export const SAID_BETTER = 'Said better before';
export const FALSE_START = 'False start';
export const BROKEN_OFF = 'Broken off';
export const TO_THE_CREW = 'Not meant for the video';

const SHORT_FORMS: [RegExp, string][] = [[/^can't$/, 'can not'], [/^won't$/, 'will not'], [/n't$/, ' not'], [/'re$/, ' are'], [/'ll$/, ' will'], [/'ve$/, ' have'], [/'m$/, ' am'], [/'d$/, ' would'], [/'s$/, ' is']];

/** The words that count when two lines are compared: no fillers, no punctuation, no short forms. */
export function essence(words: readonly Pick<TranscriptWord, 'text'>[]): string[] {
  return words.flatMap(({ text }) => {
    if (isFiller(text)) return [];
    const word = text.normalize('NFKC').toLowerCase().replace(/’/g, '\'').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const form = SHORT_FORMS.find(([pattern]) => pattern.test(word));
    return (form ? word.replace(...form) : word).split(' ').filter(Boolean);
  });
}

/** How many words two lines have in common, in the same order. */
export function common(a: readonly string[], b: readonly string[]): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (const word of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next.push(word === b[j - 1] ? row[j - 1]! + 1 : Math.max(row[j]!, next[j - 1]!));
    row = next;
  }
  return row[b.length]!;
}

const COUNTING = /^(?:\d.*|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|last)$/;

/**
 * Two goes at the same line. Short ones have to be the same word for word: "Yes." and "Yes, but" are two different answers. Lines that count
 * on, such as "Step one is" and "Step two is", are built alike on purpose.
 */
export function sameLine(a: readonly string[], b: readonly string[]): boolean {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (a.filter((w) => COUNTING.test(w)).join() !== b.filter((w) => COUNTING.test(w)).join()) return false;
  if (short.length < 3) return false;
  if (short.length < 5) return short.length === long.length && short.every((word, i) => word === long[i]);
  return short.length >= long.length * 0.65 && common(short, long) >= long.length * 0.7;
}

/** Whether `a` is the beginning of `b` and stops there. */
export function onlyBegins(a: readonly string[], b: readonly string[]): boolean {
  if (a.length < 2 || b.length < a.length + 2 || a[0] !== b[0]) return false;
  return common(a, b.slice(0, a.length + 1)) >= Math.max(2, Math.ceil(a.length * 0.8));
}

const FINISHED = /[.!?]["”’)]*$/;
const TRAILS_OFF = /(?:[-–—,]|\.\.\.|…)["”’)]*$/;
/** No sentence stops here, whatever sign the transcriber put behind it. */
const HANGS = /\b(?:the|an?|of|and|or|but|because|than|if|my|your|our|their|every|very)["”’)]*[.!?]["”’)]*$/i;
const finished = (take: Take): boolean => FINISHED.test(take.text) && !TRAILS_OFF.test(take.text) && !HANGS.test(take.text);

/** So many words that are the very beginning of a much longer line nearby are another go at it, with a full stop or without. */
const ENOUGH = 5;
/** The same words without a stumble among them: "with, uh, with free shipping". The sound in between is often written down as a word. */
const smoothed = (words: readonly string[]): string[][] => words.flatMap((word, i) => [1, 2].filter((n) => words[i + n] === word).map((n) => words.toSpliced(i, n)));
const isBegun = (take: Take, a: readonly string[], b: readonly string[]): boolean => (!finished(take) && onlyBegins(a, b))
  || [a, ...smoothed(a)].some((said) => said.length >= ENOUGH && onlyBegins(said, b) && said.every((word, i) => word === b[i]) && !sameLine(said, b));

const CREW = [
  /^(?:(?:ok(?:ay)?|alright|right|sorry|wait|no|hold on|one second)\s)*(?:let (?:me|us|is)|i will|(?:can|could) (?:i|we)|i am going to|gonna|shall we|we will)?\s?(?:start|try|do|say|take|go|run)\s(?:(?:that|this)(?: one)?|it|the line)?\s?(?:over|again|from the top|one more time|once more)$/,
  /^(?:ok(?:ay)?\s)?take\s(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)$/,
  /^(?:sorry\s)?(?:scratch|cut|forget|delete)\s(?:that|this|it)(?:\sout)?$/,
  /^(?:and\s)?(?:is|are)\s(?:it|this|we|you)\s(?:recording|rolling|on|filming)$/,
  /^(?:sorry\s)?(?:one more time|once more|from the top|again|my bad|sorry about that|sorry|oops|damn it|and action|action|rolling)$/,
];
const toTheCrew = (words: readonly string[]): boolean => words.length > 0 && words.length <= 10 && CREW.some((pattern) => pattern.test(words.join(' ')));

/** Can be a line of the video as well, so it only counts between two goes at one and the same line. */
const REMARK = /^(?:(?:no|oh|ah|ok(?:ay)?|sorry|wait|hmm)\s?)*(?:(?:(?:that|this|it) (?:was|is)|i (?:was|am|went)) (?:(?:(?:way|much|a bit|a little) )?too \w+|wrong|not (?:it|good|right|great)|bad|terrible|no good)|i (?:messed|screwed) (?:(?:that|this|it) )?up|hold on|one (?:second|moment)|give me a (?:second|moment))?$/;

/** Seconds of silence in which somebody notices the slip. */
const NOTICES = 0.3;

/** The words before the slip in "I drank four coffees and (silence) sorry, again". Null for a line without one. */
function beforeSlip({ words }: Take): string[] | null {
  const at = words.findIndex((word, i) => i > 1 && word.start - words[i - 1]!.end >= NOTICES && toTheCrew(essence(words.slice(i))));
  return at < 0 ? null : essence(words.slice(0, at));
}

/** Lines this far apart in one recording are meant: a call to action often comes twice. */
const REACH = 150;
const LINES = 14;

/** Goes through lines in the order they were recorded. Lines from different recordings are always compared, because every take can be a file. */
export function judgeTakes(takes: readonly Take[]): Judged[] {
  const words = takes.map((t) => essence(t.words));
  const sets = words.map((w) => new Set(w));
  /** A quick look before the slow comparison: hours of talk have thousands of lines. */
  const alike = (i: number, j: number): boolean => {
    const [small, large] = sets[i]!.size < sets[j]!.size ? [sets[i]!, sets[j]!] : [sets[j]!, sets[i]!];
    let shared = 0;
    for (const word of small) if (large.has(word)) shared++;
    return shared >= small.size * 0.6;
  };
  const out: Judged[] = takes.map((t) => ({ ...t }));
  const near = (i: number, j: number): boolean => takes[i]!.assetId !== takes[j]!.assetId || (j - i <= LINES && takes[j]!.start - takes[i]!.end <= REACH);
  /** Two people may say the same thing to each other, and a line that is used twice on purpose is not another take. */
  const together = (i: number, j: number): boolean => near(i, j) && (takes[i]!.speaker ?? '') === (takes[j]!.speaker ?? '') && !(takes[i]!.assetId === takes[j]!.assetId && takes[i]!.words[0]!.index === takes[j]!.words[0]!.index);

  takes.forEach((take, i) => {
    if (!words[i]!.length) out[i]!.out = 'Nothing but a filler sound';
    else if (toTheCrew(words[i]!)) out[i]!.out = TO_THE_CREW;
    else {
      const said = beforeSlip(take);
      const next = takes.findIndex((_, j) => j > i && j <= i + 3 && together(i, j) && (isBegun(take, words[i]!, words[j]!) || (said && (onlyBegins(said, words[j]!) || sameLine(said, words[j]!)))));
      if (next >= 0) Object.assign(out[i]!, { out: FALSE_START, instead: next });
    }
  });

  const group = takes.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
  for (let i = 0; i < takes.length; i++) {
    if (out[i]!.out) continue;
    for (let j = i + 1; j < takes.length; j++) {
      if (!out[j]!.out && together(i, j) && alike(i, j) && sameLine(words[i]!, words[j]!)) group[root(j)] = root(i);
    }
  }
  const groups = new Map<number, number[]>();
  takes.forEach((_, i) => { if (!out[i]!.out) groups.set(root(i), [...(groups.get(root(i)) ?? []), i]); });
  for (const members of groups.values()) {
    const best = bestOf(members, takes, words);
    for (const i of members) if (i !== best) Object.assign(out[i]!, { out: i < best ? SAID_AGAIN : SAID_BETTER, instead: best });
  }

  // Broken off for good: it begins like a whole line nearby and nothing follows. A finished sentence is never judged this way.
  takes.forEach((take, i) => {
    if (out[i]!.out || finished(take)) return;
    const whole = takes.findIndex((_, j) => j !== i && !out[j]!.out && together(Math.min(i, j), Math.max(i, j)) && onlyBegins(words[i]!, words[j]!));
    if (whole >= 0) Object.assign(out[i]!, { out: whole > i ? FALSE_START : BROKEN_OFF, instead: whole });
  });
  // "No, that was too fast": what follows is the line before it once more.
  out.forEach((line, i) => { if (!line.out && REMARK.test(words[i]!.join(' ')) && (out[i - 1]?.instead ?? -1) > i) line.out = TO_THE_CREW; });
  return out;
}

/** The last take that is whole and was said without stumbling. When none is, the last of the longest. */
function bestOf(members: readonly number[], takes: readonly Take[], words: readonly string[][]): number {
  const longest = Math.max(...members.map((i) => words[i]!.length));
  const stumbles = (i: number) => restartsIn(takes[i]!.words).length + takes[i]!.words.filter((w) => isFiller(w.text)).length;
  const whole = members.filter((i) => words[i]!.length >= longest * 0.85 && !TRAILS_OFF.test(takes[i]!.text));
  const clean = whole.filter((i) => stumbles(i) <= Math.min(...whole.map(stumbles)) + 1);
  return clean.at(-1) ?? whole.at(-1) ?? members.findLast((i) => words[i]!.length === longest)!;
}

/**
 * The order in which kept lines are told: a line takes the place of its first take. When somebody goes back two sentences and says them
 * again, what was never repeated stays where it belongs.
 */
export function inOrder(judged: readonly Judged[]): number[] {
  const place = judged.map((_, i) => i);
  judged.forEach((line, i) => { if (line.instead !== undefined) place[line.instead] = Math.min(place[line.instead]!, i); });
  // Dropped takes stand right before the one that is kept.
  const spot = (i: number): number => { const { instead } = judged[i]!; return instead === undefined ? place[i]! : place[instead]!; };
  return judged.map((_, i) => i).sort((a, b) => spot(a) - spot(b) || Number(judged[a]!.out === undefined) - Number(judged[b]!.out === undefined) || a - b);
}

/** Doubled small words are always a stumble. Doubled big ones can be meant: "very, very good". */
const SMALL = new Set(['the', 'a', 'an', 'i', 'to', 'and', 'of', 'in', 'on', 'we', 'you', 'it', 'is', 'was', 'he', 'she', 'they', 'my', 'your', 'our', 'this', 'if', 'but', 'so', 'for', 'with', 'at', 'as', 'be', 'are', 'there', 'when', 'what', 'because']);

/** Positions of words said twice in a row inside a line, as in "the best, the best way": the first go of each. */
export function restartsIn(words: readonly TranscriptWord[]): { from: number; to: number }[] {
  const bare = words.map((w) => w.text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''));
  const out: { from: number; to: number }[] = [];
  for (let i = 0; i < words.length; ) {
    const most = Math.min(8, Math.floor((words.length - i) / 2));
    let length = 0;
    for (let n = most; n >= 1 && !length; n--) {
      const doubled = bare.slice(i, i + n).every((word, k) => word !== '' && !/\d/.test(word) && word === bare[i + n + k]);
      // A sentence that ends in between makes it two sentences, not one go and another.
      if (doubled && (n > 1 || SMALL.has(bare[i]!)) && !words.slice(i, i + n).some((w) => FINISHED.test(w.text))) length = n;
    }
    if (length) out.push({ from: i, to: i + length - 1 });
    i += length || 1;
  }
  return out;
}
