/**
 * Finds likely clips without any AI: by how lines are worded, by numbers and questions, by who reacts to what, and by
 * how loud it gets. It cannot tell whether something is interesting, only whether it is said the way interesting things
 * are said. The word lists are English; in other languages the punctuation, numbers, pauses and loudness still count.
 */
import { isFiller } from '@cutroom/core';
import { totalScore } from '@cutroom/core/marketing';
import { lineEnd, linesIn, overlap, type Found, type Limits, type Line, type Stretch } from './moments';

const NUMBER = /\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|double[ds]?|tripled?|percent)\b/i;
const CLAIM = /\b(never|nobody|no one|everyone|everybody|always|worst|best|biggest|only|wrong|mistake|myth|lie|lied|lies|truth|honest(ly)?|actually|instead|stop|don't|secret|the thing|most people|the problem|the reason|counterintuitive|opposite|not even|you're not)\b/i;
const STAKES = /\b(I (was|am|felt|lost|quit|cried|lied|failed|almost|nearly|had no|didn't know|would rather)|I'd never|we (lost|nearly|almost|were)|scared|afraid|terrified|ashamed|broke|bankrupt|fired|died|divorce[ds]?|embarrass\w*|hiding|cost me|regret\w*)\b/i;
const FEELING = /\b(love[ds]?|hate[ds]?|scared|afraid|terrif\w+|angry|furious|cry|cried|crying|laugh\w*|proud|ashamed|embarrass\w*|crazy|insane|awful|horrible|beautiful|brilliant|amazing|heartbreak\w*|shock\w*|wow|ouch|incredible|absolutely|no way|swear)\b/i;
const LANDS = /\b(that's (how|why|when|what|the)|which is why|that was the moment|turns? out|in the end|the lesson|learned|realised|realized|the point|forever|ever got|and that's|from then on|the whole)\b/i;
const HOUSEKEEPING = /\b(welcome (back|to)|thanks? (you )?(so much )?for (having|coming|listening|watching|joining)|today's (guest|episode)|this episode|episode (number )?[\w-]+$|subscribe|sponsor\w*|brought to you|promo|discount code|with the code|free with|link in|where can (people|we|they) find|follow (me|us)|before we (go on|start|begin)|running out of time|let's get into it|quick word|sitting down with|months? free|back to \w+\.?$)\b/i;
/** The host turning to something else. One clip should not hold two subjects. */
const TURN = /\b(let's talk about|let me ask you|i want to (go back|ask|talk)|moving on|next question|another thing|(some )?quick ones|change (of )?(subject|topic)|speaking of)\b/i;
/** Points at something the viewer has not heard. */
const BACK = /\b((let's|let me|can we|could we|i want to|i wanted to|i'd (like|love) to|just to) (go|come|circle|get) back (to|on)|(you|we) (just )?(said|mentioned|talked about|were saying)|(said|mentioned|told (me|us)) (earlier|before|(just|right) now|a (minute|moment|while) ago)|as (i|we|you) (said|mentioned))\b/i;
/** Openings that lean on whatever was said just before, short answers such as "I did," among them. */
const LEANS = /^((and|but|so|because|or|then|also|which|yeah|yes|no|right|exactly|okay|ok|well|oh|hmm|um|uh|he|she|they|it|it's|that|that's|this|these|those|there(?!['’]s| is| are| was| were)|not|at all|just|me too|same)\b|(first|second|third|next|finally|lastly),|(i|we|you) (did|do|am|are|was|were|have|had|would|could|can|didn['’]t|don['’]t)[,.])/i;
/** Somebody who was named earlier. "It" is not among them, because it often stands for nothing: "Has it ever gone wrong?" */
const SOMEBODY = /\b(he|she|him|her|his|they|them|their)\b/i;
/** Whom such a word can stand for when it is in the same line: "my brother … he", "people … they", "Banks … they". */
const NAMED = /\b(the|a|an|my|our|your|every|each|some|most|this|that) (?!(first |second |last |next |other |whole )?(second|minute|hour|day|night|morning|week|month|year|time)s?\b)|\b(people|nobody|everybody|everyone|somebody|someone|women|men|kids|children)\b|^(?!(this|yes|does|has)\b)[a-z]{3,}s\b/i;
/** A story tells when it was. */
const WHEN = /\b((years?|months?|weeks?|days?) ago|last (year|month|week|night|summer|winter|christmas)|when (i|we) (was|were)|one (day|night|morning|evening)|the (day|night|morning) (i|we|my|our)|the first time (i|we))\b/i;
const ASKS = /\?["”’)]*$/;
/** A question that takes longer than this, in seconds, is over before anybody stops for it. */
const LONG_QUESTION = 4;

const share = (text: string, test: (word: string) => boolean): number => {
  const words = text.split(/\s+/);
  return words.filter(test).length / Math.max(1, words.length);
};
const hold = (value: number): number => Math.min(1, Math.max(0, value));
/** Capitals in the middle of a sentence: names and places, in most languages. */
const names = (text: string): number => (text.match(/(?<=[\p{Ll},] )\p{Lu}\p{Ll}{2,}/gu) ?? []).length;

interface Read {
  /** 0..1 each. */
  open: number;
  land: number;
  interest: number;
  feeling: number;
  concrete: number;
  /** The show talking about itself, or an advert. */
  chores: boolean;
  filler: number;
  leans: boolean;
  turn: boolean;
}

/** The line after a long question that says enough to open without it. Needs to be known who speaks: people also ask and answer themselves. */
function answerTo(lines: readonly Line[], asked: number): Line | undefined {
  const { speaker, text, start, end } = lines[asked]!;
  if (!ASKS.test(text) || end - start <= LONG_QUESTION) return undefined;
  const after = lines.slice(asked + 1, asked + 4);
  const again = after.findIndex((l) => l.speaker === speaker);
  return (again < 0 ? after : after.slice(0, again)).find((l) => l.words >= 5 && !LEANS.test(l.text) && !ASKS.test(l.text));
}

/** A few words back from the other person, such as "No way". After a question they are what everybody waited for, so they are none. */
function isReply(lines: readonly Line[], i: number): boolean {
  const [line, before] = [lines[i], lines[i - 1]];
  if (!line || !before || line.words > 6 || ASKS.test(line.text) || TURN.test(line.text) || HOUSEKEEPING.test(line.text) || line.text.split(/\s+/).every(isFiller)) return false;
  return line.speaker === before.speaker ? LANDS.test(line.text) && isReply(lines, i - 1) : !ASKS.test(before.text) && !TURN.test(before.text);
}

/** The first word in a line that stands for somebody named earlier, such as "them". Empty when the line says itself who is meant. */
function unnamed(text: string): string {
  const [word = ''] = SOMEBODY.exec(text) ?? [];
  const before = word && text.slice(0, text.search(SOMEBODY));
  return word && (NAMED.test(before) || names(before)) ? '' : word;
}

/** How much is in the wording: 0..0.82. */
const weight = (text: string): number => 0.2 * +NUMBER.test(text) + 0.2 * +CLAIM.test(text) + 0.26 * +STAKES.test(text) + 0.16 * +FEELING.test(text);

/** After this many seconds of nothing, an answer is about something else. */
const PROMPT = 1.2;

/** Where a moment ends that is over with this line: after the laugh it gets, and after the few words that come back at once. */
export function closing(lines: readonly Line[], last: number): { to: number; end: number } {
  let to = last;
  let end = lineEnd(lines[last]!);
  while (to < last + 2 && isReply(lines, to + 1) && lines[to + 1]!.start - end < PROMPT) end = lineEnd(lines[++to]!);
  return { to, end };
}

function read(lines: readonly Line[]): Read[] {
  // One reading of the sponsor often runs over several lines that do not mention it by name.
  const chores = lines.map((l) => HOUSEKEEPING.test(l.text));
  return lines.map((l, i) => {
    const next = lines[i + 1];
    const { text, words } = l;
    const has = { number: NUMBER.test(text), claim: CLAIM.test(text), stakes: STAKES.test(text), feeling: FEELING.test(text), question: ASKS.test(text) };
    const loud = l.level === null ? 0 : hold((l.level - 1.05) * 2.5);
    const leans = LEANS.test(text);
    const laugh = +!!l.reaction;
    // A short answer from the other person right after it is the most honest sign that a line landed.
    const answered = !!next && next.speaker !== l.speaker && next.words <= 6 && !/^(yeah|yes|no|okay|right)\b.*\?/i.test(next.text) && !chores[i + 1];
    const unfinished = !!next && next.speaker === l.speaker && next.gap < 0.6 && /^(and|because|so|but|which|or)\b/i.test(next.text);
    const isChore = chores[i]! || (!!chores[i - 1] && !!chores[i + 1]);
    const turn = TURN.test(text);
    return {
      open: isChore || BACK.test(text) || answerTo(lines, i) ? 0 : hold(0.34 + 0.2 * +has.number + 0.2 * +has.claim + 0.22 * +has.stakes + 0.14 * +WHEN.test(text) + (has.question ? (words >= 6 ? 0.18 : -0.05) : 0) + 0.08 * +/\byou\b/i.test(text) + (words <= 16 ? 0.06 : 0) + 0.12 * loud
        - (leans ? 0.3 : unnamed(text) ? 0.15 : 0) - 0.3 * +turn - (words > 28 ? 0.15 : 0) - (words < 4 ? 0.28 : 0) - 0.2 * laugh),
      land: isChore ? 0 : hold(0.36 + 0.24 * +LANDS.test(text) + 0.12 * +has.claim + (words <= 12 && words > 2 ? 0.1 : 0) + 0.26 * laugh + 0.18 * +answered + (next && next.gap > 0.6 ? 0.1 : 0)
        - 0.36 * +has.question - 0.3 * +unfinished),
      interest: isChore ? 0 : hold(0.12 + weight(text) + 0.2 * laugh + 0.14 * loud),
      feeling: hold(0.25 + 0.3 * +has.feeling + 0.2 * +has.stakes + 0.4 * laugh + 0.3 * loud),
      concrete: hold(0.2 + 0.4 * +has.number + 0.25 * names(text)),
      chores: isChore,
      filler: share(text, isFiller),
      leans,
      turn,
    };
  });
}

const COMMON = new Set("about after again because been before being could does doing done from going have here into just know like made make more most much only other over people really said same should some something than that that's their them then there these they they're thing things think this those time very want were what when where which while will with would you're your don't didn't".split(' '));

/** The words that carry a text, cut short so that "prices" also finds "pricing". */
export function keywords(text: string): string[] {
  const words = text.toLowerCase().normalize('NFKC').replace(/’/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.slice(0, Math.max(4, Math.min(6, w.length - 2)))))];
}

/** What a text is about in single words, as they are written, the most used first. `least`: how often a word has to come up. */
export function subjects(text: string, count: number, least = 1): string[] {
  const seen = new Map<string, { word: string; times: number }>();
  for (const word of text.toLowerCase().normalize('NFKC').replace(/’/g, "'").match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (word.length < 5 || COMMON.has(word) || VAGUE.test(word)) continue;
    // "price" and "prices" are one subject.
    const key = word.slice(0, Math.max(5, word.length - 2));
    const known = seen.get(key);
    seen.set(key, { word: known && known.word.length <= word.length ? known.word : word, times: (known?.times ?? 0) + 1 });
  }
  return [...seen.values()].filter((s) => s.times >= least).sort((a, b) => b.times - a.times || b.word.length - a.word.length).slice(0, count).map((s) => s.word);
}
/** Long words that say nothing about the subject: numbers, money, adverbs, and what people say about anything. */
const VAGUE = new RegExp(`^(${[
  'three|seven|eight|eleven|twelve|\\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|pounds?|dollars?|euros?|pence|cents|percent|\\w+ly',
  'almost|always|anybody|anything|around|another|better|between|close|couldn|doesn|doubled?|everybody|everyone|everything|first|forever|little|maybe|never|nobody|nothing|other|place|right|scared|second|shouldn|somebody|someone|something|sometimes|still|through|unusual|worst|wouldn|yourself|myself|themselves|brilliant',
  'ask(ed|ing)|bought|building|called|caused?|chang(ed?|ing)|coming|complain(ed)?|expect(ed)?|happen(ed|ing)?|imagined?|look(ed|ing)|mean(s|ing)|realis(ed?|ing)|realiz(ed?|ing)|remember(ed)?|running|selling|shout(ed|ing)|sitting|sleep(ing)?|start(ed|ing)?|stopp(ed|ing)|talk(ed|ing)|tells?|telling|thanks?|think(ing)?|thought|trying|turn(ed|ing)|under|until|wait(ed|ing)|walk(ed|ing)|wanted|wasn|work(ed|ing)|written',
  'answers?|choices?|decisions?|failures?|moments?|months?|mornings?|numbers?|people|person|questions?|reasons?|rather|screen|today|tomorrow|tonight|times?|weeks?|years?|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|episodes?|interviews?',
].join('|')})$`);

/** A phrase cannot stop on one of these. */
const DANGLES = /^(a|an|the|to|of|in|on|at|for|from|with|by|than|and|or|but|so|that|which|who|if|as|is|are|was|were|be|has|have|had|do|does|did|didn't|don't|can|could|will|would|i|he|she|it|we|they|you|my|your|his|her|our|their|not|just|about|because|when|into)$/i;

/** With one of these a new part of a sentence begins, so what stands before it reads whole. */
const JOINS = /^(than|and|or|but|so|because|which|who|that|when|while|if|unless|until|after|before|for|with|without|from|in|on|at|by|to|into|as|where)$/i;

/** The first words of a text, up to where a part of the sentence ends. */
export function shorten(text: string, words: number): string {
  const all = text.trim().split(/\s+/);
  if (all.length <= words) return text.trim();
  const dangles = (count: number) => DANGLES.test(all[count - 1]!.replace(/[,;:–—]$/, ''));
  let count = words;
  while (count > 3 && !(/[,;:–—]$/.test(all[count - 1]!) || (JOINS.test(all[count]!) && !dangles(count)))) count--;
  if (count <= 3) for (count = words; count > 2 && dangles(count); count--);
  return all.slice(0, count).join(' ').replace(/[.,;:–—]$/, '');
}
/** Without the sounds people start with, and without the full stop. */
export const plain = (text: string): string => text.trim().replace(/^((um|uh|erm|so|and|but|well|yeah|okay|oh|I mean|you know),? )+/i, '').replace(/,? (um|uh|erm),?(?= )/gi, '').replace(/[.,;:]+$/, '').replace(/^./u, (c) => c.toUpperCase());

/** A name for a stretch of speech: its first words, with dots when it goes on. */
export function titleFrom(text: string, words = 9): string {
  const whole = plain(text);
  const title = shorten(whole, words);
  return title.length < whole.length ? `${title}…` : title;
}

/** On-screen lines made from what is said: the question it answers, then its strongest short lines. Best first. */
export function headlinesFrom(lines: Line[], { from, to }: Stretch, count = 6): string[] {
  const marks = read(lines);
  const before = lines[from - 1];
  const asked = before && /\?$/.test(before.text) && before.words >= 4 && before.words <= 11 ? [plain(before.text)] : [];
  const inside = lines.slice(from, to + 1).map((l, i) => ({ text: plain(l.text), words: l.words, value: marks[from + i]!.interest + marks[from + i]!.open * 0.6 - (marks[from + i]!.leans ? 0.15 : 0) }))
    .filter((l) => l.words >= 3).sort((a, b) => b.value - a.value);
  const short = inside.filter((l) => l.text.split(/\s+/).length <= 9).map((l) => l.text);
  const cut = inside.filter((l) => l.text.split(/\s+/).length > 9).map((l) => shorten(l.text, 9)).filter((t) => t.split(' ').length >= 4);
  return [...new Set([...asked, ...short.slice(0, 3), ...cut, ...short.slice(3)])].slice(0, count);
}

/** Lines inside a moment that would open it better than its first one, strongest first. */
export function openingsFrom(lines: Line[], { from, to }: Stretch, count = 4): Line[] {
  const marks = read(lines);
  return lines.slice(from + 1, to + 1).map((line, i) => ({ line, open: marks[from + 1 + i]!.open }))
    .filter(({ line }) => line.end - line.start <= 9 && line.words >= 3)
    .sort((a, b) => b.open - a.open).slice(0, count).map(({ line }) => line);
}

const quoted = (text: string, words: number): string => `"${shorten(plain(text), words)}"`;

export type Judgement = Pick<Found, 'why' | 'warnings' | 'scores' | 'score'>;

/**
 * What the rules say about a stretch of the recording: why it could work, what to check, and marks. `opens` is what is left of its first line when
 * it starts in the middle of one. Null when nobody speaks in it.
 */
export function judge(all: readonly Line[], { start, end }: Pick<Line, 'start' | 'end'>, opens?: string): Judgement | null {
  const inside = linesIn(all, { start, end });
  if (!inside) return null;
  // Only its neighbours matter besides itself, and while an end is dragged this is asked many times a second.
  const before = Math.min(1, inside.from);
  const lines = all.slice(inside.from - before, inside.to + 5);
  const [from, to] = [before, before + inside.to - inside.from];
  if (opens) lines[from] = { ...lines[from]!, text: opens, words: opens.split(/\s+/).length };
  const marks = read(lines);
  let last = to;
  while (last > from && isReply(lines, last)) last--;
  const [first, closes] = [lines[from]!, lines[last]!];
  const [opening, ending] = [marks[from]!, marks[last]!];
  const cut = end < lines[to]!.end - 0.05;
  const laugh = [closes, lines[to]!].some((l) => l.reaction && l.reaction.start < end);
  const missed = !laugh && !cut && !!lines[to]!.reaction;
  const answer = answerTo(lines, from);
  const who = unnamed(first.text);
  const reply = last < to ? quoted(lines[last + 1]!.text, 6) : '';
  const parts = lines.slice(from, to + 1);
  const reasons = [
    ASKS.test(first.text) ? 'Opens on a question.' : STAKES.test(first.text) ? 'Opens on an admission.' : NUMBER.test(first.text) ? 'Opens on a number.' : CLAIM.test(first.text) ? 'Opens on a strong claim.' : '',
    cut ? '' : laugh ? `Ends on a laugh or a cheer${reply && `, and ${reply}`}.` : reply ? `The last line gets an answer: ${reply}.` : LANDS.test(closes.text) ? 'Ends on a conclusion.' : '',
    lines.slice(from, last).some((l) => l.reaction) ? 'Something in it gets a loud reaction.' : '',
    parts.some((l) => (l.level ?? 0) > 1.25) ? 'The voice rises.' : '',
  ].filter(Boolean);
  const warnings = [
    BACK.test(first.text) ? 'It opens by pointing back to something said earlier. Start at the line after it.'
      : answer ? `It opens on a long question. The answer makes sense without it: ${quoted(answer.text, 9)}.`
      : opening.leans ? 'It opens in the middle of a thought. Check that it makes sense on its own.'
      : who ? `Its first line says "${who}" before anybody knows who that is.` : '',
    cut ? 'It stops in the middle of a sentence.' : missed ? 'A laugh comes right after its end. Take it in.' : ASKS.test(closes.text) ? 'It ends on a question. Check that the answer is not missing.' : '',
    marks.slice(from, to + 1).some((m) => m.chores) ? 'It includes talk about the show itself.' : '',
  ].filter(Boolean);
  const ten = (value: number) => Math.round(hold(value) * 100) / 10;
  const average = (pick: (r: Read) => number) => marks.slice(from, last + 1).reduce((n, r) => n + pick(r), 0) / (last + 1 - from);
  const talk = parts.reduce((sum, l) => sum + Math.min(end, l.end) - Math.max(start, l.start), 0);
  const alone = BACK.test(first.text) ? 2 : opening.leans ? 3.5 : who ? 4.5 : ASKS.test(first.text) || !before || first.speaker !== lines[0]!.speaker ? 6.5 : 5.5;
  const scores = {
    hook: ten(opening.open), payoff: cut ? 1 : ten(ending.land), standalone: alone, emotion: ten(Math.max(...marks.slice(from, to + 1).map((r) => r.feeling))),
    specificity: ten(average((r) => r.concrete) * 1.4), delivery: ten(0.9 - average((r) => r.filler) * 6 - Math.max(0, 1 - talk / (end - start) - 0.2)),
  };
  return { why: reasons.slice(0, 3).join(' ') || 'Several strong lines close together.', warnings, scores, score: totalScore(scores) };
}

/** The name of a stretch: of its lines, the one whose first words say most. */
function nameFor(lines: readonly Line[], marks: readonly Read[], { from, to }: Stretch): string {
  const names = lines.slice(from, to + 1).map((l, i) => {
    const title = titleFrom(l.text, 11);
    return { title, value: weight(title) + marks[from + i]!.open * 0.3 - (LEANS.test(title) || unnamed(title) ? 0.12 : 0) };
  });
  return names.reduce((best, name) => (name.value > best.value ? name : best)).title;
}

/** The line further on in the same answer that says how it ended. Before that, the story is not over. */
function payoffAfter(lines: readonly Line[], marks: readonly Read[], last: number): number | null {
  const { speaker, end } = lines[last]!;
  for (let i = last + 1; i < lines.length && lines[i]!.end - end < 20; i++) {
    const line = lines[i]!;
    if (marks[i]!.chores || marks[i]!.turn || (line.speaker !== speaker && ASKS.test(line.text))) return null;
    if (line.speaker === speaker && LANDS.test(line.text)) return i;
  }
  return null;
}

export interface Wanted extends Limits {
  count: number;
  /** Only moments that mention this. */
  about?: string;
}

export function findLocally(lines: Line[], { minSeconds: shortest, maxSeconds, count, about }: Wanted): Found[] {
  if (!lines.length) return [];
  // A recording shorter than the shortest clip can still be one.
  const minSeconds = Math.min(shortest, (lines[lines.length - 1]!.end - lines[0]!.start) * 0.8);
  const marks = read(lines);
  const topic = about ? keywords(about) : [];
  const onTopic = lines.map((l) => topic.some((k) => l.text.toLowerCase().includes(k)));
  // Running totals, so any stretch is summed up in one step.
  const total = (value: (i: number) => number): number[] => lines.reduce((sums, _, i) => [...push(sums, sums[i]! + value(i))], [0]);
  const length = (i: number) => lines[i]!.end - lines[i]!.start;
  const interest = total((i) => marks[i]!.interest * length(i));
  const chores = total((i) => +marks[i]!.chores);
  const concrete = total((i) => marks[i]!.concrete * length(i));
  const spoken = total(length);
  const topical = total((i) => +onTopic[i]!);
  const turns = total((i) => +marks[i]!.turn);
  const laughs = total((i) => +!!lines[i]!.reaction);
  const target = minSeconds + (maxSeconds - minSeconds) * 0.35;
  const ends = lines.map((_, i) => closing(lines, i));
  const payoffs = lines.map((_, i) => payoffAfter(lines, marks, i));

  const options: (Stretch & { value: number; start: number; end: number })[] = [];
  for (let from = 0; from < lines.length; from++) {
    if (marks[from]!.chores || marks[from]!.open < 0.2) continue;
    let best: (typeof options)[number] | null = null;
    for (let to = from; to < lines.length; to++) {
      const { start } = lines[from]!;
      const { end } = ends[to]!;
      const seconds = end - start;
      if (lines[to]!.end - start > maxSeconds) break;
      const sum = (sums: number[]) => sums[to + 1]! - sums[from]!;
      if (seconds > maxSeconds || seconds < minSeconds || sum(chores) > 0 || (topic.length && !sum(topical))) continue;
      const payoff = payoffs[to] ?? null;
      const talk = sum(spoken);
      const fit = 1 - Math.min(1, Math.abs(seconds - target) / (maxSeconds - minSeconds || 1));
      const value = 0.3 * marks[from]!.open + 0.28 * marks[to]!.land + 0.3 * hold((sum(interest) / talk) * 1.6) + 0.06 * (sum(concrete) / talk) + 0.06 * fit - 0.12 * Math.max(0, 1 - talk / seconds - 0.25)
        - 0.2 * (sum(turns) - +marks[from]!.turn) - (payoff !== null && ends[payoff]!.end - start <= maxSeconds ? 0.1 : 0) + 0.06 * hold(sum(laughs)) + (topic.length ? 0.1 * hold(sum(topical) / 3) : 0);
      if (!best || value > best.value) best = { from, to, value, start, end };
    }
    if (best) options.push(best);
  }

  const chosen: typeof options = [];
  for (const option of options.sort((a, b) => b.value - a.value)) {
    if (chosen.length >= count) break;
    if (chosen.every((c) => overlap(c, option) < 0.2)) chosen.push(option);
  }
  return chosen.flatMap(({ from, to, start, end }) => {
    const judged = judge(lines, { start, end });
    if (!judged) return [];
    return [{
      start, end, title: nameFor(lines, marks, { from, to }), headline: headlinesFrom(lines, { from, to }, 1)[0] ?? '', hookLine: lines[from]!.text.slice(0, 500),
      ...judged, opening: null,
    }];
  });
}

const push = (sums: number[], value: number): number[] => {
  sums.push(value);
  return sums;
};

/** How many moments a recording of this length can be expected to hold: about one every hundred seconds. */
export const usualCount = (seconds: number): number => Math.max(3, Math.min(24, Math.round(seconds / 100)));
