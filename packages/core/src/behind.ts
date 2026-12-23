/**
 * Words behind the person. What stands in front of a title was cut out of the picture below it and lies above it, as ordinary clips in step
 * with that picture: the same moment in the same place with the same look. The title knows which cut-outs there are, and after every edit the
 * clips in front are brought in step again. What somebody gave such a clip of its own, for example a shadow, it keeps.
 */
import { produceWithPatches, type Patch } from 'immer';
import { makeClip, makeTrack, numbered } from './defaults';
import { clipAtFrame } from './evaluate';
import type { IdPrefix } from './ids';
import { boxContains, clipSize, croppedBox, layerBox } from './layout';
import { STILL } from './motion';
import { exactFps } from './time';
import { clipEnd, isFree, positionOfSourceTime, removeClip, sortTrack, sourceSpan, trimHead, trimTail } from './timeline';
import type { Range } from './transcripts';
import type { Asset, Clip, CutOut, Project, Sequence, Track } from './types';
import { clone } from './util';

/** Seconds that are cut out before and after what is needed, so that a clip or a title can still be moved a little. */
export const SPARE = 0.5;
/** Up to this many seconds that nobody sees are cut out along, because one file is cheaper than two. */
const JOIN = 1.5;
/** Less than a frame of any film. */
const NEAR = 0.012;
/** Seconds that may be missing at the end of a cut-out before anybody sees it. */
const LEFT_OUT = 0.1;
/** What a track is called that was made for this. */
const OWN_TRACK = 'In front';

/** A picture under a title, for some of its frames. */
export interface Below extends Range {
  clip: Clip;
}

export interface Title {
  clip: Clip;
  track: Track;
}

const placeOf = (seq: Sequence, { id }: Pick<Track, 'id'>): number => seq.tracks.findIndex((t) => t.id === id);

/** Whether the words stand on this picture at a frame. What is see-through itself is no ground for them. */
function carries(project: Project, seq: Sequence, clip: Clip, title: Clip, frame: number): boolean {
  if (!clip.enabled || clip.front || clip.start > frame || clipEnd(clip) <= frame) return false;
  const natural = clip.kind === 'sequence' ? project.sequences[clip.sequenceId ?? ''] : clip.kind === 'video' || clip.kind === 'image' ? project.assets[clip.assetId ?? ''] : undefined;
  if (!natural || ('hasAlpha' in natural && natural.hasAlpha)) return false;
  const now = clipAtFrame(clip, frame - clip.start);
  const { x, y } = clipAtFrame(title, frame - title.start).transform;
  return boxContains(croppedBox(layerBox({ clip: now, motion: STILL }, clipSize(now, natural, seq), seq), now.crop), (0.5 + x) * seq.width, (0.5 + y) * seq.height);
}

/** The pictures under the middle of a title, from its first frame to its last. Frames without one are left out. */
export function picturesBelow(project: Project, seq: Sequence, { clip: title, track }: Title): Below[] {
  const under = seq.tracks.slice(0, placeOf(seq, track)).reverse().flatMap((t) => (t.kind === 'video' && !t.hidden ? t.clips.filter((c) => c.start < clipEnd(title) && clipEnd(c) > title.start) : []));
  const edges = [...new Set([title.start, clipEnd(title), ...under.flatMap((c) => [c.start, clipEnd(c)])])].filter((f) => f >= title.start && f <= clipEnd(title)).sort((a, b) => a - b);
  const out: Below[] = [];
  edges.slice(0, -1).forEach((start, i) => {
    const end = edges[i + 1]!;
    const clip = under.find((c) => carries(project, seq, c, title, start));
    const last = out.at(-1);
    if (!clip) return;
    if (last?.clip.id === clip.id && last.end === start) last.end = end;
    else out.push({ clip, start, end });
  });
  return out;
}

/** The part of a clip between two frames of the timeline, whose movement goes on as if nothing had been cut. */
function partOf({ clip, start, end }: Below, fps: number): Clip {
  const part = clone(clip);
  delete part.front;
  trimHead(part, start - clip.start, fps);
  trimTail(part, end - clipEnd(clip), fps);
  return part;
}

const sourceOf = (part: Clip, fps: number): Range => ({ start: part.sourceIn, end: part.sourceIn + sourceSpan(part, fps) });

