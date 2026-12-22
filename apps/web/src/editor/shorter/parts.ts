/** Cutting a finished video down to a set length: what it is made of, and what is left when some of it goes. */
import { allClips, cardTexts, clipEnd, exactFps, mergeRanges, sentences, sequenceDuration, subtractRanges, timelineWords, visibleTracks, type Project, type Range, type Sequence, type Transcripts } from '@cutroom/core';
import type { BeatRole } from '@cutroom/core/marketing';

/** A line somebody says, or a stretch in which nobody speaks. Times are seconds on the timeline. */
export interface Part {
  id: string;
  start: number;
  end: number;
  /** The words, or for a silent stretch the title that is on screen, or the name of the shot. */
  text: string;
  said: boolean;
  role?: BeatRole;
}

/** A quiet stretch at least this long is something to look at. Anything shorter is a pause that belongs to the lines around it. */
const SHOT = 1.4;
/** Room left around a kept line, so no word is clipped and the cut has a breath. */
const LEAD = 0.12;
const TAIL = 0.28;

export function partsOf(project: Project, seq: Sequence, transcripts: Transcripts): Part[] {
  const fps = exactFps(seq.fps);
  const length = sequenceDuration(seq) / fps;
  const clips = visibleTracks(seq).flatMap((track) => track.clips.filter((c) => c.enabled).map((clip) => ({ clip, track, start: clip.start / fps, end: clipEnd(clip) / fps })));
  const roles = allClips(seq).filter(({ clip }) => clip.beat).map(({ clip }) => ({ role: clip.beat!, start: clip.start / fps, end: clipEnd(clip) / fps }));
  const roleAt = (at: number): { role?: BeatRole } => {
    const role = roles.find((r) => r.start <= at && at < r.end)?.role;
    return role ? { role } : {};
  };
  const seen = (start: number, end: number): string => {
    const over = (c: { start: number; end: number }) => Math.min(end, c.end) - Math.max(start, c.start);
    const visible = clips.filter((c) => over(c) > 0.2);
    const titles = visible.filter((c) => (c.clip.text || c.clip.card) && c.track.role !== 'captions').map((c) => (c.clip.text?.text ?? cardTexts(c.clip.card!).join(', ')).replaceAll('*', '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (titles.length) return titles.slice(0, 2).join(' / ');
    return visible.filter((c) => c.clip.kind !== 'text').sort((a, b) => over(b) - over(a))[0]?.clip.name ?? 'Nothing on screen';
  };

  const spoken = sentences(timelineWords(project, seq, transcripts)).map((s): Omit<Part, 'id'> => ({ start: s.start, end: Math.min(length, s.end), text: s.text, said: true, ...roleAt((s.start + s.end) / 2) }));
  const quiet = subtractRanges([{ start: 0, end: length }], mergeRanges(spoken)).filter((r) => r.end - r.start >= SHOT);
  // Where shots change, a quiet stretch falls into parts that can be kept or dropped on their own.
  const cuts = clips.filter((c) => c.track.role === 'main' || c.track.role === 'broll').flatMap((c) => [c.start, c.end]);
  const shots = quiet.flatMap(({ start, end }) => {
    const inside = [...new Set(cuts)].filter((at) => at > start + 0.6 && at < end - 0.6).sort((a, b) => a - b);
    const edges = [start, ...inside.filter((at, i) => i === 0 || at - inside[i - 1]! >= 0.6), end];
    return edges.slice(1).map((to, i): Omit<Part, 'id'> => ({ start: edges[i]!, end: to, text: seen(edges[i]!, to), said: false, ...roleAt((edges[i]! + to) / 2) }));
  });
  return [...spoken, ...shots].sort((a, b) => a.start - b.start).map((part, i) => ({ id: `p${i + 1}`, ...part }));
}

/** The stretches of time that stay. Neighbours that are both kept stay joined, with the pause between them as it was. */
export function kept(parts: Part[], keep: ReadonlySet<string>, length: number): Range[] {
  const out: Range[] = [];
  parts.forEach((part, i) => {
    if (!keep.has(part.id)) return;
    const [before, after] = [parts[i - 1], parts[i + 1]];
    const joined = before && keep.has(before.id);
    if (joined) {
      out.at(-1)!.end = endOf(part, after, length);
      return;
    }
    const room = part.start - (before?.end ?? 0);
    out.push({ start: part.said ? part.start - Math.min(LEAD, room / 2) : part.start, end: endOf(part, after, length) });
  });
  return out;
}

function endOf(part: Part, after: Part | undefined, length: number): number {
  if (!after) return length;
  return part.said ? part.end + Math.min(TAIL, Math.max(0, after.start - part.end) / 2) : part.end;
}

export const lengthOf = (ranges: Range[]): number => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

/** Rounding and a breath after the last word may take a little more than was asked for. */
export const ROOM = 0.4;

const ROLE_WEIGHT: Partial<Record<BeatRole, number>> = { hook: 100, cta: 95, offer: 82, proof: 74, demo: 64, benefit: 60, turn: 56, mechanism: 52, problem: 50, agitate: 40 };
const ASKS = /\b(link|today|try|follow|subscribe|shop|order|get yours|sign up|download|book|buy|click|tap|comment)\b/i;
/** Openers that lean on the line before, so the line says little without it. */
const LEANS = /^(and|so|but|because|which|or|also|anyway|yeah|okay|well|um|uh)\b/i;

/** How much a part does for the video when it has to stand almost alone. */
function weight(part: Part, i: number, all: Part[]): number {
  if (part.role) return ROLE_WEIGHT[part.role] ?? 45;
  if (i === 0) return 100;
  const asks = ASKS.test(part.text);
  if (i === all.length - 1) return asks || !part.said ? 92 : 58;
  const words = part.text.split(/\s+/).length;
  return 40 + (asks ? 18 : 0) + (/\d/.test(part.text) ? 12 : 0) + (/\byou(r|'re)?\b/i.test(part.text) ? 5 : 0) + (part.said ? 0 : -14)
    + (words >= 5 && words <= 20 ? 5 : words < 4 ? -14 : 0) + (LEANS.test(part.text) ? -9 : 0);
}

/** A scrap of a line is not worth its place, even when there is room for it. */
const WORTH = 35;

/**
 * A first choice without Claude: the opening and the ending, then whatever carries most and still fits. Lines next to one
 * that is already in are preferred, because people finish a thought over two or three sentences.
 */
export function choose(parts: Part[], target: number, length: number): Set<string> {
  const weights = parts.map(weight);
  const keep = new Set<string>();
  const left = new Set(parts.keys());
  while (left.size) {
    const best = [...left].map((i) => ({ i, score: weights[i]! + (keep.has(parts[i - 1]?.id ?? '') ? 8 : 0) + (keep.has(parts[i + 1]?.id ?? '') ? 4 : 0) })).sort((a, b) => b.score - a.score)[0]!;
    if (best.score < WORTH) break;
    left.delete(best.i);
    const id = parts[best.i]!.id;
    if (lengthOf(kept(parts, new Set([...keep, id]), length)) <= target + ROOM) keep.add(id);
  }
  // Even the shortest line may be longer than what was asked for. Something is better than an empty video.
  if (!keep.size && parts.length) keep.add(parts.reduce((a, b) => (b.end - b.start < a.end - a.start ? b : a)).id);
  return keep;
}

/** Brings a choice down to the length by dropping what matters least, in the order given. */
export function fit(parts: Part[], keep: string[], dropFirst: string[], target: number, length: number): Set<string> {
  const known = new Set(parts.map((p) => p.id));
  const out = new Set(keep.filter((id) => known.has(id)));
  if (!out.size) return choose(parts, target, length);
  const order = [...dropFirst.filter((id) => out.has(id)), ...parts.map((p, i) => ({ id: p.id, w: weight(p, i, parts) })).filter(({ id }) => out.has(id) && !dropFirst.includes(id)).sort((a, b) => a.w - b.w).map(({ id }) => id)];
  for (const id of order) {
    if (out.size === 1 || lengthOf(kept(parts, out, length)) <= target + ROOM) break;
    out.delete(id);
  }
  return out;
}
