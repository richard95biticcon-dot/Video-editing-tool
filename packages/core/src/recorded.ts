/**
 * Which recordings say the lines of a script. Found by the words alone, so that it works on this computer and for free. One long file in which every
 * line is said three times is as good as a file for every take.
 */
import { isFiller } from './captions';
import type { Transcripts } from './commands/define';
import { essence, restartsIn, type TakeWord } from './takes';
import { correctedWords, sentences } from './transcripts';
import type { Asset, Project, TranscriptWord } from './types';
import { UNSPACED } from './unspaced';

export interface ScriptLine {
  id: string;
  text: string;
}

export interface SpokenFile {
  assetId: string;
  words: readonly TakeWord[];
}

/** One go at a line of the script. */
export interface LineTake {
  assetId: string;
  /** Seconds in the file, with the breath before and after it. */
  start: number;
  end: number;
  /** Where the next words begin, when they follow soon. A shot must not go on until there. */
  next?: number;
  text: string;
  speaker?: string;
  /** How well it says what is written, 0 to 1. */
  fit: number;
  /** What is different, for whoever has to choose. */
  why: string;
}

interface Token {
  word: string;
  /** Position of its word in the recording. */
  at: number;
}

const SIGNS: Record<string, string> = { $: 'dollars', '€': 'euros', '£': 'pounds', '%': 'percent' };
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** What is compared. "$29" is the same as "twenty-nine dollars", because one is written and the other is heard. */
function tokensOf(words: readonly Pick<TranscriptWord, 'text'>[]): Token[] {
  const out: Token[] = [];
  let tens: Token | null = null;
  words.forEach((word, at) => {
    const sign = SIGNS[/[$€£%]/.exec(word.text)?.[0] ?? ''];
    const parts = essence([word]).flatMap((w) => w.split(/[^\p{L}\p{N}']+/u)).flatMap((w) => (UNSPACED.test(w) ? [...w] : w || []));
    for (const part of sign ? [...parts, sign] : parts) {
      const [one, ten] = [ONES.indexOf(part), TENS.indexOf(part)];
      if (tens && one > 0 && one < 10) tens.word = String(Number(tens.word) + one);
      else out.push({ word: ten >= 0 ? String((ten + 2) * 10) : one >= 0 ? String(one) : part, at });
      tens = ten >= 0 ? out.at(-1)! : null;
    }
  });
  return out;
}

/** In tenths of a word: one that is said as written, one of the script that is missing, and one that is not in the script. */
const HIT = 10;
const MISSING = 3;
const EXTRA = 2;
const points = (hits: number, missing: number, extra: number): number => hits * HIT - missing * MISSING - extra * EXTRA;
/** Less than half of the line is another line. */
const LEAST = 0.5;

interface Stretch {
  /** First and last token. */
  from: number;
  to: number;
  /** Words of the script that are said in it. */
  hits: number;
}

/** The stretch that comes closest to a line, the last one of several that are equally close. */
function closest(line: readonly Token[], heard: readonly Token[]): Stretch | null {
  const size = heard.length + 1;
  // For every place in the recording: the best way to have said the line so far when it ends there, and where that began.
  let score = new Int32Array(size);
  let from = Int32Array.from({ length: size }, (_, at) => at);
  let hits = new Int32Array(size);
  line.forEach(({ word }, i) => {
    const [nextScore, nextFrom, nextHits] = [new Int32Array(size), new Int32Array(size), new Int32Array(size)];
    nextScore[0] = -MISSING * (i + 1);
    for (let j = 1; j < size; j++) {
      const [missing, extra] = [score[j]! - MISSING, nextScore[j - 1]! - EXTRA];
      const hit = word === heard[j - 1]!.word ? score[j - 1]! + HIT : -Infinity;
      // Of two that are equally good the one that begins later is shorter.
      if (hit >= Math.max(missing, extra)) [nextScore[j], nextFrom[j], nextHits[j]] = [hit, from[j - 1]!, hits[j - 1]! + 1];
      else if (extra > missing || (extra === missing && nextFrom[j - 1]! > from[j]!)) [nextScore[j], nextFrom[j], nextHits[j]] = [extra, nextFrom[j - 1]!, nextHits[j - 1]!];
      else [nextScore[j], nextFrom[j], nextHits[j]] = [missing, from[j]!, hits[j]!];
    }
    [score, from, hits] = [nextScore, nextFrom, nextHits];
  });
  const to = heard.reduce((best, _, at) => (score[at + 1]! >= score[best + 1]! ? at : best), 0);
  return heard.length && score[to + 1]! >= line.length * HIT * LEAST ? { from: from[to + 1]!, to, hits: hits[to + 1]! } : null;
}

/** Every go at a line, in the order in which they were made. What is left on both sides of one is looked through again. */
function goesAt(line: readonly Token[], heard: readonly Token[], offset = 0): Stretch[] {
  const best = closest(line, heard);
  if (!best) return [];
  const { from, to, hits } = best;
  return [...goesAt(line, heard.slice(0, from), offset), { from: from + offset, to: to + offset, hits }, ...goesAt(line, heard.slice(to + 1), offset + to + 1)];
}

/** Breath that stays before the first and after the last word. */
const BEFORE = 0.08;
const AFTER = 0.14;
/** Words that follow each other faster than this were said in one breath, and a cut between them can be heard. */
const RUN_TOGETHER = 0.3;
/** Whoever says "And" in front of the line says it with the line. More than two words, and it was cut out of a longer sentence. */
const ALONG = 2;
/** A pause inside a line that sounds like a word was forgotten. */
const HESITATION = 1;
/** After that many seconds nobody minds what comes next. */
const SOON = 2;

/** What a take without any fault is called. */
export const AS_WRITTEN = 'Word for word';

const ms = (value: number): number => Math.round(value * 1000) / 1000;

/** How far words go on in one breath from `at`, up to the edge of their sentence. Null when there are too many to take along. */
function along(words: readonly TakeWord[], at: number, edge: number, step: 1 | -1): number | null {
  let taken = 0;
  let to = at;
  for (let i = at + step; step * (edge - i) >= 0; i += step) {
    const pause = step > 0 ? words[i]!.start - words[i - 1]!.end : words[i + 1]!.start - words[i]!.end;
    if (pause >= RUN_TOGETHER) break;
    if (isFiller(words[i]!.text)) continue;
    if (++taken > ALONG) return null;
    to = i;
  }
  return to;
}

const same = (heard: readonly Token[], a: number, b: number, count: number): boolean => a >= 0 && Array.from({ length: count }, (_, i) => i).every((i) => heard[a + i]?.word === heard[b + i]?.word);
/** Whether the words from here on stand right before it as well: "Most people, most people cut". */
const startsAgain = (heard: readonly Token[], at: number): boolean => Array.from({ length: 8 }, (_, i) => i + 1).some((count) => same(heard, at - count, at, count));
const doubled = (tokens: readonly Token[]): number => tokens.filter((_, i) => same(tokens, i - 1, i, 1)).length;

function takeOf({ assetId, words }: SpokenFile, line: readonly Token[], stretch: Stretch, heard: readonly Token[], sentence: readonly { first: number; last: number }[]): LineTake | null {
  const [a, b] = [heard[stretch.from]!.at, heard[stretch.to]!.at];
  // Whoever breaks off and starts again has made the cut already.
  const [first, last] = [startsAgain(heard, stretch.from) ? a : along(words, a, sentence[a]!.first, -1), along(words, b, sentence[b]!.last, 1)];
  const cut = first === null || last === null;
  const said = words.slice(first ?? a, (last ?? b) + 1);
  const spoken = tokensOf(said);
  const added = spoken.length - stretch.hits;
  const missing = line.length - stretch.hits;
  // "Try it." is a line of its own, and two words out of a sentence that has nothing to do with it.
  if (line.length < 5 && (missing || cut || added > (line.length < 3 ? 0 : 1))) return null;
  const fillers = said.filter((w) => isFiller(w.text)).length;
  const restarts = Math.max(restartsIn(said).length, doubled(spoken) - doubled(line));
  const pauses = said.filter((w, i) => i > 0 && w.start - said[i - 1]!.end > HESITATION).length;
  const different = Math.max(missing, added - restarts);
  const why = [
    different > 0 ? `${different} ${different === 1 ? 'word' : 'words'} different` : AS_WRITTEN,
    fillers && (fillers === 1 ? 'an "um"' : `${fillers} times "um"`), restarts && 'a stumble', pauses && 'a long pause', cut && 'cut out of a longer sentence',
  ].filter(Boolean).join(', ');
  const [before, after] = [words[(first ?? a) - 1], words[(last ?? b) + 1]];
  const [from, to] = [said[0]!.start, said.at(-1)!.end];
  return {
    assetId, start: ms(Math.max(before?.end ?? 0, from - BEFORE)), end: ms(Math.max(to, Math.min(after?.start ?? Infinity, to + AFTER))),
    ...(after && after.start - to < SOON ? { next: ms(after.start) } : {}),
    text: said.map((w) => w.text.trim()).join(' '), ...(said[0]!.speaker ? { speaker: said[0]!.speaker } : {}),
    fit: ms(Math.max(0, points(stretch.hits, missing, added) / (line.length * HIT) - 0.04 * (fillers + restarts + pauses) - (cut ? 0.1 : 0))), why,
  };
}

/** Two goes this close are equally good, and then the later one counts: people go on until they like it. */
export const AS_GOOD = 0.03;

function bestFirst(takes: LineTake[]): LineTake[] {
  const most = Math.max(...takes.map((t) => t.fit));
  const best = takes.findLast((t) => t.fit >= most - AS_GOOD);
  return best ? [best, ...takes.filter((t) => t !== best).sort((a, b) => b.fit - a.fit)] : [];
}

const shared = (a: LineTake, b: LineTake): number => (a.assetId === b.assetId ? (Math.min(a.end, b.end) - Math.max(a.start, b.start)) / Math.min(a.end - a.start, b.end - b.start) : 0);

/**
 * Every take of every line, the best one first. `files` come in the order in which they were recorded. A line that nobody has said is
 * missing from the answer, and so is a take that says another line of the script better.
 */
export function takesOfLines(lines: readonly ScriptLine[], files: readonly SpokenFile[]): Map<string, LineTake[]> {
  const ready = files.map((file) => {
    let at = 0;
    const sentence = sentences([...file.words]).flatMap(({ words }) => {
      const edges = { first: at, last: (at += words.length) - 1 };
      return words.map(() => edges);
    });
    const heard = tokensOf(file.words);
    return { file, sentence, heard, known: new Set(heard.map((t) => t.word)) };
  });
  const found = lines.map(({ id, text }) => {
    const line = tokensOf(text.split(/\s+/).map((word) => ({ text: word })));
    // A look at the words alone spares the slow comparison with files that are about something else.
    const near = line.length ? ready.filter(({ known }) => line.filter((t) => known.has(t.word)).length >= line.length * LEAST) : [];
    return { id, takes: near.flatMap(({ file, sentence, heard }) => goesAt(line, heard).flatMap((s) => takeOf(file, line, s, heard, sentence) ?? [])) };
  });
  return new Map(found.flatMap(({ id, takes }) => {
    const own = takes.filter((take) => !found.some((other) => other.id !== id && other.takes.some((o) => o.fit > take.fit + 0.15 && shared(o, take) > 0.5)));
    return own.length ? [[id, bestFirst(own)] as const] : [];
  }));
}

const NOT_SPOKEN: ReadonlySet<string | undefined> = new Set(['music', 'sfx', 'reference', 'export']);

/** Whether somebody may have said a line of the script in it. A voice that was made for the line is no take of it. */
export const mayHoldTakes = ({ kind, hasAudio, status, role, ai }: Pick<Asset, 'kind' | 'hasAudio' | 'status' | 'role' | 'ai'>): boolean =>
  (kind === 'video' || kind === 'audio') && hasAudio && !ai && !NOT_SPOKEN.has(role) && (status === 'ready' || status === 'processing');

/** The takes of these lines in everything that was recorded and written down. `assetIds` limits the search to some files. */
export function findTakes(project: Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices'>, transcripts: Transcripts, lines: readonly ScriptLine[], assetIds?: readonly string[]): Map<string, LineTake[]> {
  const files = Object.values(project.assets).filter((a) => mayHoldTakes(a) && transcripts[a.id]?.words.length && (!assetIds || assetIds.includes(a.id))).sort((a, b) => a.createdAt - b.createdAt);
  return takesOfLines(lines, files.map((a) => ({ assetId: a.id, words: correctedWords(project, a.id, transcripts[a.id]!.words) })));
}
