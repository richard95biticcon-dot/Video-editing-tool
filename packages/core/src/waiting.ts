/**
 * Nobody cuts a sentence short because of a picture. When a shot goes or gets shorter while a voice on a track of its own is still speaking, the main
 * track keeps that time and a shot beside it fills it. So every later shot stays with the words it was cut to, and no line is spoken over another.
 */
import { footageOf, heardOver, mainTrack, overGap, sameClip, sameTiming, shiftOf, shotsUnder, whereNow, withPartner, type Footage } from './closed';
import { clipEnd, handles, sourceSpan, trimHead, trimTail } from './timeline';
import type { Asset, Clip, Sequence, Track } from './types';
import { grouped } from './util';

/** Quiet between two lines is kept up to this much when they come closer. Seconds. */
const BREATH = 0.35;
/** Two pieces of one recording belong together when no more than this lies between them. Seconds. */
const SEAM = 0.1;

type Side = 'head' | 'tail';

interface Line {
  clip: Clip;
  /** Which shot it begins with after the edit, counted from the first one. */
  index: number;
  at: number;
  /** The shots it was spoken over, but for a moment at either end. */
  shots: readonly Clip[];
  linked: boolean;
}

/** A line, and where it ended before the edit. */
type Spoken = Line & { ended: number };

export interface Wait {
  assets: Readonly<Record<string, Asset>>;
  canEdit: (track: Track) => boolean;
  /** Whether somebody can be heard talking in a shot, so that more of it would say something nobody asked for. */
  talks: (shot: Clip) => boolean;
  exchanged?: ReadonlySet<string>;
}

export interface Waited {
  /** The first frame of every line. */
  places: Map<string, number>;
  /** The shots that fill the time. */
  filled: Clip[];
  /** Frames in which a voice speaks and no shot has footage left. */
  empty: number;
}

const endOf = (clips: readonly Clip[]): number => Math.max(0, ...clips.map(clipEnd));

/** Only cuts between shots were moved, and the picture is as long as before. That is about the pictures, and every line stays where it is. */
const onlyCuts = ({ was, now }: Footage): boolean => now.length === was.length && now.every((c, i) => c.id === was[i]!.id) && endOf(now) === endOf(was);

/** Which shot it is that has this id, or this link, counted from the first one. The first of several. */
type Order = Record<'ids' | 'links', ReadonlyMap<string | undefined, number>>;
const orderOf = (shots: readonly Clip[]): Order => {
  const last = shots.length - 1;
  const by = (key: 'id' | 'linkId') => new Map(shots.toReversed().map((c, i) => [c[key], last - i]));
  return { ids: by('id'), links: by('linkId') };
};

/** Where a line begins when only its pictures count. Null when none of them is left. */
function begins(clip: Clip, film: Footage, order: Order, linkedTo: ReadonlyMap<string | undefined, readonly Clip[]>): Line | null {
  const { was, now, shots: left, fps } = film;
  const by = withPartner(clip, film);
  if (by !== undefined) return { clip, at: clip.start + by, index: order.links.get(clip.linkId) ?? -1, shots: linkedTo.get(clip.linkId) ?? [], linked: true };
  const line = { clip, linked: false };
  if (clip.start >= endOf(was)) return { ...line, at: clip.start + endOf(now) - endOf(was), index: now.length, shots: [] };
  const shots = shotsUnder(clip, was, fps);
  if (!shots.length) {
    const at = clip.start + (film.gaps ? overGap(clip, film) : 0);
    return { ...line, at, index: now.filter((c) => clipEnd(c) <= at).length, shots };
  }
  const places = shots.flatMap((shot) => order.ids.get(shot.id) ?? []);
  if (!places.length) return null;
  // Shots under one line can change places without the line going anywhere. Taken apart, it goes with the one it begins over.
  const index = Math.max(...places) - Math.min(...places) === places.length - 1 ? Math.min(...places) : places[0]!;
  const [first, home] = [shots[0]!, now[index]!];
  const after = clip.start - first.start;
  if (home.id === first.id) {
    const frame = Math.max(first.start, clip.start);
    // The moment it began at may be cut off. Its shot is still there, and so is the time that passed before somebody spoke.
    const at = clip.start + (whereNow(first, frame, film) ?? frame + home.start - first.start) - frame;
    return { ...line, at: Math.max(0, at), index, shots };
  }
  if (!left.has(first.id)) return { ...line, at: Math.max(0, home.start + Math.min(after, Math.round(BREATH * fps))), index, shots };
  const at = home.start + after;
  return { ...line, at, index: Math.min(Math.max(...places), Math.max(index, now.findIndex((c) => clipEnd(c) > at))), shots };
}

