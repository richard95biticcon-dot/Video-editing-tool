/**
 * Rows of clips over and under the main track, where every clip belongs to a moment. When one of them gets shorter or goes, what touched it closes up,
 * and when one gets longer, it pushes what is in its way. What is linked goes together, by the same number of frames or not at all: the sound of a shot
 * of the story stays where the story has that shot.
 */
import { mainTrack } from './closed';
import { clipEnd } from './timeline';
import type { Clip, Sequence, Track } from './types';

/** Where a clip ended on its track, and by how many frames that end goes to the right, or to the left when it is negative. */
export interface End {
  track: Track;
  at: number;
  by: number;
  /** The clip that ends there, when it is still there. It counts as if its end had gone that far already. */
  clip?: string;
}

interface Place {
  clip: Clip;
  track: Track;
  index: number;
}

/** What is linked, as one body. It is held when a part of it lies in the story, or on a track that may not be changed. */
interface Body {
  parts: Place[];
  held: boolean;
}

function bodiesOf(seq: Sequence, canEdit: (track: Track) => boolean): (clip: Clip) => Body {
  const story = mainTrack(seq);
  const [byLink, alone] = [new Map<string, Body>(), new Map<string, Body>()];
  for (const track of seq.tracks) {
    const held = track.id === story?.id || !canEdit(track);
    for (const [index, clip] of track.clips.entries()) {
      const known = clip.linkId ? byLink.get(clip.linkId) : undefined;
      const body = known ?? { parts: [], held: false };
      body.parts.push({ clip, track, index });
      body.held ||= held;
      if (!known) (clip.linkId ? byLink : alone).set(clip.linkId ?? clip.id, body);
    }
  }
  return (clip) => (clip.linkId ? byLink.get(clip.linkId) : alone.get(clip.id))!;
}

/**
 * By how many frames everything behind these ends has to move out of the way, and how many of those frames there is no room for, because something is
 * in the way that stays.
 */
function pushed(seq: Sequence, ends: readonly End[], canEdit: (track: Track) => boolean): { moves: Map<Body, number>; lacks: number } {
  const bodyOf = bodiesOf(seq, canEdit);
  const moves = new Map<Body, number>();
  let lacks = 0;
  const waiting = ends.flatMap(({ track, at, by }) => {
    const next = track.clips.find((c) => c.start >= at);
    return next ? [{ body: bodyOf(next), by: at + by - next.start }] : [];
  });
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const { body, by } = next;
    if (by <= (moves.get(body) ?? 0)) continue;
    if (body.held) {
      lacks = Math.max(lacks, by);
      continue;
    }
    moves.set(body, by);
    for (const { clip, track, index } of body.parts) {
      const after = track.clips[index + 1];
      if (after) waiting.push({ body: bodyOf(after), by: clipEnd(clip) + by - after.start });
    }
  }
  return { moves, lacks };
}

/** By how many frames clips can get longer at these ends, of those that are wanted. */
export const roomInRow = (seq: Sequence, ends: readonly End[], canEdit: (track: Track) => boolean): number =>
  Math.max(0, ...ends.map((e) => e.by)) - pushed(seq, ends, canEdit).lacks;

/** By how many frames everything behind these ends closes up. The ends are where they were, and what ended there is gone or shorter already. */
function closing(seq: Sequence, ends: readonly End[], canEdit: (track: Track) => boolean): Map<Body, number> {
  const bodyOf = bodiesOf(seq, canEdit);
  const moves = new Map<Body, number>();
  const rows = new Map<string, End[]>();
  for (const end of ends) rows.set(end.track.id, [...(rows.get(end.track.id) ?? []), end]);
  /** How far what comes before a clip has moved. */
  const moved = (before: Clip | undefined): number => (before ? moves.get(bodyOf(before)) ?? 0 : 0);
  const endNow = (clip: Clip, track: Track): number => {
    const own = rows.get(track.id)?.find((h) => h.clip === clip.id);
    return Math.min(clipEnd(clip), own ? own.at + own.by : Infinity);
  };
  /** How far a clip wants to go, which only one does that touched what is gone or moves. */
  const wanted = ({ clip, track, index }: Place): number => {
    const holes = rows.get(track.id);
    if (!holes) return 0;
    const before = track.clips[index - 1];
    let [edge, by] = [clip.start, 0];
    // Of several that went one beside the other, each leaves a hole.
    for (let hole = holes.find((h) => h.at === edge); hole; hole = holes.find((h) => h.at === edge)) {
      by -= hole.by;
      edge += hole.by;
    }
    return before && clipEnd(before) === edge ? by + moved(before) : by;
  };
  const room = ({ clip, track, index }: Place): number => clip.start - (index ? endNow(track.clips[index - 1]!, track) : 0) + moved(track.clips[index - 1]);
  const free = [...new Set(seq.tracks.filter((t) => rows.has(t.id)).flatMap((t) => t.clips.map(bodyOf)))].filter((body) => !body.held);
  // One body can hang on several others, so this goes on until nobody moves any further.
  for (let more = true; more;) {
    more = false;
    for (const body of free) {
      const by = Math.min(Math.max(...body.parts.map(wanted)), ...body.parts.map(room));
      if (by <= (moves.get(body) ?? 0)) continue;
      moves.set(body, by);
      more = true;
    }
  }
  return moves;
}

/** Lets what comes behind these ends close up or make room. All of them go in one direction. */
export function moveRow(seq: Sequence, ends: readonly End[], canEdit: (track: Track) => boolean): void {
  const longer = ends.some((e) => e.by > 0);
  const moves = longer ? pushed(seq, ends, canEdit).moves : closing(seq, ends.filter((e) => e.by), canEdit);
  for (const [{ parts }, by] of moves) for (const { clip } of parts) clip.start += longer ? by : -by;
}
