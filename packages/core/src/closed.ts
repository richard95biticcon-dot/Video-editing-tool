/**
 * What follows an edit of the main track. What lies over footage that moved goes along with that footage. Once a sequence keeps its main track closed
 * up, that holds after every edit, whoever made it, and the main track closes as well.
 */
import { clipEnd, closeGap, consumed, insertClip, positionOfSourceTime, removeClip, sortTrack, sourceSpan } from './timeline';
import type { Clip, Sequence, Track } from './types';

export const mainTrack = (seq: Pick<Sequence, 'tracks'>): Track | undefined => seq.tracks.find((t) => t.role === 'main');

export const isKeptClosed = (seq: Sequence, track: Pick<Track, 'id'>): boolean => Boolean(seq.closedUp) && mainTrack(seq)?.id === track.id;

/**
 * What follows when clips get longer, shorter or go. `along`: the main track closes up or makes room, and everything else stays with its footage.
 * `row`: the clip lies over or under the main track, where every other one belongs to a moment, so only those that touch it move. `all`: there is
 * no main track to keep to, and all tracks close up or make room.
 */
export type Following = 'none' | 'track' | 'row' | 'along' | 'all';

/** What was asked for, on the tracks that are edited. One that is kept closed always closes. Captions belong to their words and never follow one another. */
export function rippleFor(seq: Sequence, tracks: readonly Track[], wanted: 'none' | 'track' | 'all'): Following {
  const main = mainTrack(seq);
  const edited = tracks.some((t) => t.id === main?.id);
  if (edited && seq.closedUp) return 'along';
  if (wanted !== 'all' || !main?.clips.length) return wanted;
  return edited ? 'along' : tracks.some((t) => t.role === 'captions') ? 'none' : 'row';
}

