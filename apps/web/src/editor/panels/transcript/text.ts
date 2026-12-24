/** Lays spoken words out as readable paragraphs, and answers questions about them by position. */
import { isFiller, sentences, typedAnew, withBetween, type Range, type Transcript, type TranscriptWord, type Typed } from '@cutroom/core';
import { clock } from '../../../lib/format';

/** A place in a recording the way players show it: the second that is running, not the nearest one. */
export const placeText = (seconds: number): string => clock(Math.floor(seconds));

/** A word on show. `index` is its place in the transcript of `assetId`; its position is its place in the list on show. */
export interface SpokenWord extends TranscriptWord {
  assetId: string;
  index: number;
  clipId?: string;
}

/** Positions of the first and last word, both included. */
export interface Span {
  from: number;
  to: number;
}

export interface Run {
  text: string;
  /** Position of its first word. */
  first: number;
  /** Where each word begins in `text`. */
  at: number[];
}

/** No words. With a laugh or the like in it, it is a reaction and `seconds` is how long that lasts. */
export interface Pause {
  /** Position of the word before it. */
  after: number;
  seconds: number;
  reaction?: true;
  /** Somebody said that it stays. */
  meant?: true;
}

export interface Paragraph {
  key: string;
  first: number;
  last: number;
  speaker: string | undefined;
  start: number;
  parts: (Run | Pause)[];
}

const LONG = 55;

const known = new WeakMap<TranscriptWord[], Uint32Array>();

/**
 * Which paragraph each word of a transcript belongs to. Decided once on the whole recording, so cutting a few words out
 * of the edit changes one paragraph instead of shuffling every one that follows.
 */
export function paragraphsOf(words: TranscriptWord[]): Uint32Array {
  const cached = known.get(words);
  if (cached) return cached;
  const out = new Uint32Array(words.length);
  let at = 0;
  let paragraph = 0;
  let size = 0;
  let previous: { speaker?: string; end: number } | undefined;
  for (const sentence of sentences(words)) {
    if (previous && (sentence.speaker !== previous.speaker || size >= LONG || sentence.start - previous.end > 2.5)) {
      paragraph++;
      size = 0;
    }
    out.fill(paragraph, at, at + sentence.words.length);
    at += sentence.words.length;
    size += sentence.words.length;
    previous = sentence;
  }
  known.set(words, out);
  return out;
}

type Heard = Pick<Transcript, 'words' | 'reactions'>;

/** What is heard in a gap of so many seconds between two words, besides them. Words that were cut out in between took theirs along. */
function reactionBetween(a: SpokenWord, b: SpokenWord, gap: number, heard: Heard | undefined): Range | undefined {
  const [from, to] = [heard?.words[a.index]?.end, heard?.words[b.index]?.start];
  if (a.assetId !== b.assetId || from === undefined || to === undefined) return undefined;
  return heard?.reactions?.find((r) => r.start >= from && r.end <= to + 0.05 && r.end - r.start <= gap);
}

/** `heard` holds the full transcripts the words come from. Pauses shorter than `minPause` are not shown. `meant` says after which words one stays. */
export function layOut(words: SpokenWord[], heard: Record<string, Heard | undefined>, minPause: number, meant?: ReadonlySet<number>): Paragraph[] {
  const out: Paragraph[] = [];
  const seen = new Map<string, number>();
  let current: Paragraph | null = null;
  let run: Run | null = null;
  let place = '';
  words.forEach((word, i) => {
    const previous = words[i - 1];
    const source = heard[word.assetId];
    const next = `${word.assetId}:${source ? paragraphsOf(source.words)[word.index] : 0}`;
    const gap = previous ? word.start - previous.end : 0;
    if (current && gap >= minPause) {
      const loud = reactionBetween(previous!, word, gap, source);
      current.parts.push({ after: i - 1, seconds: loud ? loud.end - loud.start : gap, ...(loud ? { reaction: true } : {}), ...(meant?.has(i - 1) ? { meant: true } : {}) });
      run = null;
    }
    if (!current || next !== place || word.index <= previous!.index || word.speaker !== previous!.speaker) {
      place = next;
      const times = (seen.get(next) ?? 0) + 1;
      seen.set(next, times);
      current = { key: times > 1 ? `${next}#${times}` : next, first: i, last: i, speaker: word.speaker, start: word.start, parts: [] };
      out.push(current);
      run = null;
    }
    current.last = i;
    if (!run) current.parts.push((run = { text: '', first: i, at: [] }));
    if (run.text) run.text += ' ';
    run.at.push(run.text.length);
    run.text += word.text.trim();
  });
  return out;
}

export const isRun = (part: Run | Pause): part is Run => 'text' in part;

