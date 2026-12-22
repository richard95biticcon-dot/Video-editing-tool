/**
 * Finds likely clips without any AI: by how lines are worded, by numbers and questions, by who reacts to what, and by
 * how loud it gets. It cannot tell whether something is interesting, only whether it is said the way interesting things
 * are said. The word lists are English; in other languages the punctuation, numbers, pauses and loudness still count.
 */
import { isFiller } from '@cutroom/core';
import { overlap, totalScore, type Found, type Limits, type Line, type Stretch } from './moments';

const NUMBER = /\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|double[ds]?|tripled?|percent)\b/i;
const CLAIM = /\b(never|nobody|no one|everyone|everybody|always|worst|best|biggest|only|wrong|mistake|myth|lie|lied|lies|truth|honest(ly)?|actually|instead|stop|don't|secret|the thing|most people|the problem|the reason|counterintuitive|opposite|not even|you're not)\b/i;
const STAKES = /\b(I (was|am|felt|lost|quit|cried|lied|failed|almost|nearly|had no|didn't know|would rather)|I'd never|we (lost|nearly|almost|were)|scared|afraid|terrified|ashamed|broke|bankrupt|fired|died|divorce[ds]?|embarrass\w*|hiding|cost me|regret\w*)\b/i;
const FEELING = /\b(love[ds]?|hate[ds]?|scared|afraid|terrif\w+|angry|furious|cry|cried|crying|laugh\w*|proud|ashamed|embarrass\w*|crazy|insane|awful|horrible|beautiful|brilliant|amazing|heartbreak\w*|shock\w*|wow|ouch|incredible|absolutely|no way|swear)\b/i;
const LANDS = /\b(that's (how|why|when|what|the)|which is why|that was the moment|turns? out|in the end|the lesson|learned|realised|realized|the point|forever|ever got|and that's|from then on|the whole)\b/i;
const HOUSEKEEPING = /\b(welcome (back|to)|thanks? (you )?(so much )?for (having|coming|listening|watching|joining)|today's (guest|episode)|this episode|episode (number )?[\w-]+$|subscribe|sponsor\w*|brought to you|promo|discount code|with the code|free with|link in|where can (people|we|they) find|follow (me|us)|before we (go on|start|begin)|running out of time|let's get into it|quick word|sitting down with|months? free|back to \w+\.?$)\b/i;
/** The host turning to something else. One clip should not hold two subjects. */
const TURN = /\b(let's talk about|let me ask you|i want to (go back|ask|talk)|moving on|next question|another thing|(some )?quick ones|change (of )?(subject|topic)|speaking of)\b/i;
/** Openings that lean on whatever was said just before. */
const LEANS = /^(and|but|so|because|or|then|also|which|yeah|yes|no|right|exactly|okay|ok|well|oh|hmm|um|uh|he|she|they|it|it's|that|that's|this|these|those|there|not|at all|just|me too|same)\b/i;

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

function read(lines: Line[]): Read[] {
  // One reading of the sponsor often runs over several lines that do not mention it by name.
  const chores = lines.map((l) => HOUSEKEEPING.test(l.text));
  return lines.map((l, i) => {
    const next = lines[i + 1];
    const { text, words } = l;
    const has = { number: NUMBER.test(text), claim: CLAIM.test(text), stakes: STAKES.test(text), feeling: FEELING.test(text), question: /\?["”’)]*$/.test(text) };
    const loud = l.level === null ? 0 : hold((l.level - 1.05) * 2.5);
    const leans = LEANS.test(text);
    // A short answer from the other person right after it is the most honest sign that a line landed.
    const answered = !!next && next.speaker !== l.speaker && next.words <= 6 && !/^(yeah|yes|no|okay|right)\b.*\?/i.test(next.text) && !chores[i + 1];
    const unfinished = !!next && next.speaker === l.speaker && next.gap < 0.6 && /^(and|because|so|but|which|or)\b/i.test(next.text);
    const isChore = chores[i]! || (!!chores[i - 1] && !!chores[i + 1]);
    return {
      open: isChore ? 0 : hold(0.34 + 0.2 * +has.number + 0.2 * +has.claim + 0.22 * +has.stakes + (has.question ? (words >= 6 ? 0.18 : -0.05) : 0) + 0.08 * +/\byou\b/i.test(text) + (words <= 16 ? 0.06 : 0) + 0.12 * loud
        - 0.3 * +leans - (words > 28 ? 0.15 : 0) - (words < 4 ? 0.28 : 0) - 0.2 * +l.reaction),
      land: isChore ? 0 : hold(0.36 + 0.24 * +LANDS.test(text) + 0.12 * +has.claim + (words <= 12 && words > 2 ? 0.1 : 0) + 0.26 * +l.reaction + 0.18 * +answered + (next && next.gap > 0.6 ? 0.1 : 0)
        - 0.36 * +has.question - 0.3 * +unfinished),
      interest: isChore ? 0 : hold(0.12 + 0.2 * +has.number + 0.2 * +has.claim + 0.26 * +has.stakes + 0.16 * +has.feeling + 0.2 * +l.reaction + 0.14 * loud),
      feeling: hold(0.25 + 0.3 * +has.feeling + 0.2 * +has.stakes + 0.4 * +l.reaction + 0.3 * loud),
      concrete: hold(0.2 + 0.4 * +has.number + 0.25 * names(text)),
      chores: isChore,
      filler: share(text, isFiller),
      leans,
      turn: TURN.test(text),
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

export function shorten(text: string, words: number): string {
  const all = text.trim().split(/\s+/);
  if (all.length <= words) return text.trim();
  let cut = all.slice(0, words);
  const comma = cut.findLastIndex((w) => /[,;:–—]$/.test(w));
  if (comma >= 3) cut = cut.slice(0, comma + 1);
  while (cut.length > 2 && DANGLES.test(cut[cut.length - 1]!.replace(/[,;:–—]$/, ''))) cut.pop();
  return cut.join(' ').replace(/[.,;:–—]$/, '');
}
/** Without the sounds people start with, and without the full stop. */
export const plain = (text: string): string => text.trim().replace(/^((um|uh|erm|so|and|but|well|yeah|okay|oh|I mean|you know),? )+/i, '').replace(/,? (um|uh|erm),?(?= )/gi, '').replace(/[.,;:]+$/, '').replace(/^./u, (c) => c.toUpperCase());

/** A name for a stretch of speech: its first words, ending where a phrase can end. */
export const titleFrom = (text: string): string => shorten(plain(text), 9);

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

function describe(lines: Line[], marks: Read[], { from, to }: Stretch): Pick<Found, 'why' | 'warnings'> {
  const first = lines[from]!;
  const last = lines[to]!;
  const next = lines[to + 1];
  const reasons = [
    /\?$/.test(first.text) ? 'Opens on a question.' : STAKES.test(first.text) ? 'Opens on an admission.' : NUMBER.test(first.text) ? 'Opens on a number.' : CLAIM.test(first.text) ? 'Opens on a strong claim.' : '',
    last.reaction ? 'Ends on a laugh or a cheer.' : next && next.speaker !== last.speaker && next.words <= 6 ? `The last line gets a reaction: "${shorten(next.text, 6).replace(/[.]$/, '')}".` : LANDS.test(last.text) ? 'Ends on a conclusion.' : '',
    lines.slice(from, to).some((l) => l.reaction) ? 'Something in it gets a loud reaction.' : '',
    lines.slice(from, to + 1).some((l) => (l.level ?? 0) > 1.25) ? 'The voice rises.' : '',
  ].filter(Boolean);
  const warnings = [
    marks[from]!.leans ? 'It opens in the middle of a thought. Check that it makes sense on its own.' : '',
    /\?$/.test(last.text) ? 'It ends on a question. Check that the answer is not missing.' : '',
    lines.slice(from, to + 1).some((_, i) => marks[from + i]!.chores) ? 'It includes talk about the show itself.' : '',
  ].filter(Boolean);
  return { why: reasons.slice(0, 3).join(' ') || 'Several strong lines close together.', warnings };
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
  const target = minSeconds + (maxSeconds - minSeconds) * 0.35;

  const options: (Stretch & { value: number; start: number; end: number })[] = [];
  for (let from = 0; from < lines.length; from++) {
    if (marks[from]!.chores || marks[from]!.open < 0.2) continue;
    let best: (typeof options)[number] | null = null;
    for (let to = from; to < lines.length; to++) {
      const start = lines[from]!.start;
      const end = lines[to]!.end;
      const seconds = end - start;
      if (seconds > maxSeconds) break;
      const sum = (sums: number[]) => sums[to + 1]! - sums[from]!;
      if (seconds < minSeconds || sum(chores) > 0 || (topic.length && !sum(topical))) continue;
      const talk = sum(spoken);
      const fit = 1 - Math.min(1, Math.abs(seconds - target) / (maxSeconds - minSeconds || 1));
      const value = 0.3 * marks[from]!.open + 0.28 * marks[to]!.land + 0.3 * hold((sum(interest) / talk) * 1.6) + 0.06 * (sum(concrete) / talk) + 0.06 * fit - 0.12 * Math.max(0, 1 - talk / seconds - 0.25)
        - 0.12 * (sum(turns) - +marks[from]!.turn) + (topic.length ? 0.1 * hold(sum(topical) / 3) : 0);
      if (!best || value > best.value) best = { from, to, value, start, end };
    }
    if (best) options.push(best);
  }

  const chosen: typeof options = [];
  for (const option of options.sort((a, b) => b.value - a.value)) {
    if (chosen.length >= count) break;
    if (chosen.every((c) => overlap(c, option) < 0.2)) chosen.push(option);
  }
  return chosen.map(({ from, to, start, end }) => {
    const inside = marks.slice(from, to + 1);
    const average = (pick: (r: Read) => number) => inside.reduce((n, r) => n + pick(r), 0) / inside.length;
    const best = Math.max(...inside.map((r) => r.feeling));
    const talk = spoken[to + 1]! - spoken[from]!;
    const ten = (value: number) => Math.round(hold(value) * 100) / 10;
    const scores = {
      hook: ten(marks[from]!.open), payoff: ten(marks[to]!.land), standalone: marks[from]!.leans ? 3.5 : /\?$/.test(lines[from]!.text) || !lines[from - 1] || lines[from]!.speaker !== lines[from - 1]!.speaker ? 6.5 : 5.5,
      emotion: ten(best), specificity: ten(average((r) => r.concrete) * 1.4), delivery: ten(0.9 - average((r) => r.filler) * 6 - Math.max(0, 1 - talk / (end - start) - 0.2)),
    };
    const strongest = inside.map((r, i) => ({ i, value: r.interest + r.open * 0.5 })).sort((a, b) => b.value - a.value)[0]!.i;
    return {
      start, end, title: shorten(plain(lines[from + strongest]!.text), 11), headline: headlinesFrom(lines, { from, to }, 1)[0] ?? '', hookLine: lines[from]!.text.slice(0, 500),
      ...describe(lines, marks, { from, to }), score: totalScore(scores), scores, opening: null,
    };
  });
}

const push = (sums: number[], value: number): number[] => {
  sums.push(value);
  return sums;
};

/** How many moments a recording of this length can be expected to hold: about one every hundred seconds. */
export const usualCount = (seconds: number): number => Math.max(3, Math.min(24, Math.round(seconds / 100)));
