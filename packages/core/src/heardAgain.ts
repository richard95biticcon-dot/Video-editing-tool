/**
 * Somebody has a recording listened to once more, or brings a transcript of their own, and its words are counted differently from then on. What is
 * kept by the number of a word, its correction and the captions that show it, finds that word in the new transcript here. Who speaks and what is
 * covered is kept by the second and needs nothing.
 */
import { wordTimes } from './captions';
import type { History, HistoryEntry } from './history';
import { heardIn } from './shelf';
import { allClips } from './timeline';
import { needsFix, type Range } from './transcripts';
import type { Project, Transcript, TranscriptWord } from './types';

/** Seconds. A file from another program knows when a line begins, but not when each of its words does. */
const NEAR = 2.5;
/** Seconds within which something is said at the same moment, whatever stands around it. */
const AT_ONCE = 0.5;

const bare = (text = ''): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const middle = ({ start, end }: TranscriptWord): number => (start + end) / 2;

/** The number each old word has now. `same` holds those that were heard again, `near` also those that were understood in another way. */
function numbersOf(before: readonly TranscriptWord[], after: readonly TranscriptWord[], fixed: (index: number) => string | undefined): { same: Map<number, number>; near: Map<number, number> } {
  const [old, now] = [before.map((w) => bare(w.text)), after.map((w) => bare(w.text))];
  const taken = new Set<number>();
  /** Each old word with a free one that is said within so many seconds. The best pairs go first, so that no word takes the place of its twin in the next sentence. */
  const pair = (within: number, suits: (i: number, j: number, far: number) => number | null): Map<number, number> => {
    const pairs: { i: number; j: number; worth: number }[] = [];
    let first = 0;
    before.forEach((word, i) => {
      const at = middle(word);
      while (first < after.length && middle(after[first]!) < at - within) first++;
      for (let j = first; j < after.length && middle(after[j]!) <= at + within; j++) {
        const worth = taken.has(j) ? null : suits(i, j, Math.abs(middle(after[j]!) - at));
        if (worth !== null) pairs.push({ i, j, worth });
      }
    });
    const found = new Map<number, number>();
    for (const { i, j } of pairs.sort((a, b) => b.worth - a.worth)) {
      if (found.has(i) || taken.has(j)) continue;
      found.set(i, j);
      taken.add(j);
    }
    return found;
  };
  // "The" is said all the time. The one meant is the one between the same words.
  const same = pair(NEAR, (i, j, far) => {
    if (!now[j] || (now[j] !== old[i] && now[j] !== bare(fixed(i)))) return null;
    const beside = [-2, -1, 1, 2].filter((by) => old[i + by] && old[i + by] === now[j + by]).length;
    return beside || far <= AT_ONCE ? beside - far / NEAR : null;
  });
  const others = pair(AT_ONCE, (i, _, far) => (same.has(i) ? null : -far));
  return { same, near: new Map([...others, ...same]) };
}

/** The number that each word of a recording gets in its other transcript. Words that nothing was heard for have none. */
export const newNumbers = ({ fixes }: Pick<Project, 'fixes'>, assetId: string, before: readonly TranscriptWord[], after: readonly TranscriptWord[]): Map<number, number> =>
  numbersOf(before, after, (i) => fixes[`${assetId}:${i}`]).near;

/** Something with the names of words in it, wherever they stand, called by their new numbers. The same thing when there are none. */
function renumbered(value: unknown, name: (text: string) => string): unknown {
  if (typeof value === 'string') return name(value);
  if (Array.isArray(value)) {
    const next = value.map((v) => renumbered(v, name));
    return next.some((v, i) => v !== value[i]) ? next : value;
  }
  if (!value || typeof value !== 'object') return value;
  const entries = Object.entries(value);
  const next = entries.map(([key, v]) => [name(key), renumbered(v, name)] as const);
  return next.some(([key, v], i) => key !== entries[i]![0] || v !== entries[i]![1]) ? Object.fromEntries(next) : value;
}

/** Undo steps from before a recording got other words, so that they still find theirs. */
export function renumberedSteps(history: History, assetId: string, numbers: ReadonlyMap<number, number>): History {
  const start = `${assetId}:`;
  const name = (text: string): string => {
    const index = text.startsWith(start) ? Number(text.slice(start.length)) : NaN;
    if (Number.isNaN(index)) return text;
    // One that is gone must not be taken for the word that has its number now.
    return numbers.has(index) ? `${start}${numbers.get(index)}` : `${start}gone ${index}`;
  };
  const anew = (entry: HistoryEntry): HistoryEntry => {
    const [patches, inverse] = [renumbered(entry.patches, name), renumbered(entry.inverse, name)] as [HistoryEntry['patches'], HistoryEntry['inverse']];
    return patches === entry.patches && inverse === entry.inverse ? entry : { ...entry, patches, inverse };
  };
  return { ...history, past: history.past.map(anew), future: history.future.map(anew) };
}