/** The frames in which a cut-out has what a part of a clip shows. */
function covered(part: Clip, cut: CutOut, fps: number): Range | null {
  if (cut.of !== part.assetId) return null;
  if (part.kind === 'image') return { start: part.start, end: clipEnd(part) };
  const { start, end } = sourceOf(part, fps);
  if (cut.start <= start + NEAR && cut.end >= end - NEAR) return { start: part.start, end: clipEnd(part) };
  if (cut.start >= end || cut.end <= start) return null;
  const [from, to] = [cut.start, cut.end].map((s) => positionOfSourceTime(part, s, fps));
  const [first, last] = [Math.ceil(Math.min(from!, to!) - 0.01), Math.floor(Math.max(from!, to!) + 0.01)];
  return last > first ? { start: first, end: last } : null;
}

interface Wanted {
  piece: Clip;
  /** The clip it was cut out of. */
  of: Clip;
}

const PLAIN = makeClip('video', { id: '', start: 0, duration: 1 });

/** What was cut out of a clip, ready to lie over it. */
function frontOf(below: Below, cut: CutOut, asset: Asset, fps: number): Clip {
  const { clip: base } = below;
  const { linkId: _link, groupId: _group, pendingJobId: _job, beat: _beat, column: _column, note: _note, transitionIn: _in, transitionOut: _out, motionIn: _enter, motionOut: _leave, ...part } = partOf(below, fps);
  const { motionIn, motionOut, motionLoop, steady } = base;
  return {
    ...part,
    // An outline and a shadow would run around the person, and what fills the frame behind the picture would hide the words.
    ...clone({ stroke: PLAIN.stroke, shadow: PLAIN.shadow, backdrop: PLAIN.backdrop }),
    ...clone({ ...(motionIn ? { motionIn } : {}), ...(motionOut ? { motionOut } : {}), ...(motionLoop ? { motionLoop } : {}) }),
    ...(steady ? { steady: { ...clone(steady), assetId: steady.assetId === base.assetId ? asset.id : steady.assetId, shake: { ...clone(steady.shake), times: steady.shake.times.map((t) => t - cut.at) } } } : {}),
    id: '', name: asset.name, assetId: asset.id, sourceIn: part.kind === 'image' ? 0 : Math.max(0, part.sourceIn - cut.at),
    audio: { ...clone(PLAIN.audio), muted: true }, front: { into: below.start - base.start, length: base.duration },
  };
}

/**
 * What was cut out of a clip, to lie over all of it in step with it. Null when something else was cut out, or only a part of what the clip shows.
 * Services often give back a picture or two less than they got: then its last one stands for the rest.
 */
export function copyInFront(clip: Clip, cut: CutOut, asset: Asset, fps: number): Clip | null {
  const all = { clip, start: clip.start, end: clipEnd(clip) };
  const has = covered(partOf(all, fps), { ...cut, end: cut.end + LEFT_OUT }, fps);
  if (has?.start !== all.start || has.end !== all.end) return null;
  const { front: _front, takes: _takes, ...piece } = frontOf(all, cut, asset, fps);
  return piece;
}

/** Its length is known, so it can lie on the timeline, also while its preview copy is still being made. */
const usable =(asset: Asset | undefined): boolean => !!asset && (asset.status === 'ready' || asset.status === 'processing') && (asset.kind === 'image' || asset.duration > 0);

interface Plan {
  pieces: Wanted[];
  /** Frames in which nothing was cut out of the picture below. */
  missing: Below[];
}