/** At which ends an edit took something off a shot: it was trimmed there, or the piece that had been split off there went. */
function cutOff(id: string, { was, now, fps }: Footage): Record<Side, boolean> {
  const [at, is] = [was.findIndex((c) => c.id === id), now.find((c) => c.id === id)];
  const old = was[at];
  if (!old || !is) return { head: false, tail: false };
  const film = old.kind === 'video' || old.kind === 'audio';
  const seconds = (c: Clip): [number, number] => (c.reversed ? [-c.sourceIn - sourceSpan(c, fps), -c.sourceIn] : [c.sourceIn, c.sourceIn + sourceSpan(c, fps)]);
  const [[from, to], [start, end]] = [seconds(old), seconds(is)];
  const went = (piece: Clip | undefined, side: Side) => {
    if (!piece || now.some((c) => c.id === piece.id) || piece.kind !== old.kind || piece.assetId !== old.assetId || piece.name !== old.name) return false;
    if (side === 'head' ? clipEnd(piece) !== old.start : piece.start !== clipEnd(old)) return false;
    const [first, last] = seconds(piece);
    return !film || Math.abs(side === 'head' ? last - from : first - to) < SEAM;
  };
  // Of a still nobody can tell which end it was. Whoever makes one shorter wants the next shot sooner.
  const shorter = !film && is.duration < old.duration;
  return { head: went(was[at - 1], 'head') || (film && start > from + 1e-3), tail: went(was[at + 1], 'tail') || shorter || (film && end < to - 1e-3) };
}

/**
 * Lets the main track wait for the voice after an edit. `before` is the sequence as it was. Null when there is no voice of its own, or when the edit
 * itself has changed or placed lines.
 */
