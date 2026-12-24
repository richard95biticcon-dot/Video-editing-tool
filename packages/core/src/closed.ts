/**
 * What follows an edit of the main track. What lies over footage that moved goes along with that footage. Once a sequence keeps its main track closed
 * up, that holds after every edit, whoever made it, and the main track closes as well.
 */
import { clipEnd, closeGap, consumed, handles, insertClip, positionOfSourceTime, removeClip, sortTrack, sourceSpan, trimHead, trimTail } from './timeline';
import { exactFps } from './time';
import type { Asset, Clip, Sequence, Track } from './types';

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

/** Lets the clips behind a frame of a track close up (a negative change) or makes room for more. `row` stops at the first gap, or at a clip that `stays`. */
export function follow(track: Track, from: number, change: number, row = false, stays?: (clip: Clip) => boolean): void {
  if (!change) return;
  if (!row) {
    if (change < 0) closeGap([track], from, -change);
    else for (const clip of track.clips) if (clip.start >= from) clip.start += change;
    return;
  }
  let edge = change < 0 ? from : from + change;
  for (const clip of track.clips) {
    if (clip.start < from) continue;
    if ((change < 0 ? clip.start !== edge : clip.start >= edge) || stays?.(clip)) break;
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

/** A main track without a hole stays that way from now on: what a studio has built is a row of scenes that people put in another order. */
export function startClosed(seq: Sequence): void {
  const clips = mainTrack(seq)?.clips ?? [];
  if (clips.length && clips.every((clip, i) => clip.start === (i ? clipEnd(clips[i - 1]!) : 0))) seq.closedUp = true;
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

/** `exchanged` are clips that show something else now. What lies over them stays there, so they count as what they were. */
export const footageOf = (before: Sequence, main: readonly Clip[], gaps: boolean, exchanged?: ReadonlySet<string>): Footage => {
  const was = mainTrack(before)?.clips ?? [];
  const asBefore = (clip: Clip): Clip => {
    const old = exchanged?.has(clip.id) ? was.find((c) => c.id === clip.id) : undefined;
    return old ? { ...old, start: clip.start, duration: clip.duration } : clip;
  };
  return { was, now: exchanged?.size ? main.map(asBefore) : main, known: new Set(was.map((c) => c.id)), fps: before.fps, gaps };
};

/** What belongs to a shot may reach over its edges by this much: a fraction of itself, and seconds at most. */
const OVER = { share: 0.12, seconds: 0.8 };

/** Whether a clip lies over these shots and, but for a moment, over nothing else. */
export function belongsTo(clip: Pick<Clip, 'start' | 'duration'>, shots: readonly Pick<Clip, 'start' | 'duration'>[], fps: number): boolean {
  const over = shots.reduce((sum, shot) => sum + Math.max(0, Math.min(clipEnd(clip), clipEnd(shot)) - Math.max(clip.start, shot.start)), 0);
  return over > 0 && clip.duration - over <= Math.min(OVER.seconds * fps, OVER.share * clip.duration);
}

/** Frames by which two edges may miss each other and still count as one cut. */
const CUT = 2;

/** The shots a clip lies over, without one at either end that it only just reaches into. */
export function shotsUnder(clip: Pick<Clip, 'start' | 'duration'>, was: readonly Clip[], fps: number): Clip[] {
  let shots = was.filter((c) => c.start < clipEnd(clip) && clipEnd(c) > clip.start);
  if (shots.length > 1 && clip.start > shots[0]!.start + CUT && belongsTo(clip, shots.slice(1), fps)) shots = shots.slice(1);
  if (shots.length > 1 && clipEnd(clip) < clipEnd(shots.at(-1)!) - CUT && belongsTo(clip, shots.slice(0, -1), fps)) shots = shots.slice(0, -1);
  return shots;
}

/**
 * From where to where shots are seen after an edit, with the pieces that were split off them and with what came in between. When they were taken
 * apart, it is where the longest of them went.
 */
function stretchOf(shots: readonly Clip[], { now, known }: Footage): { start: number; end: number } | null {
  const mine = new Set<number>();
  now.forEach((clip, i) => {
    const old = shots.find((s) => s.id === clip.id);
    if (!old) return;
    mine.add(i);
    let rest = old.duration - clip.duration;
    for (let j = i + 1; rest > 0 && j < now.length && !known.has(now[j]!.id); j++) {
      const piece = now[j]!;
      if (piece.kind !== clip.kind || piece.assetId !== clip.assetId || piece.name !== clip.name || piece.duration > rest) continue;
      mine.add(j);
      rest -= piece.duration;
    }
  });
  if (!mine.size) return null;
  const at = [...mine].reduce((best, i) => (now[i]!.duration > now[best]!.duration ? i : best));
  let [from, to] = [at, at];
  for (let i = at - 1; i >= 0 && (mine.has(i) || !known.has(now[i]!.id)); i--) if (mine.has(i)) from = i;
  for (let i = at + 1; i < now.length && (mine.has(i) || !known.has(now[i]!.id)); i++) if (mine.has(i)) to = i;
  return { start: now[from]!.start, end: clipEnd(now[to]!) };
}

/** What is cut down together with its shot can still be seen for this long. Seconds. */
const SEEN = 1;

/** Where a clip belongs, and how much comes off its beginning (or, below zero, goes on in front of it). The rest of the change is at its end. */
interface Span {
  start: number;
  end: number;
  head: number;
  /** It keeps its length where there is room for it. */
  free: boolean;
}

/**
 * A scene is one thing. What begins or ends with its shots, such as the product on a card, a label or a button, still does when they get longer or
 * shorter, and what lies inside a shot stays inside it. What ran on into a later shot, such as a title over the opening, keeps its time.
 * `by` is how far the footage under it moved. Null when that says everything.
 */
function spanWith(clip: Clip, by: number | 'cut', film: Footage): Span | null {
  const shots = shotsUnder(clip, film.was, film.fps);
  const now = shots.length ? stretchOf(shots, film) : null;
  if (!now) return null;
  const { duration } = clip;
  const [from, to, length] = [shots[0]!.start, clipEnd(shots.at(-1)!), now.end - now.start];
  const [first, last] = [clip.start <= from + CUT, clipEnd(clip) >= to - CUT];
  if (length === to - from || (by === 'cut' && !first && !last)) return null;
  const [begins, ends] = [now.start + clip.start - from, now.end + clipEnd(clip) - to];
  const at = by === 'cut' ? (first ? begins : ends - duration) : clip.start + by;
  let start = first ? begins : Math.max(at, now.start);
  let end = last ? ends : Math.min((first ? start : at) + duration, now.end);
  const least = Math.min(duration, Math.round(SEEN * film.fps), length);
  if (end - start < least) {
    start = Math.max(now.start, end - least);
    end = Math.max(end, start + least);
  }
  if (start === at && end === at + duration && by !== 'cut') return null;
  // It keeps in step with footage that was cut off or added in front of it, unless it only began there: then it goes along as a whole.
  const head = start - at;
  const inStep = (last || !first) && Math.abs(head) < duration && (head > 0 || (first && end - start + head > 0));
  return { start, end, head: inStep ? head : 0, free: !last && shots.length > 1 };
}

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
 * "cut" when that footage was trimmed off or replaced, "gone" when its clip was taken out.
 */
export function pull(clip: Clip, film: Footage, sound = false): number | 'cut' | 'gone' {
  const { was, now, known, fps } = film;
  const last = was[was.length - 1];
  // Whoever empties the main track wants to fill it again.
  if (!last || !now.length) return 0;
  if (clip.start >= clipEnd(last)) return Math.max(0, ...now.map(clipEnd)) - clipEnd(last);
  const shifts = new Map<number, number>();
  const below = was.filter((under) => under.start < clipEnd(clip) && clipEnd(under) > clip.start);
  const went = below.filter((under) => !now.some((c) => c.id === under.id));
  if (went.length && belongsTo(clip, went, fps)) {
    // Something new that took the place of a shot takes over what lay on it.
    return now.some((c) => !known.has(c.id) && c.start < clipEnd(clip) && clipEnd(c) > clip.start) ? 'cut' : 'gone';
  }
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
  return went.length < below.length ? 'cut' : 'gone';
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
 * others. What belonged to a clip that was taken out goes with it. Returns those. `linked` ones choose first, or lips and words would part.
 */
function settle(track: Track, wanted: ReadonlyMap<Clip, number | 'cut' | 'gone'>, linked: ReadonlySet<Clip>): Clip[] {
  const taken = track.clips.filter((c) => !wanted.has(c)).map(({ start, duration }) => ({ start, duration }));
  const rank = (clip: Clip, at: number | 'cut' | 'gone') => (linked.has(clip) ? 0 : typeof at === 'number' ? 1 : 2);
  const order = [...wanted].sort(([a, x], [b, y]) => rank(a, x) - rank(b, y) || (typeof x === 'number' ? x : a.start) - (typeof y === 'number' ? y : b.start));
  const left: Clip[] = [];
  for (const [clip, at] of order) {
    if (at === 'gone') {
      left.push(clip);
      continue;
    }
    const start = freePlace(taken, clip.duration, typeof at === 'number' ? at : clip.start);
    taken.push({ start, duration: clip.duration });
    taken.sort((a, b) => a.start - b.start);
    if (start !== clip.start) clip.start = start;
  }
  if (track.clips.some((c, i) => i > 0 && c.start < track.clips[i - 1]!.start)) sortTrack(track);
  return left;
}

export const sameTiming = (a: readonly Clip[], b: readonly Clip[]): boolean => a.length === b.length && a.every((c, i) => c.id === b[i]!.id && c.start === b[i]!.start && c.duration === b[i]!.duration);

/** Closes the main track of a draft. */
export function closeUp(seq: Sequence): void {
  const main = mainTrack(seq);
  if (main) close(main);
}

export interface Along {
  assets: Readonly<Record<string, Asset>>;
  /** The first frame of clips of which the edit knows better where they belong. */
  places?: ReadonlyMap<string, number>;
  /** The main track can have gaps. */
  gaps?: boolean;
  /** Captions as well, for whoever does not look after them on his own: they belong to their words, see onWords.ts. */
  captions?: boolean;
  exchanged?: ReadonlySet<string>;
}

export const sameClip = (a: Clip, b: Clip): boolean => a.start === b.start && a.duration === b.duration && a.sourceIn === b.sourceIn;

/** Where the first moment of a file would be if the clip showed all of it. Trimming leaves that alone. Null when it changes speed on the way. */
const origin = (clip: Clip, fps: number): number | null => (isStill(clip) || clip.reversed || clip.ramp?.length ? null : clip.start - (clip.sourceIn / clip.speed) * exactFps(fps));

/** How far what a clip shows went along the timeline, whatever was cut off or added at its ends. Undefined when there is no telling. */
export function shiftOf(before: Clip, after: Clip, fps: number): number | undefined {
  if (sameClip({ ...after, start: before.start }, before)) return after.start - before.start;
  const [from, to] = [origin(before, fps), origin(after, fps)];
  return from === null || to === null || before.speed !== after.speed || before.assetId !== after.assetId ? undefined : Math.round(to - from);
}

/** How far the clip on the main track went that this one is linked to, so that a sound stays in step with its picture. */
export function withPartner(clip: Clip, { was, now, fps }: Footage): number | undefined {
  const before = clip.linkId === undefined ? undefined : was.find((c) => c.linkId === clip.linkId);
  const after = before && now.find((c) => c.id === before.id);
  return after && shiftOf(before, after, fps);
}

/** As long as its shots, as far as its own footage and the clips beside it allow. */
function lengthen(track: Track, clip: Clip, { start, end }: Pick<Span, 'start' | 'end'>, assets: Along['assets'], fps: number): void {
  const i = track.clips.indexOf(clip);
  const more = handles(clip, assets[clip.assetId ?? ''], fps);
  const before = Math.min(more.head, clip.start - Math.max(start, i ? clipEnd(track.clips[i - 1]!) : 0));
  if (before > 0) trimHead(clip, -before, fps);
  const behind = Math.min(more.tail, Math.min(end, track.clips[i + 1]?.start ?? end) - clipEnd(clip));
  if (behind > 0) trimTail(clip, behind, fps);
}

/** What lies over footage that moved goes along with it, and gets longer or shorter with its shots. Returns what went with footage that was taken out. */
export function goAlong(seq: Sequence, before: Sequence, canEdit: (track: Track) => boolean, { assets, places = new Map(), gaps = false, captions = false, exchanged }: Along): Clip[] {
  const [main, was] = [mainTrack(seq), mainTrack(before)];
  if (!main || !was) return [];
  // Read from the draft once: this runs on every step of a drag, for every caption of the video.
  const film = footageOf(before, main.clips.map((c) => ({ ...c })), gaps, exchanged);
  if (sameTiming(film.now, film.was)) return [];
  const went: Clip[] = [];
  for (const track of seq.tracks) {
    if (track.id === main.id || !canEdit(track) || (track.role === 'captions' && !captions)) continue;
    const old = new Map(before.tracks.find((t) => t.id === track.id)?.clips.map((c) => [c.id, c]));
    const wanted = new Map<Clip, number | 'cut' | 'gone'>();
    const spans = new Map<Clip, Span>();
    const free = new Map<Clip, number>();
    const linked = new Set<Clip>();
    for (const clip of track.clips) {
      const place = places.get(clip.id);
      if (place !== undefined) wanted.set(clip, place);
      const own = old.get(clip.id);
      const partner = own && withPartner(own, film);
      if (partner !== undefined) linked.add(clip);
      // Music runs under the whole video and belongs to no shot. What the edit itself moved or made is already where it should be.
      if (place !== undefined || track.role === 'music' || !own || !sameClip(own, clip)) continue;
      const by = partner ?? pull(own, film, track.kind === 'audio');
      const span = by === 'gone' || track.kind === 'audio' || track.role === 'captions' ? null : spanWith(own, by, film);
      if (span) {
        if (span.head > 0) trimHead(clip, span.head, seq.fps);
        // What gets shorter makes room for the others first.
        const shorter = Math.min(0, span.end - span.start + Math.min(0, span.head) - clip.duration);
        if (span.free) {
          free.set(clip, clip.duration);
          clip.duration += shorter;
        } else {
          spans.set(clip, span);
          trimTail(clip, shorter, seq.fps);
        }
        wanted.set(clip, span.start - Math.min(0, span.head));
      } else if (by !== 0) wanted.set(clip, typeof by === 'number' ? clip.start + by : by);
    }
    const left = wanted.size ? settle(track, wanted, linked) : [];
    if (left.length) track.clips = track.clips.filter((c) => !left.includes(c));
    for (const [clip, span] of spans) lengthen(track, clip, span, assets, seq.fps);
    for (const [clip, length] of free) {
      const until = Math.min(track.clips[track.clips.indexOf(clip) + 1]?.start ?? Infinity, Math.max(clipEnd(clip), ...film.now.map(clipEnd)));
      clip.duration = length;
      trimTail(clip, Math.min(0, until - clipEnd(clip)), seq.fps);
    }
    went.push(...left);
  }
  return went;
}
