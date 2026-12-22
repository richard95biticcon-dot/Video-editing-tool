/**
 * The transcript as numbered lines, and moments as line numbers. Whoever looks for clips, Claude or the finder on this
 * computer, points at lines and never at times, so no clip can start or end anywhere but at a sentence that was spoken.
 */
import { correctedWords, sentences, type ClipCandidate, type Peaks, type Project, type TranscriptWord } from '@cutroom/core';
import { CLIP_CRITERIA } from '@cutroom/core/marketing';

export interface Line {
  text: string;
  start: number;
  end: number;
  speaker: string | undefined;
  words: number;
  /** Silence before it, in seconds. */
  gap: number;
  /** Loudness against the usual line of this recording: 1 is average. Null without a waveform. */
  level: number | null;
  /** Something loud that is not speech follows: laughter, applause, a cheer. */
  reaction: boolean;
}

const mean = (data: Uint8Array, from: number, to: number): number => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[i]!;
  return to > from ? sum / (to - from) : 0;
};
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

export function linesOf(project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, assetId: string, words: TranscriptWord[], peaks: Peaks | null = null): Line[] {
  const spoken = sentences(correctedWords(project, assetId, words));
  const at = (seconds: number) => Math.min(peaks!.data.length, Math.round((seconds * peaks!.sampleRate) / peaks!.bucket));
  const levels = peaks && spoken.map((s) => mean(peaks.data, at(s.start), at(s.end)));
  const usual = levels ? median(levels) : 0;
  return spoken.map((s, i) => {
    const next = spoken[i + 1];
    const quiet = next ? next.start - s.end : 0;
    return {
      text: s.text, start: s.start, end: s.end, speaker: s.speaker, words: s.words.length,
      gap: i ? Math.max(0, s.start - spoken[i - 1]!.end) : s.start,
      level: levels && usual ? levels[i]! / usual : null,
      reaction: !!peaks && usual > 0 && quiet > 0.5 && mean(peaks.data, at(s.end + 0.15), at(next!.start - 0.1)) > usual * 0.7,
    };
  });
}

/** First and last line, both included, counted from 0. */
export interface Stretch {
  from: number;
  to: number;
}

/**
 * Cuts a long recording into parts that are read one at a time. Parts overlap, so a moment on a border is whole in one
 * of them, and they end where the conversation rests.
 */
export function partsOf(lines: Line[], { seconds = 45 * 60, words = 9000, overlap = 150 } = {}): Stretch[] {
  const out: Stretch[] = [];
  let from = 0;
  while (from < lines.length) {
    let to = from;
    let count = lines[from]!.words;
    while (to + 1 < lines.length && lines[to + 1]!.end - lines[from]!.start <= seconds && count + lines[to + 1]!.words <= words) count += lines[++to]!.words;
    // A short rest would make a part of its own that is too small to judge anything by.
    if (lines[lines.length - 1]!.end - lines[to]!.end < seconds * 0.25) to = lines.length - 1;
    if (to === lines.length - 1) {
      out.push({ from, to });
      break;
    }
    let rest = to;
    for (let i = to; i > from + 1 && lines[to]!.end - lines[i]!.end < seconds * 0.12; i--) if (lines[i + 1]!.gap > lines[rest + 1]!.gap) rest = i;
    out.push({ from, to: rest });
    let next = rest + 1;
    while (next > from + 1 && lines[rest]!.end - lines[next - 1]!.start < overlap) next--;
    from = next;
  }
  return out;
}

/** What `add_candidates` takes. */
export type Found = Pick<ClipCandidate, 'start' | 'end' | 'title' | 'headline' | 'hookLine' | 'why' | 'score' | 'scores' | 'warnings' | 'opening'>;

/** 0..100 from the marks given, each 0..10, counting only criteria that were judged. */
export function totalScore(scores: Record<string, number>): number {
  let sum = 0;
  let weight = 0;
  for (const c of CLIP_CRITERIA) {
    const mark = scores[c.id];
    if (mark === undefined) continue;
    sum += mark * c.weight;
    weight += c.weight;
  }
  return weight ? Math.round((sum / weight) * 10) : 0;
}

/** One answer from Claude. Its line numbers start at 1. */
export interface Picked {
  from: number;
  to: number;
  open_on: number | null;
  title: string;
  headline: string;
  why: string;
  scores: Record<string, number>;
  warnings: string[];
}