export function waitForVoice(seq: Sequence, before: Sequence, { assets, canEdit, talks, exchanged }: Wait): Waited | null {
  const [main, old] = [mainTrack(seq), mainTrack(before)];
  const voices = seq.tracks.filter((t) => t.role === 'voice' && !t.muted && t.clips.length && canEdit(t));
  if (!main?.clips.length || !old?.clips.length || !voices.length || !canEdit(main)) return null;
  const film = footageOf(before, main.clips.map((c) => ({ ...c })), !seq.closedUp, exchanged);
  const { was, now, fps } = film;
  if (sameTiming(now, was)) return null;
  const cutsAlone = onlyCuts(film);
  const ofOthers = heardOver(seq, before);
  const [order, linkedTo] = [orderOf(now), grouped(was, (c) => c.linkId)];
  const lines: Spoken[] = [];
  for (const track of voices) {
    const known = new Map(before.tracks.find((t) => t.id === track.id)?.clips.map((c) => [c.id, c]));
    for (const clip of track.clips) {
      const own = known.get(clip.id);
      const same = !!own && sameClip(own, clip);
      if ((!same && cutsAlone) || ofOthers(clip)) continue;
      // The sound of a shot is trimmed with it. That is no line somebody placed: it counts as if it had always been this long.
      const by = same ? 0 : own && withPartner(own, film) !== undefined ? shiftOf(own, clip, fps) : undefined;
      if (by === undefined) return null;
      const line = clip.enabled ? begins(same ? own : { ...clip, start: clip.start - by }, film, order, linkedTo) : null;
      if (line) lines.push({ ...line, ended: clipEnd(own!) });
    }
  }
  if (cutsAlone) return { places: new Map(lines.map(({ clip, linked, at }) => [clip.id, linked ? at : clip.start])), filled: [], empty: 0 };
  // Over one shot they keep their order, also when the moment that one of them began at was cut off.
  lines.sort((a, b) => a.index - b.index || a.clip.start - b.clip.start);

  /** The quiet between a line and a frame, up to a breath. It counts from whoever spoke in between, also when that line went. */
  const left = new Set(lines.map(({ clip }) => clip.id));
  const gone = before.tracks.filter((t) => t.role === 'voice').flatMap((t) => t.clips.filter((c) => c.enabled && !left.has(c.id)));
  const quietAfter = (ended: number, frame: number) => Math.max(0, Math.min(Math.round(BREATH * fps), frame - Math.max(ended, ...gone.filter((c) => c.start < frame).map(clipEnd))));
  const waited: Waited = { places: new Map(), filled: [], empty: 0 };
  const placed: { line: Spoken; at: number }[] = [];
  let late = 0;

  /** Makes room before a shot while a line is spoken, and fills it. */
  const wait = (index: number, by: number, { shots }: Line) => {
    const [left, right] = [main.clips[index - 1], main.clips[index]];
    const beside = left && (!right || clipEnd(left) === right.start) ? left : undefined;
    for (const clip of main.clips.slice(index)) clip.start += by;
    let hole = by;
    const fill = (clip: Clip | undefined, side: Side) => {
      if (!clip || !hole || talks(clip)) return;
      const frames = Math.min(hole, handles(clip, assets[clip.assetId ?? ''], fps)[side]);
      if (frames <= 0) return;
      const { start } = clip;
      if (side === 'tail') trimTail(clip, frames, fps);
      else trimHead(clip, -frames, fps);
      // Whichever end shows more, the shot before ends later for it, and the shot after begins sooner.
      clip.start = clip === beside ? start : start - frames;
      hole -= frames;
      if (!waited.filled.includes(clip)) waited.filled.push(clip);
    };
    const cut = beside ? cutOff(beside.id, film) : { head: true, tail: true };
    const next = right ? cutOff(right.id, film) : { head: true, tail: true };
    const same = !cut.tail && shots.some((c) => c.id === beside!.id);
    // What the edit took off never comes back this way.
    if (same) fill(beside, 'tail');
    if (same && !cut.head) fill(beside, 'head');
    if (!next.head) fill(right, 'head');
    if (!next.tail) fill(right, 'tail');
    if (!same && !cut.tail) fill(beside, 'tail');
    waited.empty += hole;
    if (hole && seq.closedUp) for (const clip of main.clips.slice(index)) clip.start -= hole;
    late += seq.closedUp ? by - hole : by;
  };

  const thatWas = new Map(was.map((c) => [c.id, c]));
  /** A shot stays with the words it was cut to, one in which somebody talks lets the voice finish, and the picture does not end before it. */
  const hold = (index: number) => {
    const shot = main.clips[index];
    const own = shot && thatWas.get(shot.id);
    if (shot && !own) return;
    const [cut, start] = own ? [own.start, shot.start] : [endOf(was), endOf(main.clips)];
    /** Nobody changed the order of the shots that are left under a line. */
    const inOrder = (shots: readonly Clip[]) => shots.every((c) => {
      const place = main.clips.findIndex((n) => n.id === c.id);
      return place < 0 || place === index || (c.start < cut) === (place < index);
    });
    let need = 1;
    let holder: Line | undefined;
    for (const { line, at } of placed) {
      const { clip, shots } = line;
      // Its own sound says nothing about when a shot has to begin: the two go together.
      if (clip.start >= cut || (line.linked && shots.some((c) => c.id === own?.id))) continue;
      let least = 0;
      if (!own) least = at + Math.min(clip.duration, cut - clip.start);
      else if (shots.some((c) => c.id === own.id) && inOrder(shots)) least = at + cut - clip.start;
      else if (!line.linked && clipEnd(clip) <= cut + 1 && talks(shot!)) least = at + clip.duration + quietAfter(line.ended, cut);
      if (least - start > need) [need, holder] = [least - start, line];
    }
    if (holder) wait(index, need, holder);
  };

  const beginning = grouped(lines, (line) => line.index);
  const ends = (p: (typeof placed)[number]) => p.at + p.line.clip.duration;
  let last: (typeof placed)[number] | undefined;
  for (let index = 0; index <= main.clips.length; index++) {
    hold(index);
    for (const line of beginning.get(index) ?? []) {
      const over = last ? clipEnd(last.line.clip) - line.clip.start : 0;
      // Two that were spoken over one another still may.
      const quiet = last && !(last.line.linked && line.linked) ? quietAfter(last.line.ended, line.clip.start) : 0;
      const least = last ? ends(last) + (last.line.clip.start > line.clip.start ? 0 : over > 0 ? -over : quiet) : 0;
      const early = least - line.at - late;
      // Two lines over one shot only follow each other. It is the next shot that waits.
      if (early > 1 && last && last.line.index < index && index < main.clips.length) wait(index, early, last.line);
      const at = line.linked || early <= 1 ? line.at + late : Math.max(least, line.at + late);
      const now = { line, at };
      placed.push(now);
      if (!last || ends(now) > ends(last)) last = now;
      waited.places.set(line.clip.id, at);
      hold(index);
    }
  }
  // Whatever became of the shots, their own sound is in step with them.
  const final = footageOf(before, main.clips.map((c) => ({ ...c })), film.gaps);
  for (const { clip, linked } of lines) {
    const by = linked ? withPartner(clip, final) : undefined;
    if (by !== undefined) waited.places.set(clip.id, clip.start + by);
  }
  return waited;
}
