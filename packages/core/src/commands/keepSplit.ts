/**
 * Pictures that are linked stay together after an edit. What cut or moved one of them does so with the others, and a shot that has lost the ones it
 * shared the frame with fills it again.
 */
import { seatCaptions } from '../captionSeat';
import { piecesOf, type Piece } from '../pairs';
import { partOf } from '../pieces';
import { aimOf, changedSplit, linkedPictures, pictureSize, readSplit, type Split } from '../splitScreen';
import { clipEnd, consumed, findClip, handles, insertClip, isFree, linkBefore, removeClip, splitClip, trimHead, trimTail, type ClipLocation } from '../timeline';
import type { Clip, ClipKind, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import type { CommandContext } from './define';
import { wentWith } from './onWords';
import { holdWords } from './seam';
import { shareFrame, type Row } from './shareFrame';

/** Frames by which the ends of two pictures may differ and still be meant as one. */
const HAIR = 2;
/** A film goes slower by this much at most where it would otherwise end before the others. */
const SLOWER = 0.8;

const PICTURES: ReadonlySet<ClipKind> = new Set(['video', 'image', 'sequence']);

const picturesOn = (seq: Sequence): ClipLocation[] => seq.tracks.flatMap((track) => (track.kind === 'video' ? track.clips.flatMap((clip, index) => (PICTURES.has(clip.kind) ? [{ clip, track, index }] : [])) : []));

const sameSpan = (a: Pick<Clip, 'start' | 'duration'>, b: Pick<Clip, 'start' | 'duration'>): boolean => a.start === b.start && a.duration === b.duration;

/** Whether an edit has done no more to a clip than move it. */
const isWhole = (was: Clip, now: Clip | undefined): boolean => !!now && now.duration === was.duration && now.sourceIn === was.sourceIn && now.speed === was.speed && now.assetId === was.assetId;

const sameFile = (a: Clip, b: Clip): boolean => a.kind === b.kind && a.assetId === b.assetId && a.sequenceId === b.sequenceId;

/** Whether nothing tells one moment of a picture from another. */
const isStill = ({ kind, speed, ramp }: Clip): boolean => kind === 'image' || (!speed && !ramp?.length);

/** What there is after an edit, and what was there before it. */
interface Now {
  clips: readonly ClipLocation[];
  known: ReadonlySet<string>;
  fps: number;
  newId: () => string;
}

/** What an edit made of a picture: the clip itself, and what was cut off it. `others` are the pieces of one that was there with it. */
function whatIsLeft(was: Clip, now: readonly Clip[], { known, fps, newId }: Now, others: readonly Piece[]): Piece[] {
  const own = now.find((c) => c.id === was.id);
  if (!isStill(was)) {
    const pieces = (own ?? was).assetId === was.assetId ? piecesOf(now, known, fps, newId)(was) : [];
    if (pieces.length || !own) return pieces;
  }
  const cut = now.filter((c) => !known.has(c.id) && sameFile(c, was) && linkBefore(c, newId) === was.linkId);
  const beside = others.flatMap(({ clip, from, by }): Piece[] => {
    const piece = [...(own ? [own] : []), ...cut].find((c) => sameSpan(c, clip));
    return piece ? [{ clip: piece, from, by }] : [];
  });
  if (!own) return beside;
  const found = beside.some((p) => p.clip.id === own.id) ? beside : [{ clip: own, from: was.start, by: own.start - was.start }, ...beside];
  const [long, end] = [found.reduce((sum, p) => sum + p.clip.duration, 0), Math.max(...found.map((p) => clipEnd(p.clip)))];
  const [rest] = cut.filter((c) => c.start >= end && c.duration + long <= was.duration).sort((a, b) => b.duration - a.duration);
  const from = clipEnd(was) - (rest?.duration ?? 0);
  return [...found, ...(rest ? [{ clip: rest, from, by: rest.start - from }] : [])];
}

/** The same for all that were there together. */
function allLeft(places: readonly ClipLocation[], now: Now): Piece[][] {
  // Something new on the track of one of them is a piece of that one, whatever the others show of the same recording.
  const near = (i: number): Clip[] => now.clips.filter(({ clip, track }) => now.known.has(clip.id) || !places.some((p, j) => j !== i && p.track.id === track.id && sameFile(p.clip, clip))).map((at) => at.clip);
  const lead = Math.max(0, places.findIndex((p) => !isStill(p.clip)));
  const first = whatIsLeft(places[lead]!.clip, near(lead), now, []);
  return places.map(({ clip }, i) => (i === lead ? first : whatIsLeft(clip, near(i), now, first)));
}

/** Whether every piece of each of them has a piece of all the others beside it, from its first frame to its last. */
const inStep = (rows: readonly (readonly Clip[])[]): boolean => rows.every((row) => row.length === rows[0]!.length && row.every((clip) => rows.every((other) => other.some((c) => sameSpan(c, clip)))));

/** Gives a clip this time on the timeline, as far as its file reaches. Where only a little is missing it goes slower. */
function stay(ctx: CommandContext, seq: Sequence, clip: Clip, start: number, duration: number): void {
  trimTail(clip, Math.min(duration - clip.duration, handles(clip, ctx.project.assets[clip.assetId ?? ''], seq.fps).tail), seq.fps);
  if (clip.duration < duration && clip.kind === 'video' && !clip.ramp?.length && clip.speed && clip.duration >= duration * SLOWER) {
    clip.speed *= clip.duration / duration;
    clip.duration = duration;
  }
  clip.start = start;
}

/** Puts a picture at its place on its track, or on one like it where something else is there already. */
function putBack(ctx: CommandContext, seq: Sequence, track: Track, clip: Clip): void {
  const free = [track, ...seq.tracks].find((t, i) => (!i || (t.kind === 'video' && t.role === track.role)) && ctx.canEdit(t) && isFree(t, clip.start, clipEnd(clip)));
  if (!free) seq.tracks.splice(seq.tracks.indexOf(track) + 1, 0, ctx.newTrack('video', track.role ? { role: track.role } : {}));
  insertClip(free ?? seq.tracks[seq.tracks.indexOf(track) + 1]!, clip);
}

/** Lets a film begin so many frames later, or sooner as far as there is more of it. Returns by how many it still begins too late. */
function begin(ctx: CommandContext, seq: Sequence, clip: Clip, by: number): number {
  const head = Math.min(clip.duration - 1, Math.max(by, -handles(clip, ctx.project.assets[clip.assetId ?? ''], seq.fps).head));
  trimHead(clip, head, seq.fps);
  return Math.max(0, head - by);
}

/** Lets a picture be there when another one is, from its first frame to its last. `head` frames of its beginning went with those of the other one. */
function putBeside(ctx: CommandContext, seq: Sequence, lead: Clip, { clip, track }: ClipLocation, head = 0): void {
  if (sameSpan(clip, lead) && !head) return;
  removeClip(track, clip.id);
  const late = head ? begin(ctx, seq, clip, head) : 0;
  stay(ctx, seq, clip, lead.start + late, lead.duration - late);
  putBack(ctx, seq, track, clip);
}

type Beginning = Pick<Clip, 'id' | 'assetId' | 'speed' | 'sourceIn'>;
const beginningOf = ({ id, assetId, speed, sourceIn }: Clip): Beginning => ({ id, ...(assetId ? { assetId } : {}), speed, sourceIn });

/** How many frames went off the beginning of a film since then. Below 0, more of it is seen there. */
const wentFrom = (was: Beginning, now: Clip, fps: number): number =>
  (isStill(now) || now.reversed || now.ramp?.length || was.assetId !== now.assetId || was.speed !== now.speed ? 0 : Math.round((now.sourceIn - was.sourceIn) / consumed(now, 1, fps)));

/** Cuts a picture where the one it is linked to was cut, and takes every piece to where that one went. What that one lost, it loses too. */
function goWith(ctx: CommandContext, seq: Sequence, clip: Clip, track: Track, led: Clip, pieces: readonly Piece[]): void {
  const [shift, { id }] = [clip.start - led.start, clip];
  const bench: Track = { ...track, clips: [clip] };
  const cut = (of: Clip, at: number): Clip | null => splitClip(bench, of, at, seq.fps, ctx.clipId);
  let rest: Clip | null = clip;
  let first = true;
  for (const piece of pieces) {
    const from = piece.from + shift;
    if (!rest || from >= clipEnd(rest)) return;
    const part: Clip = cut(rest, from) ?? rest;
    rest = cut(part, from + piece.clip.duration);
    const lacks = part.start - from > HAIR ? begin(ctx, seq, part, from - part.start) : 0;
    const late = lacks > HAIR ? lacks : 0;
    stay(ctx, seq, part, piece.clip.start + late, piece.clip.duration - late);
    if (piece.clip.linkId) part.linkId = piece.clip.linkId;
    // What is left of it is still the same clip when its beginning went.
    if (first) [part.id, first] = [id, false];
    putBack(ctx, seq, track, part);
  }
}

/** Puts pictures that went on or ended a frame or two beside the lowest one back in step with it, unless something else is there. */
function straighten(ctx: CommandContext, seq: Sequence, lead: Clip, others: readonly Clip[]): void {
  for (const clip of others) {
    const [head, tail] = [lead.start - clip.start, clipEnd(lead) - clipEnd(clip)];
    if ((!head && !tail) || Math.abs(head) > HAIR || Math.abs(tail) > HAIR) continue;
    if (!isFree(findClip(seq, clip.id)!.track, lead.start, clipEnd(lead), new Set([clip.id]))) continue;
    if (head > 0) trimHead(clip, head, seq.fps);
    stay(ctx, seq, clip, lead.start, lead.duration);
  }
}

/** Lets those that are left share the frame, for as long as they are there together, and whoever is alone fill it. */
function partWays(ctx: CommandContext, seq: Sequence, before: Project, { look, parts }: Split, left: (clip: Clip) => string[]): void {
  const canvas = { width: seq.width, height: seq.height };
  const rows = parts.flatMap(({ clip }, i): Row[] => {
    const [pieces, size] = [left(clip), pictureSize(before, clip)!];
    const small = look?.layout === 'corner' && look.shape === 'own' && i > 0;
    return pieces.length ? [{ pieces, was: { aim: aimOf(clip, size, canvas), area: partOf(clip, size, canvas), small } }] : [];
  });
  if (!rows.length) return;
  const settle = holdWords(ctx.project, seq);
  // Where all of them are still there, they stay as they lie.
  shareFrame(ctx, seq, rows, (count) => (count === parts.length ? null : changedSplit(look, parts.length, count, canvas)));
  settle();
  seatCaptions(ctx.project, seq);
}

/** What was linked in a sequence that nobody changes any more. While somebody drags, every step begins with the same one. */
const linkedBefore = new WeakMap<Sequence, ClipLocation[][]>();

/**
 * Looks after pictures that were linked before an edit. Called when the edit itself is done, because what follows on it moves and trims them once more.
 * Gives what is left to do after that. With `alone` the edit was meant for one of them.
 */
export function watchLinked(ctx: CommandContext, seq: Sequence, before: Project, alone: boolean): () => void {
  const was = before.sequences[seq.id];
  if (!was || ctx.copied.has(seq.id)) return () => {};
  const groups = linkedBefore.get(was) ?? linkedPictures(was);
  linkedBefore.set(was, groups);
  const known = new Set(was.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  // Whatever the edit itself has left together, copies as well, stays so while the main track still moves under it.
  const together = linkedPictures(seq).map((places) => places.map((at) => beginningOf(at.clip)));
  if (!groups.length && !together.length) return () => {};

  const edited = new Map(picturesOn(seq).map((at) => [at.clip.id, at.clip]));
  const whole = new Set<string>();
  // As the edit has left them. Only what goes with a shot that got another length is needed later.
  const held = new Map<string, Clip>();
  for (const places of groups) {
    const lead = edited.get(places[0]!.clip.id);
    for (const { clip } of places) {
      const now = edited.get(clip.id);
      if (!isWhole(clip, now)) continue;
      whole.add(clip.id);
      if (lead?.duration !== places[0]!.clip.duration) held.set(clip.id, clone(now!));
    }
  }
  return () => {
    let now = picturesOn(seq);
    for (const places of groups) if (keepTogether(ctx, seq, before, places, { now, known, whole, held, alone })) now = picturesOn(seq);
    for (const pictures of together) {
      const [lead, ...others] = pictures.flatMap((was) => {
        const at = findClip(seq, was.id);
        return at ? [{ at, went: wentFrom(was, at.clip, seq.fps) }] : [];
      });
      for (const { at, went } of others) {
        if (at.clip.linkId && at.clip.linkId === lead!.at.clip.linkId && ctx.canEdit(at.track)) putBeside(ctx, seq, lead!.at.clip, at, isStill(at.clip) ? 0 : lead!.went - went);
      }
    }
  };
}

interface Watched {
  /** The pictures as they are. */
  now: readonly ClipLocation[];
  /** Everything that was on the timeline before the edit. */
  known: ReadonlySet<string>;
  /** Those that the edit itself has not cut. */
  whole: ReadonlySet<string>;
  held: ReadonlyMap<string, Clip>;
  alone: boolean;
}

/** Gives whether there was anything to do. */
function keepTogether(ctx: CommandContext, seq: Sequence, before: Project, group: readonly ClipLocation[], { now, known, whole, held, alone }: Watched): boolean {
  const ownOf = ({ clip }: ClipLocation) => now.find((at) => at.clip.id === clip.id);
  // Whatever the edit has taken out of the group, or linked with something else, stays as the edit has left it.
  const there = group.flatMap((at) => ownOf(at) ?? []);
  const places = there.length > 1 ? group.filter((at) => ((clip) => !clip || linkBefore(clip, ctx.clipId) === at.clip.linkId)(ownOf(at)?.clip)) : group;
  if (places.length < 2) return false;
  const clips = places.map((p) => p.clip);
  const [led] = clips as [Clip];
  const own = places.map(ownOf);
  if (own.every((at) => at && sameSpan(at.clip, own[0]!.clip) && at.clip.duration === led.duration) || own.every((at) => !at)) return false;
  if (own.some((at) => at && !ctx.canEdit(at.track))) return false;
  // The edit itself has laid out those that are left.
  const rest = own.flatMap((at) => at ?? []);
  if (rest.length > 1 && rest.length < own.length && rest.every((at) => at.clip.linkId === rest[0]!.clip.linkId && sameSpan(at.clip, rest[0]!.clip)) && readSplit(ctx.project, seq, rest)?.look) return false;
  // Something new was put beside one of them on purpose.
  if (now.some(({ clip }) => clip.linkId && !known.has(clip.id) && own.some((at) => !!at && at.clip.linkId === clip.linkId && sameSpan(at.clip, clip)))) return false;

  const read = (there: readonly ClipLocation[]) => allLeft(places, { clips: there, known, fps: seq.fps, newId: ctx.clipId });
  let rows = read(now);
  if (!alone && !inStep(rows.map((r) => r.map((p) => p.clip)))) {
    const pieces = rows[0]!;
    const track = seq.tracks.find((t) => t.id === places[0]!.track.id);
    // Something else is where the lowest one was: what lay over that one goes with it.
    const covered = !pieces.length && !!track?.clips.some((c) => !known.has(c.id) && c.start < clipEnd(led) && clipEnd(c) > led.start);
    const gone: string[] = [];
    clips.forEach((c, i) => {
      // Cut in the same places as the lowest one, but left behind when that one moved.
      if (i && !whole.has(c.id)) {
        for (const { clip, from } of rows[i]!) {
          const piece = pieces.find((p) => p.from === from && p.clip.duration === clip.duration);
          const at = piece && findClip(seq, clip.id);
          if (at && ctx.canEdit(at.track)) putBeside(ctx, seq, piece.clip, at);
        }
      }
      if (!i || !whole.has(c.id) || !(pieces.length || covered)) return;
      const at = own[i];
      const base = at?.track ?? seq.tracks.find((t) => t.id === places[i]!.track.id);
      const clip = held.get(c.id) ?? (at && clone(at.clip));
      if (!base || !clip || !ctx.canEdit(base)) return;
      if (at) removeClip(base, c.id);
      if (pieces.length) goWith(ctx, seq, clip, base, led, pieces);
      else gone.push(c.name);
    });
    if (gone.length) ctx.note(wentWith(gone));
    rows = read(picturesOn(seq));
  }
  if (rows.every((r) => r.length === 1)) straighten(ctx, seq, rows[0]![0]!.clip, rows.slice(1).map((r) => r[0]!.clip));
  if (inStep(rows.map((r) => r.map((p) => p.clip)))) return true;
  const split = readSplit(before, before.sequences[seq.id]!, places);
  if (split) partWays(ctx, seq, before, split, (clip) => rows[clips.findIndex((c) => c.id === clip.id)]!.map((p) => p.clip.id));
  return true;
}