/** What should lie in front of a title, with the cut-outs there are. */
function planFor(project: Project, seq: Sequence, title: Title, cuts: readonly CutOut[]): Plan {
  const plan: Plan = { pieces: [], missing: [] };
  // The newest first: whoever cuts something out once more wants to see that.
  const newest = cuts.filter((c) => usable(project.assets[c.assetId])).reverse();
  for (const below of picturesBelow(project, seq, title)) {
    const part = partOf(below, seq.fps);
    const spans = newest.flatMap((cut) => {
      const span = covered(part, cut, seq.fps);
      return span ? [{ cut, ...span }] : [];
    });
    for (let at = below.start; at < below.end;) {
      const here = spans.filter((s) => s.start <= at && s.end > at).reduce<(typeof spans)[number] | null>((best, s) => (best && best.end >= s.end ? best : s), null);
      const end = here ? here.end : Math.min(below.end, ...spans.filter((s) => s.start > at).map((s) => s.start));
      const stretch = { clip: below.clip, start: at, end };
      if (here) plan.pieces.push({ of: below.clip, piece: frontOf(stretch, here.cut, project.assets[here.cut.assetId]!, seq.fps) });
      else plan.missing.push(stretch);
      at = end;
    }
  }
  plan.pieces.forEach(({ piece, of }, i) => {
    const before = plan.pieces[i - 1];
    const next = seq.tracks.find((t) => t.clips.some((c) => c.id === of.id))?.clips.filter((c) => clipEnd(c) === of.start || c.start === clipEnd(of)) ?? [];
    const [last, following] = [next.find((c) => c.start < of.start), next.find((c) => c.start > of.start)];
    // A blend between two pictures is one between the two that were cut out of them.
    if (of.transitionIn && piece.start === of.start && (last ? before?.of.id === last.id && clipEnd(before.piece) === piece.start : true)) piece.transitionIn = clone(of.transitionIn);
    if (of.transitionOut && !following && clipEnd(piece) === clipEnd(of)) piece.transitionOut = clone(of.transitionOut);
  });
  return plan;
}

/** Whether anything on this timeline stands behind a cut-out. */
export const hasBehind = (seq: Sequence): boolean => seq.tracks.some((t) => t.clips.some((c) => c.behind));

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [one, other] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].every((key) => same(one[key], other[key]));
}

const above = (seq: Sequence, { track }: Title): Track[] => seq.tracks.slice(placeOf(seq, track) + 1).filter((t) => t.kind === 'video');

/** Clips cut out of the same files that lie in front of a title at some moment. */
function inFront(seq: Sequence, title: Title): { clip: Clip; track: Track }[] {
  const files = new Set(title.clip.behind?.map((c) => c.assetId));
  return above(seq, title).flatMap((track) => track.clips.filter((c) => c.front && files.has(c.assetId ?? '') && c.start < clipEnd(title.clip) && clipEnd(c) > title.clip.start).map((clip) => ({ clip, track })));
}

interface Pair {
  wanted: Wanted;
  /** The clip that lies there exactly when it should. What it looks like is another question. */
  there?: { clip: Clip; track: string };
}

interface Stand {
  title: Title;
  plan: Plan;
  pairs: Pair[];
}

/** Clips in front, and the title each of them belongs to. */
type Owners = ReadonlyMap<string, string>;

/**
 * Every title that stands behind something, with the clips in front of it. No clip belongs to two titles. One that has an owner stays with it,
 * and otherwise the upper title takes the first above it.
 */
function survey(project: Project, seq: Sequence, owners: Owners = new Map()): Map<string, Stand> {
  const taken = new Set<string>();
  const titles = seq.tracks.flatMap((track) => track.clips.filter((c) => c.behind).map((clip): Title => ({ clip, track }))).reverse();
  return new Map(titles.map((title) => {
    const plan = planFor(project, seq, title, title.clip.behind!);
    const there = inFront(seq, title);
    const pairs = plan.pieces.map((wanted): Pair => {
      const { assetId, start, duration } = wanted.piece;
      const free = (id: string) => !taken.has(id) && (owners.get(id) ?? title.clip.id) === title.clip.id;
      const found = there.find(({ clip }) => free(clip.id) && clip.assetId === assetId && clip.start === start && clip.duration === duration);
      if (!found) return { wanted };
      taken.add(found.clip.id);
      return { wanted, there: { clip: found.clip, track: found.track.id } };
    });
    return [title.clip.id, { title, plan, pairs }];
  }));
}

const ownersIn = (stands: Iterable<Stand>): Owners => new Map([...stands].flatMap(({ title, pairs }) => pairs.flatMap(({ there }): [string, string][] => (there ? [[there.clip.id, title.clip.id]] : []))));

export interface Standing {
  /** Frames in which nothing was cut out of the picture below, so the words are in front there. */
  missing: Below[];
  /** Whether somebody moved, trimmed or removed what stands in front. */
  moved: boolean;
  /** Frames of the title that stand on no picture at all. */
  bare: number;
}