/** Seconds that it takes to say a word: at least, and at most where there is no telling when it is said. */
const [LEAST, USUAL] = [0.12, 0.45];
/** Seconds by which the loud part of a gap is found too short at each end. */
const EDGE = 0.12;

/** When somebody can have said so many words in these stretches between two others: where it is loud, or else in the first one that is long enough. */
function roomFor(count: number, gaps: readonly Range[], reactions: readonly Range[]): Range | null {
  const least = count * LEAST;
  for (const { start, end } of gaps) {
    const loud = reactions.filter((r) => r.end > start && r.start < end);
    const part = { start: Math.max(start, Math.min(...loud.map((r) => r.start)) - EDGE), end: Math.min(end, Math.max(...loud.map((r) => r.end)) + EDGE) };
    if (loud.length && part.end - part.start >= least) return part;
  }
  const gap = gaps.find((g) => g.end - g.start >= least);
  return gap ? { start: gap.start, end: Math.min(gap.end, gap.start + count * USUAL) } : null;
}

/** Words that somebody typed because the transcriber did not hear them. They come after the word with this number, -1 for the first of all. */
export interface TypedIn {
  after: number;
  text: string;
}

/** A transcript with such words in it, and the numbers they have there. `heard` are the stretches of the recording that are on show. Those there is no time for are left. */
export function withTypedIn(transcript: Transcript, typed: readonly TypedIn[], heard: readonly Range[]): { transcript: Transcript; added: { from: number; to: number }[]; left: TypedIn[] } {
  const words: TranscriptWord[] = [];
  const added: { from: number; to: number }[] = [];
  const left: TypedIn[] = [];
  const { words: old, reactions = [] } = transcript;
  for (let i = -1; i < old.length; i++) {
    if (i >= 0) words.push(old[i]!);
    for (const one of typed) {
      if (one.after !== i) continue;
      const texts = one.text.split(/\s+/).filter(Boolean);
      const [start, end] = [old[i]?.end ?? 0, old[i + 1]?.start ?? Infinity];
      const gaps = heard.map((r) => ({ start: Math.max(r.start, start), end: Math.min(r.end, end) })).filter((r) => r.end > r.start);
      const room = roomFor(texts.length, gaps, reactions);
      if (!room) {
        left.push(one);
        continue;
      }
      const { speaker } = old[i] ?? old[i + 1] ?? {};
      added.push({ from: words.length, to: words.length + texts.length - 1 });
      words.push(...wordTimes(texts, room).map((time, k): TranscriptWord => ({ text: texts[k]!, ...time, ...(speaker ? { speaker } : {}) })));
    }
  }
  return { transcript: { ...transcript, words }, added, left };
}

export function recountWords({ fixes, sequences, brand }: Pick<Project, 'fixes' | 'sequences' | 'brand'>, assetId: string, before: readonly TranscriptWord[], after: readonly TranscriptWord[]): void {
  const ref = (index: number): string => `${assetId}:${index}`;
  const { same, near } = numbersOf(before, after, (i) => fixes[ref(i)]);
  const kept: Record<string, string> = {};
  for (let i = 0, end = 1; i < before.length; i = end++) {
    // Words that were joined to the one before go along with it or not at all: half of a name would be left over.
    while (fixes[ref(end)] === '') end++;
    const at = same.get(i);
    if (at === undefined) continue;
    const run = Array.from({ length: end - i }, (_, k) => i + k);
    if (!run.every((k) => same.get(k) === at + k - i && bare(before[k]!.text) === bare(after[at + k - i]!.text))) continue;
    for (const k of run) {
      const text = fixes[ref(k)];
      if (text !== undefined && needsFix(after[at + k - i]!.text, text, brand.spellings)) kept[ref(at + k - i)] = text;
    }
  }
  for (const key of Object.keys(fixes)) if (heardIn(key) === assetId) delete fixes[key];
  Object.assign(fixes, kept);
  for (const { clip } of Object.values(sequences).flatMap(allClips)) {
    for (const word of clip.caption?.words ?? []) {
      if (!word.ref || heardIn(word.ref) !== assetId) continue;
      const to = near.get(Number(word.ref.slice(assetId.length + 1)));
      if (to === undefined) delete word.ref;
      else word.ref = ref(to);
    }
  }
}
