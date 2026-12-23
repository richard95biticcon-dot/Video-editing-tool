/**
 * How a finished ad is built: what each part of it is there for, how long it takes, and how many shots and words it needs. What the ad says, shows and is
 * called is no part of it, so that somebody else's product can go in.
 */
import type { BeatRole } from './marketing/types';
import { sentences } from './transcripts';
import type { TranscriptWord } from './types';

export interface Film {
  seconds: number;
  /** Seconds at which another shot begins. */
  cuts: readonly number[];
  words: readonly TranscriptWord[];
  /** The words are English, so single ones of them can give a beat away. */
  english: boolean;
}

/** Where a beat begins, and what it is there for. */
export interface BeatMark {
  at: number;
  role: BeatRole;
}

export type FilmBeat<M extends BeatMark = BeatMark> = Omit<M, 'at'> & { seconds: number; counted: { shots: number; words: number } };

const nearest = (all: readonly number[], at: number, within: number): number | undefined =>
  all.filter((x) => Math.abs(x - at) <= within).reduce<number | undefined>((best, x) => (best === undefined || Math.abs(x - at) < Math.abs(best - at) ? x : best), undefined);

/** Seconds that a beat lasts at least. Whatever is shorter belongs to the one before it. */
const SHORTEST = 0.9;