/** Index of the last entry whose `key` is not above `value`; -1 when all are. The list must be sorted by it. */
export function lastAtOrBelow<T>(list: readonly T[], value: number, key: (item: T) => number): number {
  let lo = 0;
  let hi = list.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (key(list[mid]!) <= value) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Position of the word heard at `seconds`, still lit in the short breath after it; -1 in a longer silence. */
export function wordAt(words: readonly TranscriptWord[], seconds: number): number {
  const at = lastAtOrBelow(words, seconds + 1e-3, (w) => w.start);
  return at >= 0 && seconds < words[at]!.end + 0.35 ? at : -1;
}

/** The words that lie inside a stretch of time, judged by their middle, or null when nobody speaks there. */
export function spanOf(words: readonly TranscriptWord[], start: number, end: number): Span | null {
  const middle = (w: TranscriptWord) => (w.start + w.end) / 2;
  const from = lastAtOrBelow(words, start - 1e-6, middle) + 1;
  const to = lastAtOrBelow(words, end, middle);
  return from <= to && from < words.length ? { from, to } : null;
}

export const textOf = (words: readonly TranscriptWord[], { from, to }: Span): string => words.slice(from, to + 1).map((w) => w.text.trim()).join(' ');

const bare = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

/** Every place where the words of `query` are said, ignoring case and punctuation. The last word may be unfinished. */
export function search(words: readonly TranscriptWord[], query: string): Span[] {
  const wanted = bare(query).split(' ').filter(Boolean);
  if (!wanted.length) return [];
  const spoken = words.map((w) => bare(w.text));
  const out: Span[] = [];
  for (let i = 0; i + wanted.length <= spoken.length; i++) {
    if (wanted.every((part, k) => (k === wanted.length - 1 ? spoken[i + k]!.startsWith(part) : spoken[i + k] === part))) out.push({ from: i, to: i + wanted.length - 1 });
  }
  return out;
}

/** Runs of neighbouring words that pass a test. */
export function spansWhere(words: readonly SpokenWord[], test: (word: SpokenWord) => boolean): Span[] {
  const out: Span[] = [];
  words.forEach((word, i) => {
    if (!test(word)) return;
    const last = out[out.length - 1];
    if (last?.to === i - 1) last.to = i;
    else out.push({ from: i, to: i });
  });
  return out;
}

export const fillersIn = (words: readonly SpokenWord[]): Span[] => spansWhere(words, (w) => isFiller(w.text));

/** Below this, the transcriber was guessing. */
export const DOUBT = 0.55;
export const doubtsIn = (words: readonly SpokenWord[]): Span[] => spansWhere(words, (w) => w.confidence !== undefined && w.confidence < DOUBT).flatMap((span) => {
  // Two unsure words side by side are one name, unless a sentence or a comma ends between them.
  const out: Span[] = [{ ...span }];
  for (let i = span.from; i < span.to; i++) {
    if (!/[.,;:!?…]["”’)]*$/.test(words[i]!.text.trim())) continue;
    out[out.length - 1]!.to = i;
    out.push({ from: i + 1, to: span.to });
  }
  return out;
});

/** First word of the sentence before or after a position. */
export function nextSentence(words: SpokenWord[], position: number, direction: 1 | -1): number {
  const starts: number[] = [];
  let at = 0;
  for (const sentence of sentences(words)) {
    starts.push(at);
    at += sentence.words.length;
  }
  return (direction > 0 ? starts.find((s) => s > position) : starts.findLast((s) => s < position)) ?? (direction > 0 ? words.length - 1 : 0);
}

/** What somebody typed over these words, told word by word. Words that stay the same keep their times. */
export function retyped(words: readonly SpokenWord[], { from, to }: Span, text: string): Typed {
  const typed = typedAnew(words.slice(from, to + 1).map((w) => ({ text: w.text.trim() })), text);
  const { places } = typed;
  // An empty place at the start would join the sentence before, so the first word that is left begins there.
  const first = places.findIndex(Boolean);
  if (first > 0) [places[0], places[first]] = [places[first]!, ''];
  return typed;
}

export interface Fix {
  assetId: string;
  index: number;
  text: string;
}

/** The same as input for `fix_words`: only what is written in another way now. What was typed between two words goes along with the first of them. */
export const fixesIn = (words: readonly SpokenWord[], { from }: Span, typed: Typed): Fix[] => withBetween(typed).flatMap((text, i) => {
  const { assetId, index, text: old } = words[from + i]!;
  return text === old.trim() ? [] : [{ assetId, index, text }];
});

export const corrections = (words: readonly SpokenWord[], span: Span, text: string): Fix[] => (text.trim() ? fixesIn(words, span, retyped(words, span, text)) : []);

/** Something people are called, as far as it can be told from how it is written: with a capital letter where no sentence begins. */
export function looksLikeName(words: readonly SpokenWord[], span: Span): boolean {
  const capital = (at: number) => /^[^\p{L}\p{N}]*\p{Lu}/u.test(words[at]!.text) && !/^[^\p{L}]*I(?:['’]\p{L}+)?[^\p{L}]*$/u.test(words[at]!.text);
  const inside = (at: number) => at > 0 && words[at - 1]!.speaker === words[at]!.speaker && !/[.!?…]["”’)]*$/.test(words[at - 1]!.text.trim());
  return [span, ...sameElsewhere(words, span)].some(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i).some((at) => capital(at) && inside(at)));
}

/** Other places where the same thing was heard, for fixing a misheard name everywhere at once. */
export function sameElsewhere(words: readonly SpokenWord[], span: Span): Span[] {
  const wanted = bare(textOf(words, span));
  if (!wanted) return [];
  const size = span.to - span.from + 1;
  const spoken = words.map((w) => bare(w.text));
  const out: Span[] = [];
  for (let i = 0; i + size <= words.length; i++) {
    if (i + size - 1 >= span.from && i <= span.to) continue;
    if (spoken.slice(i, i + size).join(' ') === wanted) out.push({ from: i, to: i + size - 1 });
  }
  return out;
}
