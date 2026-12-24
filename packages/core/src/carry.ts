/** Chapters, notes and to-dos stay with the moment they were set on, whatever is cut out, put in or moved before it. */
import { produce } from 'immer';
import { footprintOf, placesIn, storyIn, stretchIn, type Place } from './notes';
import { exactFps } from './time';
import { sequenceDuration } from './timeline';
import type { Clip, Footprint, Marker, Project, Sequence } from './types';

/** A chapter of which less than this is left was cut out, seconds. */
const LEFT = 0.5;

/** Beats belong to the music, and what people said about a video is carried by `carryRemarks`. */
const isCarried = (m: Marker): boolean => !m.feedback && m.kind !== 'beat';

const PLACE = ['id', 'start', 'duration', 'enabled', 'assetId', 'sequenceId', 'sourceIn', 'speed', 'reversed', 'ramp'] as const satisfies readonly (keyof Clip)[];
/** Whether a clip is somewhere else now, or shows something else. Most edits are about colours, words or sound and move no moment. */
const movedIn = (old: Sequence, seq: Sequence): boolean => old.tracks.length !== seq.tracks.length || seq.tracks.some((track, i) => {
  const { clips } = old.tracks[i]!;
  return track.clips !== clips && (track.clips.length !== clips.length || track.clips.some((clip, j) => clip !== clips[j] && PLACE.some((key) => clip[key] !== clips[j]![key])));
});

/** Whether the time of a moment that is gone is still there, with a hole or another picture in it: what comes after it did not move. */
function isLeftOpen(then: Footprint, now: Sequence, place: (frame: number) => Place, frame: number): boolean {
  const next = storyIn(then).filter((t) => t.start > frame).sort((a, b) => a.start - b.start).map((t) => ({ t, now: place(t.start) })).find((n) => !n.now.gone);
  return next ? next.now.at === next.t.start : sequenceDuration(now) === then.to;
}

interface Move extends Pick<Marker, 'id' | 'at' | 'duration'> {
  /** Nothing of the chapter is left. */
  out?: true;
}

function movesIn(old: Sequence, seq: Sequence, became?: ReadonlyMap<string, readonly string[]>): Move[] {
  const known = new Map(old.markers.map((m) => [m.id, m]));
  // What the edit did to one itself is left as it is.
  const markers = seq.markers.filter((m) => isCarried(m) && known.get(m.id)?.at === m.at && known.get(m.id)?.duration === m.duration);
  if (!markers.length || old.fps !== seq.fps || !movedIn(old, seq)) return [];
  const then = footprintOf(old);
  const place = placesIn(then, seq, became);
  /** A chapter lasts until the next one that is still there begins, so they are gone through from the last one on. */
  let next = sequenceDuration(seq);
  return markers.sort((a, b) => b.at - a.at).flatMap((m): Move[] => {
    const now = stretchIn(place, m.at, m.duration);
    const open = now.gone && isLeftOpen(then, seq, place, m.at);
    const { at, duration } = open ? m : now;
    if (m.kind === 'chapter') {
      if (now.gone && !open && next - at < LEFT * exactFps(seq.fps)) return [{ id: m.id, at, duration, out: true }];
      next = at;
    }
    return at === m.at && duration === m.duration ? [] : [{ id: m.id, at, duration }];
  });
}

export function carryMarkers(before: Project, after: Project, became?: ReadonlyMap<string, readonly string[]>): Project {
  const moves = Object.values(after.sequences).flatMap((seq) => {
    const old = before.sequences[seq.id];
    const found = old && old.tracks !== seq.tracks ? movesIn(old, seq, became) : [];
    return found.length ? [{ id: seq.id, found: new Map(found.map((m) => [m.id, m])) }] : [];
  });
  if (!moves.length) return after;
  return produce(after, (draft) => {
    for (const { id, found } of moves) {
      const seq = draft.sequences[id]!;
      seq.markers = seq.markers.filter((m) => !found.get(m.id)?.out);
      for (const marker of seq.markers) {
        const move = found.get(marker.id);
        if (move) Object.assign(marker, { at: move.at, duration: move.duration });
      }
      seq.markers.sort((a, b) => a.at - b.at);
    }
  });
}