/** Beats with their length and what there is in them. They begin where the picture cuts, or else where a sentence does. */
export function beatsOf<M extends BeatMark>(marks: readonly M[], { seconds, cuts, words }: Film): FilmBeat<M>[] {
  const spoken = sentences([...words]).map((s) => s.start);
  const placed: { mark: M; at: number; said: number }[] = [];
  for (const mark of [...marks].sort((a, b) => a.at - b.at)) {
    const at = placed.length ? (nearest(cuts, mark.at, 0.6) ?? nearest(spoken, mark.at, 1) ?? mark.at) : 0;
    // The picture often cuts within the last word of the beat before.
    if (!placed.length || (at - placed.at(-1)!.at >= SHORTEST && seconds - at >= SHORTEST)) placed.push({ mark, at, said: placed.length ? (nearest(spoken, mark.at, 1) ?? at) : 0 });
  }
  return placed.map(({ mark: { at: _, ...mark }, at, said }, i) => {
    const next = placed[i + 1];
    const end = next?.at ?? seconds;
    const inside = ({ start, end: over }: TranscriptWord) => (start + over) / 2 >= said && (start + over) / 2 < (next?.said ?? Infinity);
    return { ...mark, seconds: Math.round((end - at) * 100) / 100, counted: { shots: cuts.filter((cut) => cut > at && cut < end).length + 1, words: words.filter(inside).length } };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Nothing of what it says

/** Words in a row that make a quotation. */
const QUOTE = 5;
/** Written large in the middle of a sentence without being anybody's name. */
const NO_NAMES = /^(?:I|I'm|I've|I'll|I'd|Mr|Mrs|Dr|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?|January|February|March|April|May|June|July|August|September|October|November|December|English)$/;

const bare = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const letters = (word: string): string => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/['’]s$/, '');
const namesIn = (words: readonly string[]): string[] => words.filter((w, i) => i > 0 && !/[.!?:…]["”’)]*$/.test(words[i - 1]!) && /^\p{Lu}\p{L}/u.test(letters(w)) && !NO_NAMES.test(letters(w))).map(letters);
const numbersIn = (words: readonly string[]): string[] => words.filter((w) => /\d{2}|[$€£%]\s?\d|\d\s?[%€]/.test(w)).map(letters);

/** What a text has from the words of a film: some of them in a row, fewer between quotation marks, a name or a number. Null when it keeps to its own. */
export function repeated(text: string, words: readonly TranscriptWord[]): string | null {
  const said = words.map((w) => w.text.trim()).filter((w) => bare(w));
  const own = text.split(/\s+/).filter((w) => bare(w));
  const rows = (all: readonly string[]) => all.slice(0, Math.max(0, all.length - QUOTE + 1)).map((_, i) => all.slice(i, i + QUOTE).map(bare).join(' '));
  const heard = new Set(rows(said));
  const at = rows(own).findIndex((row) => heard.has(row));
  if (at >= 0) return own.slice(at, at + QUOTE).join(' ');
  const row = (all: readonly string[]) => ` ${all.map(bare).filter(Boolean).join(' ')} `;
  const quoted = [...text.matchAll(/["“”]([^"“”]+)["“”]/g)].map((m) => m[1]!.trim()).find((q) => /\S\s+\S/.test(q) && row(said).includes(row(q.split(/\s+/))));
  if (quoted) return quoted;
  const [names, numbers] = [new Set(namesIn(said)), new Set(numbersIn(said))];
  return namesIn(own).find((name) => names.has(name)) ?? numbersIn(own).find((n) => numbers.has(n)) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Without anybody who understands it

/**
 * Words that give away what a sentence is there for, the plainest signs first: a price is an offer whatever else is said beside it. Every match counts.
 */
const CUES: [role: BeatRole, signs: RegExp][] = [
  ['offer', /[$€£]\s?\d|% off\b|\b(?:\w+ ){0,2}(?:dollars|euros|bucks|pounds|percent off)\b|\b(?:free (?:shipping|trial|gift|sample|month)|(?:month|week|one|shipping|delivery) is free|half price|discount|on sale|bundle|coupon|costs? (?:less|only|just|you only)|you (?:get|save) \w+ (?:percent|dollars|hundred)|until (?:friday|sunday|monday|midnight|the end of))\b/gi],
  ['proof', /\b(?:reviews?|stars?|rated|tested|proven|stud(?:y|ies)|doctors?|vets?|dermatologists?|dentists?|experts?|scientists?|award|guarantee|certified|clinically|recommends?|customers|sold|magazines?|million|thousands?|\d{1,3}(?:[,.]\d{3})+|\d+(?:[.,]\d+)? ?(?:%|percent)|out of (?:five|ten|5|10)|percent of|(?:people|everyone|everybody|half of \w+(?: \w+)?) (?:already |now )?(?:use|cook|wear|swear|love|have)s?)\b/gi],
  ['objection', /\b(?:i (?:thought|nearly|almost)|scam|sceptical|skeptical|you (?:might|may|probably|are probably) (?:think|thinking|wonder|wondering)|too good to be true|is it (?:loud|safe|worth|hard|heavy|expensive)|does it (?:really|hurt|rust|last)|what if|a risk|money back|send it back|return it|not (?:for everyone|sure)|honest(?:ly)?|did not want to|didn't want to|worried)\b/gi],
  ['comparison', /\b(?:the usual (?:one|way|\w+ \w+)|the other (?:one|brand)|unlike|compared (?:to|with)|versus|side by side|same (?:height|job|test|time|person|price)|on the (?:left|right)|now ours|our(?:s| one)|theirs|the (?:old|new) one|better than the)\b/gi],
  ['turn', /\b(?:then i (?:found|tried|saw|heard|got|switched)|until (?:i|we) (?:found|tried)|meet (?:the|our|[a-z]+)|introducing|this is (?:the one|[A-Z]\w+)|that(?: i|')s why (?:we|i)|so (?:i|we) (?:built|made|created|invented|started)|(?:everything|one thing) changed|finally found|this (?:one|little \w+|\w+) (?:keeps|holds|makes|does|fixes|solves|stops|turns|takes|cleans|works|stays))\b/gi],
  ['agitate', /\b(?:adds up|(?:a|every|per) year|years? later|over the years|over (?:and|the) over|all over again|starts? again|gets? worse|and the next day|a fortune|cost(?:s|ing)? you|evenings|hours a)\b/gi],
  ['story', /\b(?:(?:years?|months?|weeks?|days?) (?:ago|before)|last (?:year|summer|winter|spring|month)|one (?:day|evening|night|morning)|my (?:mom|mum|dad|wife|husband|son|daughter|sister|brother|friend|boss|kids?|grandmother)|a friend|i (?:was|am a|used to|grew up|remember|quit|got fired|ordered)|when i|it (?:all )?started (?:with|when|because)|the first (?:version|time i))\b/gi],
  ['problem', /\b(?:stick(?:s|ing)?|stuck|leak(?:s|ed)?|itch(?:es|y)?|burn(?:s|ing|ed)?|hurts?|pain(?:ful)?|sore|bumps?|red|broken?|breaks?|fail(?:s|ed)?|hate|tired|sick of|annoy(?:ing|ed)|struggle|worst|mess|mouldy|moldy|flat|ruin(?:s|ed)?|too \w+|every (?:single )?(?:time|morning|day|night)|stays? behind|before they|never (?:works|lasts|fits)|put up with|suddenly|you (?:open|look for|wait|lie awake)|spend)\b/gi],
  ['mechanism', /\b(?:because|made (?:of|from|out of)|works by|it works|how it works|thanks to|layers?|ingredients?|contains?|formula|the (?:trick|secret|difference|sole|lid|inside|outside)|takes the shape|gets? (?:smoother|better) each|a single \w+ \w+|it is about|not (?:below|about))\b/gi],
  ['demo', /\b(?:watch|look(?: at)?|see how|let me show|just (?:put|press|let|add|pour|wipe|the)|you (?:take|put|press|can turn)|i (?:put|press|pour|add)|put it on|one (?:click|button|round|drop|swipe|tap)|two drops|then (?:it|you)|in (?:ten|thirty|\d+) (?:seconds|minutes)|(?:ten|thirty|five|\d+) (?:seconds|minutes)|slides?|glides?|upside down|and now|no oil|it (?:grinds|fills|heats|cleans)|we (?:put|scattered|poured|dropped))\b/gi],
  ['benefit', /^(?:number )?(?:one|two|three|four|five)[.,:]|\b(?:finally|no more|not \w+ (?:any ?more)|any ?more|without|so you (?:can|wake|never|get)|now (?:my|i|you)|you can|feels?|easier|faster|softer|lighter|tastes?|rested|was gone|is gone|nothing left|mine again|straight|small enough)\b/gi],
];
const ASKS = /\b(?:tap|click|swipe|shop|order|get yours|link|sign up|download|visit|website|below|bio|check(?: it)? out|checkout|have a look|try (?:it|them)|pick your|start your|learn more|\w+\.(?:com|co|shop))\b/i;
/** Whether a line asks the viewer to do something, the way ads end. Only a sign near the end of what is said. */
export const asksForIt = (text: string): boolean => ASKS.test(text);

/** In which part of a film a role usually stands. A sign of it elsewhere counts for less. */
const USUAL: Partial<Record<BeatRole, [from: number, to: number]>> = { problem: [0, 0.5], agitate: [0.05, 0.55], story: [0, 0.55], turn: [0.1, 0.6], proof: [0.35, 1], offer: [0.4, 1], benefit: [0.25, 1] };

interface Guess {
  role: BeatRole;
  signs: number;
}

function guess(text: string, place: number): Guess | null {
  const scores = CUES.map(([role, signs]) => {
    const [from, to] = USUAL[role] ?? [0, 1];
    return { role, signs: (text.match(signs)?.length ?? 0) * (place >= from && place <= to ? 1 : 0.5) };
  });
  const best = scores.reduce((a, b) => (b.signs > a.signs ? b : a));
  return best.signs ? best : null;
}

/** What a sentence without any sign is there for, after one with a sign: a turn is over quickly, and nobody talks about trouble until the end. */
const goesOn = (role: BeatRole | null, place: number): BeatRole =>
  !role ? 'problem' : role === 'turn' || (place > 0.55 && ['problem', 'agitate', 'story'].includes(role)) ? 'demo' : role;

/** The same guess for words that are only written. In another language than English the first line opens it, and the last one ends it. */
export function rolesOfLines(lines: readonly string[], english = true): BeatRole[] {
  const last = lines.length - 1;
  const asks = english ? lines.findLastIndex((line) => ASKS.test(line)) : last;
  const ending = asks > 0 && asks >= 0.6 * last ? asks : lines.length;
  let before: BeatRole | null = null;
  return lines.map((line, i) => {
    const place = i / Math.max(1, last);
    if (!i || i >= ending) return i ? 'cta' : 'hook';
    before = english ? (guess(line, place)?.role ?? goesOn(before, place)) : 'demo';
    return before;
  });
}

/** Seconds without a word that are a part of their own. */
const QUIET = 2.5;
/** Nobody fills in more than these. */
const MOST = 10;

/** A film that nobody speaks in, or not in a language whose signs are known: an opening, an ending, and parts of a few seconds between them. */
function partsOf({ seconds, cuts }: Film, starts: readonly number[]): BeatMark[] {
  const edges = [...cuts, ...starts].sort((a, b) => a - b);
  const first = edges.find((at) => at >= 1.5 && at <= 5) ?? Math.min(3, seconds / 3);
  const last = edges.findLast((at) => seconds - at >= 1.5 && seconds - at <= 6 && at > first) ?? Math.max(first, seconds - 3);
  const count = Math.max(1, Math.min(MOST - 2, Math.round((last - first) / 6)));
  const between = Array.from({ length: count }, (_, i) => first + (i * (last - first)) / count);
  return [{ at: 0, role: 'hook' }, ...between.map((at): BeatMark => ({ at: nearest(edges, at, 3) ?? at, role: 'demo' })), { at: last, role: 'cta' }];
}

/** A guess at the beats of a film, from its words, its cuts and its pauses. */
export function readBeats(film: Film): BeatMark[] {
  const { seconds, words, english } = film;
  const said = sentences([...words]);
  if (!said.length || !english) return partsOf(film, said.map((s) => s.start));

  // A short call and the sentence after it are one opening. When nobody speaks at first, the picture is the opening.
  const opening = said[0]!.start >= QUIET ? 0 : said.findIndex((s, i) => s.end - said[0]!.start >= 1.2 || i === said.length - 1) + 1;
  const rest = said.slice(opening);
  const asks = rest.findLastIndex((s) => ASKS.test(s.text));
  const ending = asks >= 0 && rest[asks]!.start > 0.6 * seconds ? asks : rest.length;
  const guesses = rest.map((s) => guess(s.text, s.start / seconds));
  const marks: BeatMark[] = [{ at: 0, role: 'hook' }];
  let last: BeatRole | null = null;
  rest.forEach((s, i) => {
    const before = rest[i - 1] ?? said[opening - 1];
    const quiet = !!before && s.start - before.end >= QUIET;
    if (quiet) marks.push({ at: before.end + 0.2, role: 'demo' });
    const [now, next] = [guesses[i], guesses[i + 1]];
    // One faint sign between two sentences of another kind is a coincidence.
    const alone = now && now.signs <= 1 && now.role !== 'offer' && last && now.role !== last && next?.role === last;
    const role: BeatRole = i >= ending ? 'cta' : now && !alone ? now.role : goesOn(last, s.start / seconds);
    if (role !== last || quiet) marks.push({ at: s.start, role });
    last = role;
  });
  const { end } = said.at(-1)!;
  if (last !== 'cta' && seconds - end >= QUIET) marks.push({ at: end + 0.2, role: 'cta' });
  while (marks.length > MOST) {
    const lengths = marks.map((m, i) => (i ? (marks[i + 1]?.at ?? seconds) - m.at : Infinity));
    marks.splice(lengths.indexOf(Math.min(...lengths)), 1);
  }
  return marks;
}
