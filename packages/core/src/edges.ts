/** Edges that lie at the same time and move as one: those of clips that were selected together, and of what stands on a card. */
import { clipEnd, findClip } from './timeline';
import type { Sequence, Track } from './types';

/** Frames. Edges that are this close were meant to be at the same time. */
const TOGETHER = 2;

export interface SharedEdge {
  id: string;
  /** Which of its edges go along: the left one, the right one or both. */
  head: boolean;
  tail: boolean;
}

/**
 * What goes along when the left edge of a clip (`head`) or the right one (`tail`) moves, because it begins or ends there as well: the clips that are
 * `named`, and whatever stands on a card. An empty list of names leaves the clip on its own.
 */
export function sharedEdges(seq: Sequence, id: string, moved: Pick<SharedEdge, 'head' | 'tail'>, named: readonly string[] | undefined, canEdit: (track: Track) => boolean): SharedEdge[] {
  const found = findClip(seq, id);
  if (!found || named?.length === 0) return [];
  const { clip, track } = found;
  const near = (a: number, b: number) => Math.abs(a - b) <= TOGETHER;
  // Captions belong to their words, and end when those do.
  const onIt = clip.kind === 'solid' ? seq.tracks.slice(seq.tracks.indexOf(track) + 1).filter((t) => t.kind === 'video' && t.role !== 'captions' && !t.hidden) : [];
  const theirs = seq.tracks.flatMap((t) => (canEdit(t) ? t.clips.filter((c) => c.id !== id && (onIt.includes(t) || named?.includes(c.id))) : []));
  return theirs.flatMap((c) => {
    const [head, tail] = [moved.head && near(c.start, clip.start), moved.tail && near(clipEnd(c), clipEnd(clip))];
    return head || tail ? [{ id: c.id, head, tail }] : [];
  });
}