/** Lets the clips behind a frame of a track close up (a negative change) or makes room for more. `row` stops at the first gap. */
export function follow(track: Track, from: number, change: number, row = false): void {
  if (!change) return;
  if (!row) {
    if (change < 0) closeGap([track], from, -change);
    else for (const clip of track.clips) if (clip.start >= from) clip.start += change;
    return;
  }
  let edge = change < 0 ? from : from + change;
  for (const clip of track.clips) {
    if (clip.start < from) continue;
    if (change < 0 ? clip.start !== edge : clip.start >= edge) break;
    const end = clipEnd(clip);
    clip.start = change < 0 ? clip.start + change : edge;
    edge = change < 0 ? end : clipEnd(clip);
  }
}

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
export function whereNow(before: Clip, frame: number, main: readonly Clip[], known: ReadonlySet<string>, fps: number): number | null {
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

/** The main track before an edit and after it. */
export interface Footage {
  was: readonly Clip[];
  now: readonly Clip[];
  known: ReadonlySet<string>;
  fps: number;
  /** Nothing of it closed up by itself, so what lies over a gap has to be told where that is. */
  gaps: boolean;
}

export const footageOf = (before: Sequence, now: readonly Clip[], gaps: boolean): Footage => {
  const was = mainTrack(before)?.clips ?? [];
  return { was, now, known: new Set(was.map((c) => c.id)), fps: before.fps, gaps };
};

/** Over a gap it stays as far from the clip before it as it was. When that one is gone, the next one knows how far everything moved. */
export function overGap(clip: Clip, { was, now }: Footage): number {
  const find = (id: string | undefined) => now.find((c) => c.id === id);
  const before = was.findLast((c) => clipEnd(c) <= clip.start);
  const left = find(before?.id);
  if (!before || left) return left ? clipEnd(left) - clipEnd(before!) : 0;
  const after = was.find((c) => c.start >= clip.start && find(c.id));
  return after ? find(after.id)!.start - after.start : 0;
}

/**
 * How far a clip goes along with the footage under it. For a picture that is what most of it lies over; a sound belongs to the moment it begins at.
 * "cut" when that footage was trimmed off, "gone" when its clip is not there any more.
 */
export function pull(clip: Clip, film: Footage, sound = false): number | 'cut' | 'gone' {
  const { was, now, known, fps } = film;
  const last = was[was.length - 1];
  if (!last) return 0;
  if (clip.start >= clipEnd(last)) return Math.max(0, ...now.map(clipEnd)) - clipEnd(last);
  const shifts = new Map<number, number>();
  const below = was.filter((under) => under.start < clipEnd(clip) && clipEnd(under) > clip.start);
  for (const under of below) {
    const from = Math.max(under.start, clip.start);
    const to = Math.min(clipEnd(under), clipEnd(clip));
    // The first moment that is still there decides.
    for (const frame of [from, to - 1]) {
      const at = whereNow(under, frame, now, known, fps);
      if (at === null) continue;
      if (sound) return at - frame;
      shifts.set(at - frame, (shifts.get(at - frame) ?? 0) + to - from);
      break;
    }
  }
  if (shifts.size) return [...shifts].reduce((best, next) => (next[1] > best[1] ? next : best))[0];
  if (!below.length) return film.gaps ? overGap(clip, film) : 0;
  return below.some((under) => now.some((c) => c.id === under.id)) ? 'cut' : 'gone';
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

/**
 * Moves clips of one track to where they want to be, or as near to it as there is room. What has lost its footage stays and gives way to the
 * others. When that whole clip is gone and others stand here now, there is no place that would be right, and it goes too. Returns those.
 */
function settle(track: Track, wanted: ReadonlyMap<Clip, number | 'cut' | 'gone'>): Clip[] {
  const taken = track.clips.filter((c) => !wanted.has(c)).map(({ start, duration }) => ({ start, duration }));
  const rank = (at: number | 'cut' | 'gone') => (typeof at === 'number' ? 0 : 1);
  const order = [...wanted].sort(([a, x], [b, y]) => rank(x) - rank(y) || (typeof x === 'number' ? x : a.start) - (typeof y === 'number' ? y : b.start));
  const left: Clip[] = [];
  for (const [clip, at] of order) {
    const start = freePlace(taken, clip.duration, typeof at === 'number' ? at : clip.start);
    if (at === 'gone' && start !== clip.start) {
      left.push(clip);
      continue;
    }
    taken.push({ start, duration: clip.duration });
    taken.sort((a, b) => a.start - b.start);
    if (start !== clip.start) clip.start = start;
  }
  if (track.clips.some((c, i) => i > 0 && c.start < track.clips[i - 1]!.start)) sortTrack(track);
  return left;
}

export const sameTiming = (a: readonly Clip[], b: readonly Clip[]): boolean => a.length === b.length && a.every((c, i) => c.id === b[i]!.id && c.start === b[i]!.start && c.duration === b[i]!.duration);

/** Closes the main track of a draft. `before` is the sequence as it was before the edit that is being finished. Returns what went, see goAlong. */
export function closeUp(seq: Sequence, before: Sequence | undefined, canEdit: (track: Track) => boolean, places?: ReadonlyMap<string, number>): Clip[] {
  const main = mainTrack(seq);
  if (!main || !canEdit(main)) return [];
  close(main);
  return before ? goAlong(seq, before, canEdit, places ? { places } : {}) : [];
}

export interface Along {
  /** The first frame of clips of which the edit knows better where they belong. */
  places?: ReadonlyMap<string, number>;
  /** The main track can have gaps. */
  gaps?: boolean;
  /** Captions as well, for whoever does not look after them on his own: they belong to their words, see onWords.ts. */
  captions?: boolean;
}

export const sameClip = (a: Clip, b: Clip): boolean => a.start === b.start && a.duration === b.duration && a.sourceIn === b.sourceIn;

/** How far the clip on the main track moved that this one is linked to, when it did nothing but move. */
export function withPartner(clip: Clip, { was, now }: Footage): number | undefined {
  const before = clip.linkId === undefined ? undefined : was.find((c) => c.linkId === clip.linkId);
  const after = before && now.find((c) => c.id === before.id);
  return after && sameClip({ ...after, start: before.start }, before) ? after.start - before.start : undefined;
}

/** What lies over footage that moved goes along with it. Returns what went, because its footage is gone and others took its place. */
export function goAlong(seq: Sequence, before: Sequence, canEdit: (track: Track) => boolean, { places = new Map(), gaps = false, captions = false }: Along = {}): Clip[] {
  const [main, was] = [mainTrack(seq), mainTrack(before)];
  if (!main || !was) return [];
  // Read from the draft once: this runs on every step of a drag, for every caption of the video.
  const film = footageOf(before, main.clips.map((c) => ({ ...c })), gaps);
  if (sameTiming(film.now, film.was)) return [];
  const [lost, went]: [Clip[], Clip[]] = [[], []];
  for (const track of seq.tracks) {
    if (track.id === main.id || !canEdit(track) || (track.role === 'captions' && !captions)) continue;
    const old = new Map(before.tracks.find((t) => t.id === track.id)?.clips.map((c) => [c.id, c]));
    const wanted = new Map<Clip, number | 'cut' | 'gone'>();
    for (const clip of track.clips) {
      const place = places.get(clip.id);
      if (place !== undefined) wanted.set(clip, place);
      const own = old.get(clip.id);
      // Music runs under the whole video and belongs to no shot. What the edit itself moved or made is already where it should be.
      if (place !== undefined || track.role === 'music' || !own || !sameClip(own, clip)) continue;
      const by = withPartner(own, film) ?? pull(own, film, track.kind === 'audio');
      if (by !== 0) wanted.set(clip, typeof by === 'number' ? clip.start + by : by);
      if (by === 'gone') lost.push(clip);
    }
    const left = wanted.size ? settle(track, wanted) : [];
    if (!left.length) continue;
    track.clips = track.clips.filter((c) => !left.includes(c));
    went.push(...left);
  }
  // A picture without its sound, or the other way round, is no more use than none.
  for (const clip of lost.filter((c) => !went.includes(c) && c.linkId !== undefined && went.some((w) => w.linkId === c.linkId))) {
    const track = seq.tracks.find((t) => t.clips.includes(clip))!;
    track.clips = track.clips.filter((c) => c !== clip);
    went.push(clip);
  }
  return went;
}
