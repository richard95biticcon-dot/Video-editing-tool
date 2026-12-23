/** What becomes of the clips on a track where others are laid down, so that nothing goes without a word. */
import { clipEnd, type Clip } from '@cutroom/core';

type Stretch = Pick<Clip, 'start' | 'duration'>;

export interface Covered {
  /** Nothing of them is left. */
  gone: Clip[];
  /** They go on before and behind what was laid down. */
  parted: Clip[];
  /** They lose so many frames at one end, or at both. */
  shorter: { clip: Clip; frames: number }[];
}

export function coveredBy(there: readonly Clip[], laid: readonly Stretch[]): Covered {
  const covered: Covered = { gone: [], parted: [], shorter: [] };
  for (const clip of there) {
    const over = laid.filter((l) => l.start < clipEnd(clip) && clipEnd(l) > clip.start);
    const frames = over.reduce((sum, l) => sum + Math.min(clipEnd(l), clipEnd(clip)) - Math.max(l.start, clip.start), 0);
    if (!frames) continue;
    if (frames >= clip.duration) covered.gone.push(clip);
    else if (over.some((l) => l.start > clip.start && clipEnd(l) < clipEnd(clip))) covered.parted.push(clip);
    else covered.shorter.push({ clip, frames });
  }
  return covered;
}

/** `"tram.mov" goes, "beach.mov" loses 0.40s`. Null when nothing is covered. */
export function coverWords({ gone, parted, shorter }: Covered, seconds: (frames: number) => number): string | null {
  const [first, second] = shorter;
  const parts = [
    gone.length > 1 ? `${gone.length} clips go` : gone[0] && `"${gone[0].name}" goes`,
    parted[0] && `"${parted[0].name}" is cut in two`,
    second ? `${shorter.length} clips lose ${seconds(shorter.reduce((sum, s) => sum + s.frames, 0)).toFixed(2)}s` : first && `"${first.clip.name}" loses ${seconds(first.frames).toFixed(2)}s`,
  ].filter((part) => !!part);
  return parts.length ? parts.join(', ') : null;
}

/**
 * The shot in front of which clips go that are dragged to a cut, with their beginning or with their end, as near to it as `reach` frames. They would
 * cover what is there, and hardly anybody who drags a shot to a cut wants that. Undefined anywhere else.
 */
export function shotBehind(there: readonly Clip[], { start, duration }: Stretch, reach: number): Clip | undefined {
  let [best, near] = [undefined as Clip | undefined, reach];
  for (const [i, clip] of there.entries()) {
    const before = there[i - 1];
    // With its end it only comes to a cut between two shots. Behind a gap there is room for it.
    const off = Math.min(Math.abs(clip.start - start), before && clipEnd(before) === clip.start ? Math.abs(clip.start - start - duration) : Infinity);
    if (off <= near && !(best && off === near)) [best, near] = [clip, off];
  }
  return best;
}
