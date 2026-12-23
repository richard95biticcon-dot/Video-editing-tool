/**
 * Somebody has a recording listened to once more, or brings a transcript of their own, and its words are counted differently from then on. What is
 * kept by the number of a word, its correction and the captions that show it, finds that word in the new transcript here. Who speaks and what is
 * covered is kept by the second and needs nothing.
 */
import { heardIn } from './shelf';
import { allClips } from './timeline';
import type { Project, TranscriptWord } from './types';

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

export function recountWords({ fixes, sequences }: Pick<Project, 'fixes' | 'sequences'>, assetId: string, before: readonly TranscriptWord[], after: readonly TranscriptWord[]): void {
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
      if (text !== undefined && text !== after[at + k - i]!.text.trim()) kept[ref(at + k - i)] = text;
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