export interface Limits {
  minSeconds: number;
  maxSeconds: number;
}

/** A teaser longer than this is not a teaser. */
const TEASER = 9;

const tidy = (text: string, max: number): string => text.trim().replace(/^["“](.*)["”]$/s, '$1').replace(/\s+/g, ' ').slice(0, max);

/** Turns line numbers into a moment, or null when they do not make sense or are far outside the wanted length. */
export function fromPicked(picked: Picked, lines: Line[], { minSeconds, maxSeconds }: Limits): Found | null {
  const from = Math.round(picked.from) - 1;
  const to = Math.round(picked.to) - 1;
  const first = lines[from];
  const last = lines[to];
  if (!first || !last || to < from) return null;
  const seconds = last.end - first.start;
  if (seconds < Math.min(5, minSeconds * 0.4) || seconds > maxSeconds * 1.6) return null;
  const strongest = picked.open_on === null ? -1 : Math.round(picked.open_on) - 1;
  const teaser = strongest > from && strongest <= to ? lines[strongest]! : null;
  const scores = Object.fromEntries(CLIP_CRITERIA.flatMap(({ id }) => {
    const mark = picked.scores[id];
    return typeof mark === 'number' && Number.isFinite(mark) ? [[id, Math.min(10, Math.max(0, mark))]] : [];
  }));
  return {
    start: first.start, end: last.end,
    title: tidy(picked.title, 200) || tidy(first.text, 80), headline: tidy(picked.headline, 120), hookLine: first.text.slice(0, 500), why: tidy(picked.why, 1000),
    score: totalScore(scores), scores,
    warnings: picked.warnings.map((w) => tidy(w, 200)).filter(Boolean).slice(0, 8),
    opening: teaser && teaser.end - teaser.start <= TEASER ? { start: teaser.start, end: teaser.end } : null,
  };
}

type Times = Pick<ClipCandidate, 'start' | 'end'>;

/** How much of the shorter one lies inside the other, 0..1. */
export function overlap(a: Times, b: Times): number {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  return shared <= 0 ? 0 : shared / Math.max(0.001, Math.min(a.end - a.start, b.end - b.start));
}

/**
 * What a newly found moment replaces, or null when it should not be added at all: the same stretch is already there with
 * a better score, or a person has decided about it, "no" included.
 */
export function replaces(found: Found, there: ClipCandidate[]): string[] | null {
  const same = there.filter((c) => overlap(c, found) > 0.5);
  return same.some((c) => c.status !== 'suggested' || c.score >= found.score) ? null : same.map((c) => c.id);
}

/** Lines that lie inside a stretch of time, or null when nothing is said there. */
export function stretchOf(lines: Line[], { start, end }: Times): Stretch | null {
  const from = lines.findIndex((l) => (l.start + l.end) / 2 >= start);
  const to = lines.findLastIndex((l) => (l.start + l.end) / 2 <= end);
  return from >= 0 && to >= from ? { from, to } : null;
}

type Edge = 'start' | 'end';

/** The place nearest to `seconds` where a clip can begin or end without cutting into a word. */
export function snapToWord(words: readonly TranscriptWord[], edge: Edge, seconds: number): number {
  let best = seconds;
  let distance = Infinity;
  for (const word of words) {
    const away = Math.abs(word[edge] - seconds);
    if (away < distance) {
      distance = away;
      best = word[edge];
    }
  }
  return best;
}

/** The next possible place in a direction, by word or by whole line. Stays where it is at the end of the recording. */
export function stepEdge(places: readonly Pick<TranscriptWord, Edge>[], edge: Edge, seconds: number, direction: 1 | -1): number {
  const at = places.map((p) => p[edge]);
  return (direction > 0 ? at.find((t) => t > seconds + 0.01) : at.findLast((t) => t < seconds - 0.01)) ?? seconds;
}

/** What a moment plays, in order: the teaser, then the moment. */
export const rangesOf = ({ start, end, opening }: Pick<ClipCandidate, 'start' | 'end' | 'opening'>): { start: number; end: number }[] => [...(opening ? [{ ...opening }] : []), { start, end }];

export const lengthOf = (moment: Pick<ClipCandidate, 'start' | 'end' | 'opening'>): number => rangesOf(moment).reduce((sum, r) => sum + r.end - r.start, 0);
