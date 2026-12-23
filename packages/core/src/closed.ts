/**
 * A main track without gaps. Once a sequence keeps it closed up, the rule holds after every edit, whoever made it: the
 * main track closes, and what lies over footage that moved goes along with that footage.
 */
import { clipEnd, consumed, insertClip, positionOfSourceTime, removeClip, sortTrack, sourceSpan } from './timeline';
import type { Clip, Sequence, Track } from './types';

export const mainTrack = (seq: Pick<Sequence, 'tracks'>): Track | undefined => seq.tracks.find((t) => t.role === 'main');

export const isKeptClosed = (seq: Sequence, track: Pick<Track, 'id'>): boolean => Boolean(seq.closedUp) && mainTrack(seq)?.id === track.id;

/** On a track that is kept closed, its own later clips follow, whatever was asked for. The other tracks go along with their footage. */
export const rippleFor = <R extends 'none' | 'track' | 'all'>(seq: Sequence, tracks: readonly Track[], wanted: R): R | 'track' => (tracks.some((t) => isKeptClosed(seq, t)) ? 'track' : wanted);

/** The tracks an insert makes room on. Beside a main track that is kept closed, only those that receive something. */
export const openedBy = (seq: Sequence, receiving: readonly Track[], all: Track[]): Track[] => (seq.closedUp ? all.filter((t) => receiving.includes(t)) : all);

/** The cut on a track, its start or its end, that lies nearest to a frame. */
export function nearestCut(track: Pick<Track, 'clips'>, frame: number): number {
  return track.clips.map(clipEnd).reduce((best, cut) => (Math.abs(cut - frame) < Math.abs(best - frame) ? cut : best), 0);
}

function close(track: Track): void {
  let cursor = 0;
  for (const clip of track.clips) {
    if (clip.start !== cursor) clip.start = cursor;
    cursor += clip.duration;
  }
}

/**
 * On a track that is kept closed, moving clips changes their order and nothing else. `moving` holds copies of the clips
 * and the tracks they come from; they go to the cut nearest to where the first of them was dragged.
 */
export function reorder(home: Track, moving: readonly { clip: Clip; from: Track }[], delta: number): void {
  const clips = [...moving].sort((a, b) => a.clip.start - b.clip.start);
  const at = Math.max(0, clips[0]!.clip.start + delta);
  // The same place once the clips themselves are gone from in front of it.
  const place = clips.reduce((frame, { clip, from }) => (from.id === home.id && clip.start < at ? frame - Math.min(clip.duration, at - clip.start) : frame), at);
  for (const { clip, from } of clips) removeClip(from, clip.id);
  close(home);
  let cut = nearestCut(home, place);
  const length = clips.reduce((sum, { clip }) => sum + clip.duration, 0);
  for (const clip of home.clips) if (clip.start >= cut) clip.start += length;
  for (const { clip } of clips) {
    clip.start = cut;
    cut += clip.duration;
    insertClip(home, clip);
  }
}

const isStill = (clip: Clip): boolean => (clip.kind !== 'video' && clip.kind !== 'audio' && clip.kind !== 'sequence') || !(clip.ramp?.length || clip.speed);

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-3;

/** Where the picture that was at `frame` is after the edit. Null when it is no longer there. */
function whereNow(before: Clip, frame: number, main: readonly Clip[], known: ReadonlySet<string>, fps: number): number | null {
  const own = main.find((c) => c.id === before.id);
  if (own && own.start === before.start && own.duration === before.duration) return frame;
  if (own && (isStill(before) || isStill(own) || before.assetId !== own.assetId)) {
    // Nothing tells one moment of a still from another. It moved only when both of its ends did.
    return own.start === before.start || clipEnd(own) === clipEnd(before) ? frame : frame + own.start - before.start;
  }
  const end = before.sourceIn + sourceSpan(before, fps);
  const used = consumed(before, frame - before.start, fps);
  const seconds = before.reversed ? end - used : before.sourceIn + used;
  const shows = (clip: Clip) => seconds > clip.sourceIn - 1e-3 && seconds < clip.sourceIn + sourceSpan(clip, fps) - 1e-3;
  if (own && shows(own)) return Math.round(positionOfSourceTime(own, seconds, fps));
  // Cut in two by the edit, the second half got an id of its own. It still begins or ends where the whole clip did.
  const half = own && main.find((c) => !known.has(c.id) && c.assetId === before.assetId && shows(c) && (near(c.sourceIn, before.sourceIn) || near(c.sourceIn + sourceSpan(c, fps), end)));
  return half ? Math.round(positionOfSourceTime(half, seconds, fps)) : null;
}