/** How a title stands behind what was cut out. Null when it does not. */
export function standing(project: Project, seq: Sequence, titleId: string): Standing | null {
  const found = hasBehind(seq) ? survey(project, seq).get(titleId) : undefined;
  if (!found) return null;
  const { title, plan: { pieces, missing }, pairs } = found;
  const covers = [...pieces.map(({ piece }) => piece.duration), ...missing.map((m) => m.end - m.start)].reduce((sum, n) => sum + n, 0);
  return { missing, moved: pairs.some((p) => !p.there), bare: title.clip.duration - covers };
}

/** Settings that follow the picture below as long as nobody changed them on the clip in front. */
const LOOK = [
  'enabled', 'fit', 'transform', 'crop', 'opacity', 'blend', 'radius', 'stroke', 'shadow', 'mask', 'key', 'backdrop', 'color', 'effects', 'keyframes', 'steady', 'motionIn', 'motionOut', 'motionLoop', 'transitionIn', 'transitionOut',
] as const satisfies (keyof Clip)[];
/** Never taken from the picture, so whatever is there was set on the clip in front. */
const ITS_OWN = ['stroke', 'shadow', 'backdrop'] as const satisfies (keyof Clip)[];
const TIMING = ['kind', 'name', 'assetId', 'start', 'duration', 'sourceIn', 'speed', 'reversed', 'ramp', 'preservePitch', 'front'] as const satisfies (keyof Clip)[];

function take(clip: Clip, from: Clip, keys: readonly (keyof Clip)[]): void {
  for (const key of keys) {
    if (same(clip[key], from[key])) continue;
    if (from[key] === undefined) delete (clip as Partial<Clip>)[key];
    else Object.assign(clip, { [key]: from[key] });
  }
}

/** What still has to be cut out so that a title stands behind it for all of its time, in seconds of each file. */
export function stillToCut(project: Project, seq: Sequence, title: Title, cuts: readonly CutOut[] = title.clip.behind ?? []): { assetId: string; range: Range | null }[] {
  const needs = new Map<string, Range | null>();
  const out: { assetId: string; range: Range | null }[] = [];
  for (const below of planFor(project, seq, title, cuts).missing) {
    const asset = project.assets[below.clip.assetId ?? ''];
    if (!asset || below.clip.kind === 'sequence') continue;
    if (asset.kind === 'image') {
      if (!needs.has(asset.id)) out.push({ assetId: asset.id, range: null });
      needs.set(asset.id, null);
      continue;
    }
    const range = withSpare(sourceOf(partOf(below, seq.fps), seq.fps), asset);
    const near = out.find((o) => o.assetId === asset.id && o.range && range.start <= o.range.end + JOIN && range.end >= o.range.start - JOIN)?.range;
    if (near) Object.assign(near, { start: Math.min(near.start, range.start), end: Math.max(near.end, range.end) });
    else out.push({ assetId: asset.id, range });
  }
  return out;
}

/** Where cutting a part out of a film should start: on a frame, or the see-through copy would be one beside its picture. */
export const onFrame = (seconds: number, { fps }: Pick<Asset, 'fps'>): number => Math.floor((Math.floor(seconds * exactFps(fps || 30) + 1e-3) / exactFps(fps || 30)) * 1000) / 1000;

/** A part of a film with a little more on both sides, so that a clip of what is cut out of it can still be moved and faded. A frozen picture has no more than that one. */
export function withSpare({ start, end }: Range, asset: Pick<Asset, 'fps' | 'duration'>): Range {
  const spare = end > start ? SPARE : 0;
  return { start: onFrame(Math.max(0, start - spare), asset), end: Math.min(asset.duration || Infinity, Math.max(end, start + 1 / exactFps(asset.fps || 30)) + spare) };
}

/** What a see-through file shows of the file it was cut out of. A film is cut out as a whole, or from one second to another. */
export function cutOut(asset: Asset, source: Asset, { from = 0, to = source.duration }: { from?: number; to?: number } = {}): CutOut {
  const known = { assetId: asset.id, of: source.id };
  if (source.kind === 'image') return { ...known, at: 0, start: 0, end: 0 };
  if (Math.abs(asset.duration - source.duration) < 0.12) return { ...known, at: 0, start: from, end: Math.min(to, source.duration) };
  // Cutting starts with the first frame that begins at or after the time given, to the millisecond.
  const fps = exactFps(source.fps || 30);
  const at = Math.ceil(Number(from.toFixed(3)) * fps - 1e-3) / fps;
  return { ...known, at, start: at, end: Math.min(source.duration, at + asset.duration) };
}

