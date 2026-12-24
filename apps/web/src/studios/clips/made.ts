/** Finished clips, each with the other versions there are of it. */
import { mergeRanges, sourceSpan, type ClipCandidate, type Project, type Range, type Sequence, type TrackRole } from '@cutroom/core';
import { rangesOf } from './moments';

export interface Made {
  moment: ClipCandidate;
  sequence: Sequence;
  /** Other shapes, languages and tries, oldest first. */
  versions: Sequence[];
}

const shots = (seq: Sequence, role: TrackRole): (Range & { assetId: string | undefined })[] =>
  seq.tracks.filter((t) => t.role === role).flatMap((t) => t.clips).map((c) => ({ assetId: c.assetId, start: c.sourceIn, end: c.sourceIn + sourceSpan(c, seq.fps) }));

/** Whether a finished clip has nothing to look at but what the recipe puts there: a colour or a picture, and the wave. */
export function isBare({ assets, clip: { recipe } }: Pick<Project, 'assets' | 'clip'>, { moment, sequence: { built, tracks } }: Made): boolean {
  const shows = built?.clip?.cut && tracks.some((t) => t.role === 'main' && t.clips.some((c) => c.kind === 'video' || (c.kind === 'image' && c.assetId !== recipe.backdropAssetId)));
  return assets[moment.assetId]?.kind === 'audio' && !shows;
}

/** How much of a sequence's recording is also in a finished clip, or in the moment it came from, 0 to 1. */
function share(seq: Sequence, { moment, sequence }: Made): number {
  // A recording that is only sound lies with the voices, and what is on the main track says nothing about it.
  const role = shots(sequence, 'voice').some((s) => s.assetId === moment.assetId) ? 'voice' : 'main';
  // The moment counts too: it is where the pauses are that the clip left out. Clips reach a breath past the words at both ends.
  const own = shots(sequence, role);
  const marked = rangesOf(moment).map((r) => ({ start: r.start - 0.3, end: r.end + 0.3 }));
  // Taken from a finished cut, it has several recordings: everybody can have a microphone of their own.
  const known = new Map([...new Set(own.map((s) => s.assetId))].map((id) => [id, mergeRanges([...(id === moment.assetId ? marked : []), ...own.filter((s) => s.assetId === id)])]));
  let inside = 0;
  let total = 0;
  for (const { assetId, start, end } of shots(seq, role)) {
    total += end - start;
    inside += (known.get(assetId) ?? []).reduce((sum, r) => sum + Math.max(0, Math.min(r.end, end) - Math.max(r.start, start)), 0);
  }
  return total ? inside / total : 0;
}

/** A copy is not marked as one, so it is recognised by what it shows or says: that works for copies made anywhere in the app. */
export function madeClips({ clip, sequences }: Pick<Project, 'clip' | 'sequences'>): Made[] {
  const made = clip.candidates.flatMap((moment): Made[] => {
    const sequence = moment.sequenceId ? sequences[moment.sequenceId] : undefined;
    return sequence ? [{ moment, sequence, versions: [] }] : [];
  });
  const own = new Set(made.map((m) => m.sequence.id));
  for (const seq of Object.values(sequences).filter((s) => !own.has(s.id)).sort((a, b) => a.createdAt - b.createdAt)) {
    const [best] = made.map((m) => ({ m, share: share(seq, m) })).sort((a, b) => b.share - a.share);
    if (best && best.share > 0.7) best.m.versions.push(seq);
  }
  return made;
}
