/**
 * How the lines of a recording are said, without any AI: by their wording, by numbers and questions, by who reacts to what, and by how loud it gets.
 * This cannot tell whether something is interesting, only whether it is said the way interesting things are said. The word lists are English; in other
 * languages the punctuation, numbers, pauses and loudness still count.
 */
import { isFiller } from './captions';
import type { Peaks } from './peaks';
import { withReaction, type Range, type Sentence } from './transcripts';

export interface SaidLine {
  text: string;
  start: number;
  end: number;
  speaker: string | undefined;
  words: number;
  /** Silence before it, in seconds. */
  gap: number;
  /** Loudness against the usual line of this recording: 1 is average. Null without a waveform. */
  level: number | null;
  /** Something loud that is not speech, heard before the next line: laughter, applause, a cheer. */
  reaction: Range | null;
}

const mean = (data: Uint8Array, from: number, to: number): number => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[i]!;
  return to > from ? sum / (to - from) : 0;
};
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** What is heard after a line and before the next one. */
export const reactionBetween = (reactions: readonly Range[], { end }: Pick<Range, 'end'>, next: Pick<Range, 'start'> | undefined): Range | null =>
  reactions.find((r) => r.start >= end && r.start < (next?.start ?? Infinity)) ?? null;

/** The sentences of one recording with what is heard around them. */
export function saidLines(spoken: readonly Sentence[], reactions: readonly Range[] = [], peaks: Peaks | null = null): SaidLine[] {
  const at = (seconds: number) => Math.min(peaks!.data.length, Math.round((seconds * peaks!.sampleRate) / peaks!.bucket));
  const levels = peaks && spoken.map((s) => mean(peaks.data, at(s.start), at(s.end)));
  const usual = levels ? median(levels) : 0;
  return spoken.map((s, i) => ({
    text: s.text, start: s.start, end: s.end, speaker: s.speaker, words: s.words.length,
    gap: i ? Math.max(0, s.start - spoken[i - 1]!.end) : s.start,
    level: levels && usual ? levels[i]! / usual : null,
    reaction: reactionBetween(reactions, s, spoken[i + 1]),
  }));
}

/** Where a moment ends whose last line this is: after the laugh the line gets. */
export const lineEnd = ({ end, reaction }: Pick<SaidLine, 'end' | 'reaction'>): number => withReaction(end, reaction ? [reaction] : []);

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
/** What the lines of a recording can be asked for by name. */
export const WORDING = { NUMBER, CLAIM, STAKES, LANDS, BACK, LEANS, ASKS } as const;

/** A question that takes longer than this, in seconds, is over before anybody stops for it. */
const LONG_QUESTION = 4;
/** After this many seconds of nothing, an answer is about something else. */
const PROMPT = 1.2;

const share = (text: string, test: (word: string) => boolean): number => {
  const words = text.split(/\s+/);
  return words.filter(test).length / Math.max(1, words.length);
};
const hold = (value: number): number => Math.min(1, Math.max(0, value));
/** Capitals in the middle of a sentence: names and places, in most languages. */
const names = (text: string): number => (text.match(/(?<=[\p{Ll},] )\p{Lu}\p{Ll}{2,}/gu) ?? []).length;

/** How much is in the wording: 0..0.82. */
export const wordWeight = (text: string): number => 0.2 * +NUMBER.test(text) + 0.2 * +CLAIM.test(text) + 0.26 * +STAKES.test(text) + 0.16 * +FEELING.test(text);

/** The first word in a line that stands for somebody named earlier, such as "them". Empty when the line says itself who is meant. */
export function unnamed(text: string): string {
  const [word = ''] = SOMEBODY.exec(text) ?? [];
  const before = word && text.slice(0, text.search(SOMEBODY));
  return word && (NAMED.test(before) || names(before)) ? '' : word;
}

/** The line after a long question that says enough to open without it. Needs to be known who speaks: people also ask and answer themselves. */
export function answerTo(lines: readonly SaidLine[], asked: number): SaidLine | undefined {
  const { speaker, text, start, end } = lines[asked]!;
  if (!ASKS.test(text) || end - start <= LONG_QUESTION) return undefined;
  const after = lines.slice(asked + 1, asked + 4);
  const again = after.findIndex((l) => l.speaker === speaker);
  return (again < 0 ? after : after.slice(0, again)).find((l) => l.words >= 5 && !LEANS.test(l.text) && !ASKS.test(l.text));
}

/** A few words back from the other person, such as "No way". After a question they are what everybody waited for, so they are none. */
export function isReply(lines: readonly SaidLine[], i: number): boolean {
  const [line, before] = [lines[i], lines[i - 1]];
  if (!line || !before || line.words > 6 || ASKS.test(line.text) || TURN.test(line.text) || HOUSEKEEPING.test(line.text) || line.text.split(/\s+/).every(isFiller)) return false;
  return line.speaker === before.speaker ? LANDS.test(line.text) && isReply(lines, i - 1) : !ASKS.test(before.text) && !TURN.test(before.text);
}

/** Where a moment ends that is over with this line: after the laugh it gets, and after the few words that come back at once. */
export function closing(lines: readonly SaidLine[], last: number): { to: number; end: number } {
  let to = last;
  let end = lineEnd(lines[last]!);
  while (to < last + 2 && isReply(lines, to + 1) && lines[to + 1]!.start - end < PROMPT) end = lineEnd(lines[++to]!);
  return { to, end };
}

/** What the rules make of a line. */
export interface Reading {
  /** 0..1 each: how good it is as the first line and as the last, and how much it says in between. */
  open: number;
  land: number;
  interest: number;
  feeling: number;
  concrete: number;
  /** The show talking about itself, or an advert. */
  chores: boolean;
  filler: number;
  leans: boolean;
  /** The host turning to something else. */
  turn: boolean;
}

export function readLines(lines: readonly SaidLine[]): Reading[] {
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
      interest: isChore ? 0 : hold(0.12 + wordWeight(text) + 0.2 * laugh + 0.14 * loud),
      feeling: hold(0.25 + 0.3 * +has.feeling + 0.2 * +has.stakes + 0.4 * laugh + 0.3 * loud),
      concrete: hold(0.2 + 0.4 * +has.number + 0.25 * names(text)),
      chores: isChore,
      filler: share(text, isFiller),
      leans,
      turn,
    };
  });
}