/** What a file says it was cut out of. Null for any other file. */
export function cutOutOf(asset: Asset, assets: Project['assets']): CutOut | null {
  const { ai, hasAlpha } = asset;
  const source = assets[ai?.sourceAssetIds?.[0] ?? ''];
  if (!usable(asset) || !hasAlpha || !ai || !source || !/^remove-(video-)?background$/.test(ai.capability)) return null;
  const [from, to] = [ai.params?.from, ai.params?.to].map(Number);
  return cutOut(asset, source, { ...(from ? { from } : {}), ...(to ? { to } : {}) });
}

/** Cut-outs in the library that show something of what lies below a title. The newest is the last. */
export function cutOutsBelow(project: Project, seq: Sequence, title: Title): CutOut[] {
  const files = new Set(picturesBelow(project, seq, title).map((b) => b.clip.assetId));
  return Object.values(project.assets).sort((a, b) => a.createdAt - b.createdAt).flatMap((asset) => {
    const cut = cutOutOf(asset, project.assets);
    return cut && files.has(cut.of) ? [cut] : [];
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Edits on drafts

/** What a change needs besides the timeline itself. A CommandContext has it. */
export interface Means {
  canEdit: (track: Track) => boolean;
  newId: (prefix: IdPrefix) => string;
}

interface Own {
  /** As it was, with what it should have looked like then. */
  clip: Clip;
  wanted: Wanted;
}

/**
 * The track for what stands in front: its own as long as there is room, or directly above the title, under everything else that is shown at the
 * same time. When there is no room there, a new track is made. Clips in `moving` are about to be laid somewhere else.
 */
function trackFor(seq: Sequence, title: Title, pieces: readonly Clip[], own: ReadonlySet<string>, moving: ReadonlySet<string>, means: Means): Track {
  const upper = above(seq, title);
  const fits = (t: Track) => means.canEdit(t) && !t.hidden && pieces.every((p) => isFree(t, p.start, clipEnd(p), moving));
  const home = upper.find((t) => t.clips.some((c) => own.has(c.id)) && fits(t));
  if (home) return home;
  const busy = upper.findIndex((t) => t.role === 'captions' || pieces.some((p) => !isFree(t, p.start, clipEnd(p), moving)));
  const free = upper.slice(0, busy < 0 ? undefined : busy).find((t) => fits(t) && t.role !== 'main' && t.role !== 'broll');
  if (free) return free;
  const at = placeOf(seq, title.track) + 1;
  seq.tracks.splice(at, 0, makeTrack('video', { id: means.newId('trk'), name: numbered(OWN_TRACK, seq.tracks) }));
  return seq.tracks[at]!;
}

/** Takes away tracks that were made for what stood in front and have nothing on them any more. */
function tidy(seq: Sequence, left: readonly Track[], means: Means): void {
  for (const { id } of left) {
    const at = placeOf(seq, { id });
    const track = seq.tracks[at];
    if (track && !track.clips.length && track.name.startsWith(OWN_TRACK) && means.canEdit(track)) seq.tracks.splice(at, 1);
  }
}

const trackOf = (seq: Sequence, id: string): Track | undefined => seq.tracks.find((t) => t.clips.some((c) => c.id === id));

function drop(seq: Sequence, id: string): void {
  const track = trackOf(seq, id);
  if (track) removeClip(track, id);
}

/**
 * Lays what was cut out in front of a title. `owned` stood there before and keeps what was set on it. A clip that lies there already, because
 * this edit put it there, is used as well. `moving` are all clips that are being laid again.
 */
function layInFront(seq: Sequence, { title, pairs }: Stand, owned: readonly Own[], moving: Set<string>, means: Means): void {
  const kept = new Set<string>();
  const next = pairs.map(({ wanted: { piece, of }, there }): Clip => {
    const from = owned.find((o) => o.wanted.of.id === of.id && !kept.has(o.clip.id)) ?? owned.find((o) => o.clip.assetId === piece.assetId);
    const now = from && trackOf(seq, from.clip.id)?.clips.find((c) => c.id === from.clip.id);
    if (from && now) {
      const [was, meant] = [from.clip, from.wanted.piece];
      const whole = now.start === was.start && now.duration === was.duration;
      // A copy that went to another moment of the picture can only be compared in what never comes from the picture.
      const moment = same(was.front, meant.front);
      // What was set on the clip itself stays, whether before this edit or by it. An edit of both the picture and this one counts for the picture.
      for (const key of moment ? LOOK : ITS_OWN) if (!same(was[key], meant[key]) || (whole && same(piece[key], meant[key]) && !same(now[key], was[key]))) take(piece, clone(now), [key]);
      if (moment) piece.sourceIn = Math.max(0, piece.sourceIn + was.sourceIn - meant.sourceIn);
    }
    const id = [now, there?.clip].find((c) => c && !kept.has(c.id) && (c === now || !moving.has(c.id)))?.id;
    if (id) kept.add(id);
    return { ...piece, id: id ?? means.newId('clp'), origin: now?.origin ?? title.clip.origin };
  });
  for (const { clip } of owned) if (!kept.has(clip.id)) drop(seq, clip.id);
  if (next.length) {
    const track = trackFor(seq, title, next, kept, new Set([...moving, ...kept]), means);
    for (const piece of next) {
      const there = track.clips.find((c) => c.id === piece.id);
      if (there) take(there, piece, [...TIMING, ...LOOK]);
      else {
        drop(seq, piece.id);
        track.clips.push(piece);
      }
    }
    sortTrack(track);
  }
  for (const { clip } of owned) moving.delete(clip.id);
}

/** Takes away clips in front of a title that are not where they belong, or all of them. What stands in front of another title stays. */
function clear(project: Project, seq: Sequence, title: Title, all: boolean, means: Means): void {
  const owners = ownersIn(survey(project, seq).values());
  for (const { clip, track } of inFront(seq, title)) {
    const owner = owners.get(clip.id);
    if ((!owner || (all && owner === title.clip.id)) && means.canEdit(track)) removeClip(track, clip.id);
  }
}

/** Tracks that change when what stands in front of a title does. */
export const tracksInFront = (seq: Sequence, title: Title): Track[] => [...new Set(inFront(seq, title).map((f) => f.track))];

/** Puts a title behind what was cut out, and right again when somebody moved that. */
export function putBehind(project: Project, seq: Sequence, title: Title, cuts: readonly CutOut[], means: Means): void {
  if (title.clip.behind) clear(project, seq, title, false, means);
  const owners = ownersIn(survey(project, seq).values());
  title.clip.behind = cuts.map((c) => ({ ...c }));
  const stand = survey(project, seq, owners).get(title.clip.id)!;
  const owned = stand.pairs.flatMap(({ wanted, there }) => (there ? [{ wanted, clip: clone(there.clip) }] : []));
  layInFront(seq, stand, owned, new Set(owned.map((o) => o.clip.id)), means);
}

/** The words stand in front of everything below them again. */
export function bringInFront(project: Project, seq: Sequence, title: Title, means: Means): void {
  const tracks = tracksInFront(seq, title);
  clear(project, seq, title, true, means);
  tidy(seq, tracks, means);
  delete title.clip.behind;
}

/** Brings everything in step again after a change. `held` is how things stood before it, `known` are the clips there were. */
function settle(project: Project, seq: Sequence, held: ReadonlyMap<string, Stand>, known: ReadonlySet<string>, means: Means): void {
  const owners = ownersIn(held.values());
  const overlap = (a: Clip, b: Clip) => a.start < clipEnd(b) && clipEnd(a) > b.start;
  /** Whether something pushed a clip out of its place: its words went to a track above it, or another clip was laid over it. */
  const pushed = (title: Title, { clip, track }: { clip: Clip; track: string }) => {
    const [home, at] = [seq.tracks.find((t) => t.id === track)?.clips ?? [], placeOf(seq, { id: track })];
    return home.some((c) => (c.id === clip.id && at <= placeOf(seq, title.track)) || (!c.front && overlap(c, clip)));
  };
  const jobs = [...survey(project, seq, owners).values()].flatMap((stand): { stand: Stand; owned: Own[] }[] => {
    const { title, plan, pairs } = stand;
    const was = held.get(title.clip.id);
    // Copied together with what stands in front of it, or cut in two along with it.
    if (!was) return [{ stand, owned: pairs.flatMap(({ wanted, there }) => (there && !known.has(there.clip.id) ? [{ wanted, clip: clone(there.clip) }] : [])) }];
    // As long as nothing changes that the clips in front depend on, whatever happens to them is meant that way.
    if (!was.pairs.some((p) => p.there && pushed(title, p.there)) && same(was.plan.pieces.map((p) => p.piece), plan.pieces.map((p) => p.piece))) return [];
    // What somebody took out of its place before is theirs, and nothing else is put there.
    const theirs = new Set(was.pairs.flatMap((p) => (p.there ? [] : p.wanted.of.id)));
    return [{ stand: { ...stand, pairs: pairs.filter((p) => p.there || !theirs.has(p.wanted.of.id)) }, owned: was.pairs.flatMap(({ wanted, there }) => (there ? [{ wanted, clip: there.clip }] : [])) }];
  }).filter(({ owned }) => owned.every(({ clip }) => means.canEdit(trackOf(seq, clip.id) ?? seq.tracks[0]!)));
  const moving = new Set(jobs.flatMap((j) => j.owned.map((o) => o.clip.id)));
  for (const { stand, owned } of jobs) layInFront(seq, stand, owned, moving, means);

  const now = survey(project, seq, owners);
  const stay = ownersIn(now.values());
  const emptied: Track[] = [];
  for (const track of seq.tracks.filter((t) => means.canEdit(t))) {
    for (const clip of [...track.clips]) {
      if (!clip.front || stay.has(clip.id)) continue;
      const owner = owners.get(clip.id);
      // Its words are gone or in front again. Or it is what is left of a clip that was laid again, or came with a copy that went over another picture.
      const left = owner ? !now.has(owner) : !known.has(clip.id) && jobs.some(({ stand: { title } }) => overlap(clip, title.clip) && title.clip.behind!.some((c) => c.assetId === clip.assetId));
      if (!left) continue;
      removeClip(track, clip.id);
      emptied.push(track);
    }
  }
  tidy(seq, emptied, means);
}

const idsOf = (seq: Sequence): ReadonlySet<string> => new Set(seq.tracks.flatMap((t) => t.clips.map((c) => c.id)));

/** After an edit: brings what stands in front of titles in step with the picture below them. Returns the project with the patches for undo. */
export function keepBehind(before: Project, after: Project, means: Means): readonly [project: Project, patches: Patch[], inverse: Patch[]] {
  const changed = Object.values(after.sequences).filter((seq) => {
    const old = before.sequences[seq.id];
    return old && old !== seq && (hasBehind(seq) || hasBehind(old));
  });
  if (!changed.length) return [after, [], []];
  return produceWithPatches(after, (draft) => {
    for (const { id } of changed) settle(draft as Project, draft.sequences[id] as Sequence, survey(before, before.sequences[id]!), idsOf(before.sequences[id]!), means);
  });
}

/** For changes that fit a timeline into another frame: call it before, and what comes back after. */
export function holdBehind(project: Project, seq: Sequence): (means: Means) => void {
  if (!hasBehind(seq)) return () => {};
  const [held, known] = [survey(project, clone(seq)), idsOf(seq)];
  return (means) => settle(project, seq, held, known, means);
}

const lost = ({ missing }: Plan): number => missing.reduce((sum, m) => sum + m.end - m.start, 0);

/** What an edit did to titles that stand behind the picture, in sentences: their words are in front for a while now, or nothing goes along any more. */
export function behindNews(before: Project, after: Project): string[] {
  return Object.values(after.sequences).flatMap((seq) => {
    const old = before.sequences[seq.id];
    if (!old || old === seq || !hasBehind(seq)) return [];
    const [held, known] = [survey(before, old), idsOf(old)];
    return [...survey(after, seq)].flatMap(([id, { title: { clip }, plan, pairs }]) => {
      const then = held.get(id);
      // Who puts it there hears about it from that edit.
      if (!then && known.has(id)) return [];
      if (lost(plan) > (then ? lost(then.plan) : 0)) {
        const stretches = plan.missing.slice(0, 3).map((m) => [m.start, m.end].map((f) => (f / exactFps(seq.fps)).toFixed(1)).join(' to '));
        return [`The words of "${clip.name}" are in front of the picture from ${stretches.join(' and from ')} s now, because nothing is cut out there. "Put behind the person" in its menu cuts out the rest.`];
      }
      return pairs.some((p) => !p.there) && !(then?.pairs.some((p) => !p.there)) ? [`What was cut out to stand in front of "${clip.name}" no longer goes along with it. "Put behind the person" in the menu of the title puts it right.`] : [];
    });
  });
}