/** How far a clip goes along with the footage under most of it. Null when that footage is gone. */
function pull(clip: Clip, was: Track, main: readonly Clip[], known: ReadonlySet<string>, fps: number): number | null {
  const last = was.clips[was.clips.length - 1];
  if (!last) return 0;
  if (clip.start >= clipEnd(last)) return Math.max(0, ...main.map(clipEnd)) - clipEnd(last);
  const shifts = new Map<number, number>();
  let covers = false;
  for (const under of was.clips) {
    const from = Math.max(under.start, clip.start);
    const to = Math.min(clipEnd(under), clipEnd(clip));
    if (to <= from) continue;
    covers = true;
    // The first moment that is still there decides.
    for (const frame of [from, to - 1]) {
      const now = whereNow(under, frame, main, known, fps);
      if (now === null) continue;
      shifts.set(now - frame, (shifts.get(now - frame) ?? 0) + to - from);
      break;
    }
  }
  if (!shifts.size) return covers ? null : 0;
  return [...shifts].reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/** The free place nearest to where a clip wants to start. */
export function freePlace(taken: readonly { start: number; duration: number }[], duration: number, wanted: number): number {
  let best = Infinity;
  let place = 0;
  let from = 0;
  for (const next of [...taken, { start: Infinity, duration: 0 }]) {
    if (next.start - from >= duration) {
      const at = Math.min(Math.max(wanted, from), next.start - duration);
      if (Math.abs(at - wanted) < best) {
        best = Math.abs(at - wanted);
        place = at;
      }
    }
    from = next.start + next.duration;
  }
  return place;
}

/** Moves clips of one track to where they want to be, or as near to it as there is room. Null gives way to the others. */
function settle(track: Track, wanted: ReadonlyMap<Clip, number | null>): void {
  const taken = track.clips.filter((c) => !wanted.has(c)).map(({ start, duration }) => ({ start, duration }));
  const order = [...wanted].sort(([a, x], [b, y]) => Number(x === null) - Number(y === null) || (x ?? a.start) - (y ?? b.start));
  for (const [clip, at] of order) {
    const start = freePlace(taken, clip.duration, at ?? clip.start);
    taken.push({ start, duration: clip.duration });
    taken.sort((a, b) => a.start - b.start);
    if (start !== clip.start) clip.start = start;
  }
  if (track.clips.some((c, i) => i > 0 && c.start < track.clips[i - 1]!.start)) sortTrack(track);
}

const sameTiming = (a: readonly Clip[], b: readonly Clip[]): boolean => a.length === b.length && a.every((c, i) => c.id === b[i]!.id && c.start === b[i]!.start && c.duration === b[i]!.duration);

/** Closes the main track of a draft. `before` is the sequence as it was before the edit that is being finished. */
export function closeUp(seq: Sequence, before: Sequence | undefined, canEdit: (track: Track) => boolean, places?: ReadonlyMap<string, number>): void {
  const main = mainTrack(seq);
  if (!main || !canEdit(main)) return;
  close(main);
  if (before) goAlong(seq, before, canEdit, places);
}

/** What lies over footage that moved goes along with it. `places` holds the clips of which the edit knows better where they belong. */
export function goAlong(seq: Sequence, before: Sequence, canEdit: (track: Track) => boolean, places: ReadonlyMap<string, number> = new Map()): void {
  const [main, was] = [mainTrack(seq), mainTrack(before)];
  if (!main || !was) return;
  // Read from the draft once: this runs on every step of a drag, for every caption of the video.
  const now = main.clips.map((c) => ({ ...c }));
  if (sameTiming(now, was.clips)) return;
  const known = new Set(was.clips.map((c) => c.id));
  for (const track of seq.tracks) {
    if (track.id === main.id || !canEdit(track)) continue;
    const old = new Map(before.tracks.find((t) => t.id === track.id)?.clips.map((c) => [c.id, c]));
    const wanted = new Map<Clip, number | null>();
    for (const clip of track.clips) {
      const place = places.get(clip.id);
      if (place !== undefined) wanted.set(clip, place);
      const own = old.get(clip.id);
      // Music runs under the whole video and belongs to no shot. What the edit itself moved or made is already where it should be.
      if (place !== undefined || track.role === 'music' || !own || own.start !== clip.start) continue;
      const by = pull(own, was, now, known, seq.fps);
      if (by !== 0) wanted.set(clip, by === null ? null : clip.start + by);
    }
    if (wanted.size) settle(track, wanted);
  }
}
