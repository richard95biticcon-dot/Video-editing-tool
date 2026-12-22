/** Long recordings are transcribed in pieces that overlap a little, and put together where nobody is speaking. */
import type { TranscriptWord } from '@cutroom/core';
import type { Heard } from './model';

export interface Piece {
  from: number;
  to: number;
}

/** Long enough to contain a pause and the same few words twice. */
const OVERLAP = 15;

export function cutUp(duration: number, longest = Infinity): Piece[] {
  if (duration <= longest) return [{ from: 0, to: duration }];
  const step = longest - OVERLAP;
  const count = Math.ceil((duration - OVERLAP) / step);
  return Array.from({ length: count }, (_, i) => ({ from: i * step, to: Math.min(duration, i * step + longest) }));
}

/** The middle of the longest pause in the part both pieces heard. */
function seam(words: TranscriptWord[], from: number, to: number): number {
  let at = (from + to) / 2;
  let longest = 0;
  let quietSince = from;
  for (const word of [...words.filter((w) => w.end > from && w.start < to), { start: to, end: to }]) {
    if (word.start - quietSince > longest) {
      longest = word.start - quietSince;
      at = (quietSince + word.start) / 2;
    }
    quietSince = Math.max(quietSince, word.end);
  }
  return at;
}

const SAME_WORD = 0.4;
const bare = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Every piece counts its speakers from one. The words both pieces heard tell who is who. */
function nameLike(before: TranscriptWord[], after: TranscriptWord[], taken: () => string): Map<string, string> {
  const votes = new Map<string, Map<string, number>>();
  for (const word of after) {
    const twin = before.find((w) => Math.abs(w.start - word.start) < SAME_WORD && bare(w.text) === bare(word.text));
    if (!twin) continue;
    const mine = votes.get(word.speaker!) ?? new Map<string, number>();
    mine.set(twin.speaker!, (mine.get(twin.speaker!) ?? 0) + 1);
    votes.set(word.speaker!, mine);
  }
  const names = new Map<string, string>();
  for (const label of new Set(after.map((w) => w.speaker!))) {
    const best = [...(votes.get(label) ?? [])].sort((a, b) => b[1] - a[1]).find(([name]) => ![...names.values()].includes(name));
    names.set(label, best?.[0] ?? taken());
  }
  return names;
}

export function join(heard: Heard[], pieces: Piece[]): Heard {
  const parts = heard.map(({ words }, i) => words.map((w) => ({ ...w, speaker: w.speaker ?? 'Speaker 1', start: w.start + pieces[i]!.from, end: w.end + pieces[i]!.from })));
  let count = new Set(parts[0]?.map((w) => w.speaker)).size;
  let out = parts[0] ?? [];
  for (const [i, part] of parts.entries()) {
    if (i === 0) continue;
    const { from } = pieces[i]!;
    const names = nameLike(out.filter((w) => w.end > from), part, () => `Speaker ${++count}`);
    const cut = seam(out, from, pieces[i - 1]!.to);
    const next = part.filter((w) => (w.start + w.end) / 2 >= cut).map((w) => ({ ...w, speaker: names.get(w.speaker)! }));
    out = [...out.filter((w) => (w.start + w.end) / 2 < cut), ...next];
  }
  const several = new Set(out.map((w) => w.speaker)).size > 1;
  return { language: heard.find((h) => h.words.length)?.language ?? 'und', words: out.map(({ speaker, ...w }) => (several ? { ...w, speaker } : w)) };
}
