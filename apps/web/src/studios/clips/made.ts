/** Finished clips, each with the other versions there are of it. */
import { sourceSpan, type ClipCandidate, type Project, type Sequence } from '@cutroom/core';
import { rangesOf } from './moments';

export interface Made {
  moment: ClipCandidate;
  sequence: Sequence;
  /** Other shapes, languages and tries, oldest first. */
  versions: Sequence[];
}

/** How much of a sequence's picture comes out of a moment, 0 to 1. */
function share(seq: Sequence, moment: ClipCandidate): number {
  let inside = 0;
  let total = 0;
  for (const clip of seq.tracks.filter((t) => t.role === 'main').flatMap((t) => t.clips)) {
    const seconds = sourceSpan(clip, seq.fps);
    total += seconds;
    // Finished clips reach a breath past the words at both ends.
    if (clip.assetId === moment.assetId) inside += Math.max(0, ...rangesOf(moment).map((r) => Math.min(r.end + 0.3, clip.sourceIn + seconds) - Math.max(r.start - 0.3, clip.sourceIn)));
  }
  return total ? inside / total : 0;
}

/** A copy is not marked as one, so it is recognised by its picture: that works for copies made anywhere in the app. */
export function madeClips({ clip, sequences }: Pick<Project, 'clip' | 'sequences'>): Made[] {
  const made = clip.candidates.flatMap((moment): Made[] => {
    const sequence = moment.sequenceId ? sequences[moment.sequenceId] : undefined;
    return sequence ? [{ moment, sequence, versions: [] }] : [];
  });
  const own = new Set(made.map((m) => m.sequence.id));
  for (const seq of Object.values(sequences).filter((s) => !own.has(s.id)).sort((a, b) => a.createdAt - b.createdAt)) {
    const [best] = made.map((m) => ({ m, share: share(seq, m.moment) })).sort((a, b) => b.share - a.share);
    if (best && best.share > 0.8) best.m.versions.push(seq);
  }
  return made;
}
