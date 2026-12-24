/**
 * Timeline arithmetic. The mutating helpers are written for immer drafts and are only called from commands,
 * so every edit, whoever makes it, goes through the same rules:
 *  - clips on one track are sorted and never overlap
 *  - positions are whole frames
 */
import { busOf } from './buses';
import { fillCaption, fillsCaption, wordsText } from './captions';
import { travels } from './motion';
import { makeTransition } from './transitions';
import { exactFps } from './time';
import { clone } from './util';
import type { Asset, Clip, Project, Sequence, SpeedPoint, Track, TrackRole } from './types';

export const clipEnd = (clip: Pick<Clip, 'start' | 'duration'>): number => clip.start + clip.duration;

/** Length in frames: the end of the last clip. */
export function sequenceDuration(seq: Pick<Sequence, 'tracks'>): number {
  let end = 0;
  for (const track of seq.tracks) {
    const last = track.clips[track.clips.length - 1];
    if (last) end = Math.max(end, clipEnd(last));
  }
  return end;
}

/** The timelines of a project, as a person counts them. A scene is a piece of one, and only among them while it is open itself. */
export const timelinesOf = ({ sequences }: Pick<Project, 'sequences'>, open?: string | null): Sequence[] => Object.values(sequences).filter((s) => !s.scene || s.id === open);

export interface ClipLocation {
  track: Track;
  clip: Clip;
  index: number;
}

export function findClip(seq: Sequence, clipId: string): ClipLocation | null {
  for (const track of seq.tracks) {
    const index = track.clips.findIndex((c) => c.id === clipId);
    if (index >= 0) return { track, clip: track.clips[index]!, index };
  }
  return null;
}

/** Tracks whose sound is on. A soloed sound track or group silences everything else, a soloed picture only the other pictures. */
export function heardTracks(seq: Pick<Sequence, 'tracks' | 'buses'>, assets: Project['assets']): Track[] {
  const audio = seq.tracks.some((t) => t.solo && t.kind === 'audio') || !!seq.buses?.some((b) => b.solo);
  const video = seq.tracks.some((t) => t.solo && t.kind === 'video');
  return seq.tracks.filter((t) => {
    const bus = busOf(seq, t, assets);
    return !t.muted && !bus.muted && (t.solo || bus.solo || !(audio || (video && t.kind === 'video')));
  });
}

export function allClips(seq: Sequence): ClipLocation[] {
  return seq.tracks.flatMap((track) => track.clips.map((clip, index) => ({ track, clip, index })));
}

export function sortTrack(track: Track): void {
  track.clips.sort((a, b) => a.start - b.start);
}

/** Which clip of a track is there at a frame, or -1. */
export function indexAt({ clips }: Track, frame: number): number {
  // Binary search: this runs for every track on every rendered frame.
  let lo = 0;
  let hi = clips.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const clip = clips[mid]!;
    if (frame < clip.start) hi = mid - 1;
    else if (frame >= clipEnd(clip)) lo = mid + 1;
    else return mid;
  }
  return -1;
}

export const clipAt = (track: Track, frame: number): Clip | undefined => track.clips[indexAt(track, frame)];

export function isFree(track: Track, start: number, end: number, ignore: ReadonlySet<string> = new Set()): boolean {
  return track.clips.every((c) => ignore.has(c.id) || clipEnd(c) <= start || c.start >= end);
}

export const trackAccepts = (track: Track, clip: Pick<Clip, 'kind'>): boolean => (track.kind === 'audio') === (clip.kind === 'audio');

// ---------------------------------------------------------------------------------------------------------------------
// Source mapping

const MIN_SPEED = 0.05;

function speedAt(ramp: SpeedPoint[], t: number): number {
  const first = ramp[0]!;
  if (t <= first.t) return first.speed;
  for (let i = 1; i < ramp.length; i++) {
    const b = ramp[i]!;
    if (t <= b.t) {
      const a = ramp[i - 1]!;
      return b.t === a.t ? b.speed : a.speed + ((b.speed - a.speed) * (t - a.t)) / (b.t - a.t);
    }
  }
  return ramp[ramp.length - 1]!.speed;
}

/** Area under the ramp from 0 to t (t may lie outside 0..1, where the end speeds continue). */
function rampArea(ramp: SpeedPoint[], t: number): number {
  if (t < 0) return t * ramp[0]!.speed;
  let area = 0;
  let at = 0;
  let speed = speedAt(ramp, 0);
  for (const point of ramp) {
    if (point.t <= at) {
      speed = point.speed;
      continue;
    }
    if (point.t >= t) break;
    area += ((speed + point.speed) / 2) * (point.t - at);
    at = point.t;
    speed = point.speed;
  }
  return area + ((speed + speedAt(ramp, t)) / 2) * (t - at);
}

/** Seconds of source consumed between the clip's first frame and `frame`. */
export function consumed(clip: Pick<Clip, 'duration' | 'speed' | 'ramp'>, frame: number, fps: number): number {
  const rate = exactFps(fps);
  if (!clip.ramp?.length || clip.duration <= 0) return (frame / rate) * clip.speed;
  return (rampArea(clip.ramp, frame / clip.duration) * clip.duration) / rate;
}

/** Seconds of source the clip uses in total. */
export const sourceSpan = (clip: Pick<Clip, 'duration' | 'speed' | 'ramp'>, fps: number): number => consumed(clip, clip.duration, fps);

/**
 * Where in the source file the picture for local `frame` comes from. Frames outside the clip reach into its handles.
 * It aims at the middle of the frame: aiming at its start lands exactly on the boundary between two source frames,
 * where rounding picks the wrong one about as often as the right one.
 */
export function sourceTimeAt(clip: Pick<Clip, 'duration' | 'sourceIn' | 'speed' | 'reversed' | 'ramp'>, frame: number, fps: number): number {
  const into = consumed(clip, frame + 0.5, fps);
  return Math.max(0, clip.reversed ? clip.sourceIn + sourceSpan(clip, fps) - into : clip.sourceIn + into);
}

/** Timeline position (fractional frames) at which a clip reaches a source time, held to the clip's own range. */
export function positionOfSourceTime(clip: Clip, seconds: number, fps: number): number {
  const span = sourceSpan(clip, fps);
  const into = Math.min(span, Math.max(0, clip.reversed ? clip.sourceIn + span - seconds : seconds - clip.sourceIn));
  if (!clip.ramp?.length) return clip.speed ? Math.min(clip.start + (into / clip.speed) * exactFps(fps), clipEnd(clip)) : clip.start;
  let lo = 0;
  let hi = clip.duration;
  while (hi - lo > 0.01) {
    const mid = (lo + hi) / 2;
    if (consumed(clip, mid, fps) < into) lo = mid;
    else hi = mid;
  }
  return clip.start + lo;
}

/** How fast a clip plays at a point of its length, from 0 to 1. */
export const paceAt = (clip: Pick<Clip, 'speed' | 'ramp'>, t: number): number => (clip.ramp?.length ? speedAt(clip.ramp, t) : clip.speed);

/** Frames until a clip has played so many seconds of its file. Before its beginning and behind its end it goes on at the pace it has there. */
export function framesFor(clip: Clip, seconds: number, fps: number): number {
  const span = sourceSpan(clip, fps);
  if (seconds <= 0) return (seconds / paceAt(clip, 0)) * exactFps(fps);
  if (seconds >= span) return clip.duration + ((seconds - span) / paceAt(clip, 1)) * exactFps(fps);
  return positionOfSourceTime({ ...clip, start: 0, sourceIn: 0, reversed: false }, seconds, fps);
}

/** The second of its file a clip has reached after so many frames, which can lie outside it. */
export const secondAt = (clip: Clip, frames: number, fps: number): number => (clip.reversed ? clip.sourceIn + sourceSpan(clip, fps) - consumed(clip, frames, fps) : clip.sourceIn + consumed(clip, frames, fps));

/** The other way round. */
export const framesTo = (clip: Clip, second: number, fps: number): number => framesFor(clip, clip.reversed ? clip.sourceIn + sourceSpan(clip, fps) - second : second - clip.sourceIn, fps);

/** The timeline frame at which a clip shows a given source time, or null when it is trimmed away. */
export function frameOfSourceTime(clip: Clip, seconds: number, fps: number): number | null {
  if (seconds < clip.sourceIn - 1e-6 || seconds > clip.sourceIn + sourceSpan(clip, fps) + 1e-6 || clip.duration <= 0) return null;
  return Math.round(positionOfSourceTime(clip, seconds, fps));
}

/** Cuts a ramp down to part of itself. from/to are in the old clip's 0..1 and may reach outside it. */
export function sliceRamp(ramp: SpeedPoint[], from: number, to: number): SpeedPoint[] {
  const width = to - from;
  if (width <= 0) return [{ t: 0, speed: speedAt(ramp, from) }];
  const inner = ramp.filter((p) => p.t > from && p.t < to).map((p) => ({ t: (p.t - from) / width, speed: p.speed }));
  return [{ t: 0, speed: speedAt(ramp, from) }, ...inner, { t: 1, speed: speedAt(ramp, to) }];
}

export const clampSpeed = (speed: number): number => (speed === 0 ? 0 : Math.min(20, Math.max(MIN_SPEED, speed)));

/**
 * What begins again when its file is over: the seconds from the beginning of one round to that of the next, and how long the end of the one before is
 * still heard over it. Null for what plays once.
 */
export function roundOf({ loops, duration }: Pick<Asset, 'duration' | 'loops'>, clip?: Pick<Clip, 'loop'>): { round: number; blend: number } | null {
  const blend = loops ? 0 : clip?.loop;
  if (blend === undefined || !(duration > 0)) return null;
  const shared = Math.min(duration / 2, Math.max(0, blend));
  return { round: duration - shared, blend: shared };
}

/** The seconds of a file in which there is something. What was cut out in the browser for one clip is as long as the whole recording, and empty beyond that part. */
export function filledPart({ duration, ai }: Pick<Asset, 'duration' | 'ai'>): { start: number; end: number } {
  const { from, to } = ai?.provider === 'local' && ai.capability === 'remove-video-background' ? (ai.params ?? {}) : {};
  return { start: Number(from) || 0, end: Math.min(duration, Number(to) || duration) };
}

/** Seconds a clip can take from a file. One that goes round never runs out. */
export const secondsIn = (asset: Pick<Asset, 'duration' | 'loops'>, clip?: Pick<Clip, 'loop'>): number => (asset.loops || clip?.loop !== undefined ? Infinity : asset.duration);

/** Where in the file itself that is. One that goes round is back at its beginning after each round. */
export const momentIn = (asset: Pick<Asset, 'duration' | 'loops'>, seconds: number, clip?: Pick<Clip, 'loop'>): number => seconds % (roundOf(asset, clip)?.round ?? Infinity);

/** Moments of a file, such as beats, as a clip comes past them: with a sound that goes round once more in every round. In seconds of source, counted on. */
export function everyRound(clip: Clip, asset: Asset, moments: readonly number[], fps: number): number[] {
  const loop = roundOf(asset, clip);
  if (!loop) return [...moments];
  const once = moments.filter((at) => at < loop.round);
  return Array.from({ length: Math.ceil((clip.sourceIn + sourceSpan(clip, fps)) / loop.round) }, (_, i) => once.map((at) => at + i * loop.round)).flat();
}

/** How far a clip can be extended at each end before it runs out of media, in frames. Stills, titles and what goes round are unlimited. */
export function handles(clip: Clip, asset: Pick<Asset, 'kind' | 'duration' | 'loops' | 'ai'> | undefined, fps: number): { head: number; tail: number } {
  if (!asset || asset.kind === 'image' || !asset.duration || roundOf(asset, clip) || (clip.kind !== 'video' && clip.kind !== 'audio')) return { head: Infinity, tail: Infinity };
  const rate = exactFps(fps);
  const startSpeed = clip.ramp?.length ? speedAt(clip.ramp, 0) : clip.speed;
  const endSpeed = clip.ramp?.length ? speedAt(clip.ramp, 1) : clip.speed;
  const { start, end } = filledPart(asset);
  const before = Math.max(0, clip.sourceIn - start);
  const after = Math.max(0, end - (clip.sourceIn + sourceSpan(clip, fps)));
  const frames = (seconds: number, speed: number) => (speed ? Math.floor((seconds / speed) * rate + 1e-3) : Infinity);
  return clip.reversed
    ? { head: frames(after, startSpeed), tail: frames(before, endSpeed) }
    : { head: frames(before, startSpeed), tail: frames(after, endSpeed) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Edits on drafts

/** Re-bases everything measured from the clip's first frame after its start moves by `frames`. */
function rebase(clip: Clip, frames: number, fps: number): void {
  if (!frames) return;
  // Keyframes may end up before 0 or past the end. That is deliberate: they keep shaping the visible part,
  // so splitting or trimming never changes how the remaining picture moves, and extending brings them back.
  for (const keys of Object.values(clip.keyframes)) for (const key of keys) key.t -= frames;
  if (clip.front) clip.front.into += frames;
  if (clip.caption) {
    const shift = frames / exactFps(fps);
    for (const word of clip.caption.words) {
      word.start -= shift;
      word.end -= shift;
    }
  }
}

/** Keeps the animations and fades of a clip that got shorter inside it. */
export function fitExtras(clip: Clip): void {
  for (const motion of [clip.motionIn, clip.motionOut]) if (motion) motion.duration = Math.max(1, Math.min(motion.duration, clip.duration));
  clip.audio.fadeIn = Math.min(clip.audio.fadeIn, clip.duration);
  clip.audio.fadeOut = Math.min(clip.audio.fadeOut, clip.duration - Math.min(clip.audio.fadeIn, clip.duration));
}

/** A piece of a camera move goes on just as fast when its first and its last frame come this many frames later. */
function shiftMove({ motionLoop, duration, front }: Clip, first: number, last: number): void {
  if (!motionLoop?.part || front) return;
  const { from, to, seconds } = motionLoop.part;
  const step = (to - from) / Math.max(1, duration - 1);
  motionLoop.part = { from: from + first * step, to: to + last * step, seconds };
}

/** Moves the left edge by `delta` frames (positive trims, negative extends). The right edge stays put. */
export function trimHead(clip: Clip, delta: number, fps: number): void {
  if (!delta) return;
  const oldDuration = clip.duration;
  const duration = oldDuration - delta;
  if (!clip.reversed) clip.sourceIn = Math.max(0, clip.sourceIn + consumed(clip, delta, fps));
  if (clip.ramp?.length) clip.ramp = sliceRamp(clip.ramp, delta / oldDuration, 1);
  shiftMove(clip, delta, 0);
  clip.start += delta;
  clip.duration = duration;
  rebase(clip, delta, fps);
  fitExtras(clip);
}

/** Moves the right edge by `delta` frames (positive extends, negative trims). */
export function trimTail(clip: Clip, delta: number, fps: number): void {
  if (!delta) return;
  const oldDuration = clip.duration;
  const duration = oldDuration + delta;
  if (clip.reversed) clip.sourceIn = Math.max(0, clip.sourceIn + sourceSpan(clip, fps) - consumed(clip, duration, fps));
  if (clip.ramp?.length) clip.ramp = sliceRamp(clip.ramp, 0, duration / oldDuration);
  shiftMove(clip, 0, delta);
  clip.duration = duration;
  fitExtras(clip);
}

/** Moves both edges, the left one like `trimHead` and the right one like `trimTail`. Words of a caption that nobody says go along with its length. */
export function trimEdges(clip: Clip, head: number, tail: number, fps: number): void {
  const typed = clip.caption && fillsCaption(clip.caption.words, clip.duration / exactFps(fps));
  trimHead(clip, head, fps);
  trimTail(clip, tail, fps);
  if (typed) clip.caption!.words = fillCaption(clip.caption!.words, clip.duration / exactFps(fps));
}

/** What an edit has cut: the links of the right-hand parts, with those that they had. An edit makes all of its ids with one function. */
const cuts = new WeakMap<() => string, { edit: string; was: Map<string, string> }>();

/**
 * When picture and sound are cut at the same frame, the two right halves must stay paired with each other and not with
 * the left ones. Deriving the new link from the cut gives both the same id without the tracks knowing about each other.
 * Cut there once more after the first cut has moved, they get another one.
 */
function linkAfterCut(linkId: string, frame: number, newId: () => string): string {
  const { edit, was } = cuts.get(newId) ?? { edit: newId(), was: new Map<string, string>() };
  cuts.set(newId, { edit, was });
  let hash = 2166136261;
  for (const ch of `${linkId}@${frame}${edit}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  const link = `lnk_${(hash >>> 0).toString(36).padStart(7, '0')}`;
  was.set(link, linkId);
  return link;
}

/** The link that a clip had before an edit cut it off another one. */
export function linkBefore({ linkId }: Pick<Clip, 'linkId'>, newId: () => string): string | undefined {
  const was = cuts.get(newId)?.was;
  let link = linkId;
  while (link && was?.has(link)) link = was.get(link);
  return link;
}

/** Cuts a clip at an absolute frame and returns the new right-hand part, or null when the frame is not inside it. */
export function splitClip(track: Track, clip: Clip, frame: number, fps: number, newId: () => string): Clip | null {
  if (frame <= clip.start || frame >= clipEnd(clip)) return null;
  const at = frame - clip.start;
  // Both pieces go on with one camera move. Begun again in each of them, a slow zoom would jump at the cut.
  if (travels(clip.motionLoop) && !clip.front) clip.motionLoop.part ??= { from: 0, to: 1, seconds: clip.duration / fps };
  const right = clone(clip);
  right.id = newId();
  if (right.linkId) right.linkId = linkAfterCut(right.linkId, frame, newId);
  for (const effect of right.effects) {
    // Effect ids are keyframe paths; a fresh id per copy keeps the two halves independent.
    const old = effect.id;
    effect.id = newId();
    for (const path of Object.keys(right.keyframes)) {
      if (path.startsWith(`effects.${old}.`)) {
        right.keyframes[path.replace(old, effect.id)] = right.keyframes[path]!;
        delete right.keyframes[path];
      }
    }
  }
  const words = clip.caption?.words;
  trimHead(right, at, fps);
  trimTail(clip, at - clip.duration, fps);
  if (words && right.caption) {
    const cut = at / exactFps(fps);
    clip.caption!.words = clone(words).filter((w) => (w.start + w.end) / 2 < cut);
    right.caption.words = right.caption.words.filter((w) => (w.start + w.end) / 2 >= 0);
  }
  delete clip.motionOut;
  delete clip.transitionOut;
  clip.audio.fadeOut = 0;
  delete right.motionIn;
  delete right.transitionIn;
  right.audio.fadeIn = 0;
  track.clips.splice(track.clips.indexOf(clip) + 1, 0, right);
  return right;
}

/** What a clip shows that comes from no file. */
const drawn = ({ text, shape, card, fill }: Clip): string => JSON.stringify([text, shape, card, fill]);

/** Whether a clip begins with exactly what the one before it would go on with, as after a cut at which nothing was taken out. */
export function goesOnWith(before: Clip, after: Clip, fps: number): boolean {
  if (clipEnd(before) !== after.start || before.kind !== after.kind || before.assetId !== after.assetId || before.sequenceId !== after.sequenceId) return false;
  if (!before.assetId && !before.sequenceId) return drawn(before) === drawn(after);
  if (before.kind === 'image') return true;
  if (before.reversed !== after.reversed || before.loop !== after.loop) return false;
  const [first, second] = before.reversed ? [after, before] : [before, after];
  return Math.abs(first.sourceIn + sourceSpan(first, fps) - second.sourceIn) * exactFps(fps) < 1.5;
}

/** Speeds that differ by no more than this share of them are those of two clocks, and nobody hears a difference. */
const SAME_SPEED = 0.002;

/** Whether two clips can be one again: nothing was taken out between them, and the second plays as fast as the first. */
export const canBeOne = (before: Clip, after: Clip, fps: number): boolean => goesOnWith(before, after, fps)
  && (before.ramp?.length && after.ramp?.length ? true : !before.ramp?.length && !after.ramp?.length && Math.abs(before.speed - after.speed) <= SAME_SPEED * before.speed);

/** Makes one clip of two that can be one. Its look, its sound and its movements are those of the first, and it ends like the second. */
export function joinClips(track: Track, left: Clip, right: Clip, fps: number): void {
  const [long, all] = [left.duration, left.duration + right.duration];
  const until = left.reversed ? left.sourceIn + sourceSpan(left, fps) : right.sourceIn + sourceSpan(right, fps);
  if (left.caption && right.caption) {
    const later = long / exactFps(fps);
    left.caption.words = [...left.caption.words, ...right.caption.words.map((w) => ({ ...w, start: w.start + later, end: w.end + later }))];
  }
  if (left.ramp?.length && right.ramp?.length) {
    left.ramp = [...left.ramp.map((p) => ({ t: (p.t * long) / all, speed: p.speed })), ...right.ramp.slice(1).map((p) => ({ t: (long + p.t * right.duration) / all, speed: p.speed }))];
  }
  if (left.reversed) left.sourceIn = right.sourceIn;
  const [move, rest] = [left.motionLoop, right.motionLoop];
  // It is the second piece that knows how far they have come together: a first one of a single frame says nothing about how fast a move is.
  if (move?.part && rest?.part && !left.front && move.id === rest.id && move.part.seconds === rest.part.seconds && rest.part.from >= move.part.to) move.part = { ...move.part, to: rest.part.to };
  else shiftMove(left, 0, right.duration);
  left.duration = all;
  // Over an hour the clocks of two recorders are far enough apart to be seen, though between two cuts they never are.
  if (left.assetId && left.kind !== 'image' && left.speed && !left.ramp?.length && Math.abs(left.sourceIn + sourceSpan(left, fps) - until) * exactFps(fps) > 1) {
    const speed = ((until - left.sourceIn) * exactFps(fps)) / all;
    if (Math.abs(speed - left.speed) <= SAME_SPEED * left.speed) left.speed = speed;
  }
  for (const key of ['motionOut', 'transitionOut'] as const) {
    delete left[key];
    if (right[key]) Object.assign(left, { [key]: right[key] });
  }
  left.audio.fadeOut = right.audio.fadeOut;
  removeClip(track, right.id);
  fitExtras(left);
}

/** Whether a sequence shows another one, directly or in one of the sequences in it. */
export function holdsSequence({ sequences }: Pick<Project, 'sequences'>, seq: Sequence, id: string, seen = new Set<string>()): boolean {
  if (seen.has(seq.id)) return false;
  seen.add(seq.id);
  return allClips(seq).some(({ clip: { sequenceId } }) => {
    const inner = sequenceId && sequences[sequenceId];
    return !!inner && (sequenceId === id || holdsSequence({ sequences }, inner, id, seen));
  });
}

export function removeClip(track: Track, clipId: string): void {
  const index = track.clips.findIndex((c) => c.id === clipId);
  if (index >= 0) track.clips.splice(index, 1);
}

/** The first clip that ends after a frame. Clips on a track are in order and never overlap. */
function firstAfter(track: Track, frame: number): number {
  let lo = 0;
  let hi = track.clips.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (clipEnd(track.clips[mid]!) <= frame) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Takes the words out of a caption that are said in a range. What somebody wrote stays whole: its words have no real times. */
function dropWords(clip: Clip, start: number, end: number, fps: number): void {
  const { words } = clip.caption!;
  if (!words.some((w) => w.ref)) return;
  const rate = exactFps(fps);
  clip.caption!.words = words.filter((w) => {
    const middle = clip.start + ((w.start + w.end) / 2) * rate;
    return middle < start || middle >= end;
  });
}

/** Frames. A clip that lasts no longer than this says nothing on its own. It is a leftover of cutting and would only flash by. */
export const SCRAP = 2;

/**
 * Empties a range on one track, trimming or splitting whatever crosses it. This is what "overwrite" means. `keep` names clips that are on their way
 * to a new place and may lie over others for now; without them only the clips inside the range are looked at, because an hour of captions has thousands.
 */
export function clearRange(track: Track, start: number, end: number, fps: number, newId: () => string, keep?: ReadonlySet<string>): void {
  if (end <= start) return;
  const touched: Clip[] = [];
  if (keep) touched.push(...track.clips);
  else for (let i = firstAfter(track, start); i < track.clips.length && track.clips[i]!.start < end; i++) touched.push(track.clips[i]!);
  for (const clip of touched) {
    if (keep?.has(clip.id) || clipEnd(clip) <= start || clip.start >= end) continue;
    if (clip.start >= start && clipEnd(clip) <= end) {
      removeClip(track, clip.id);
      continue;
    }
    if (clip.caption) dropWords(clip, start, end, fps);
    let right: Clip | null = null;
    if (clip.start < start && clipEnd(clip) > end) {
      right = splitClip(track, clip, end, fps, newId)!;
      trimTail(clip, start - clipEnd(clip), fps);
      delete right.transitionIn;
    } else if (clip.start < start) trimEdges(clip, 0, start - clipEnd(clip), fps);
    else trimEdges(clip, end - clip.start, 0, fps);
    for (const part of [clip, right]) {
      if (!part?.caption) continue;
      if (part.caption.words.length) part.name = wordsText(part.caption.words);
      else removeClip(track, part.id);
    }
  }
  if (keep) sortTrack(track);
}

/** Opens a gap: everything at or after `at` moves right, and clips crossing `at` are split. */
export function openGap(tracks: Track[], at: number, length: number, fps: number, newId: () => string): void {
  for (const track of tracks) {
    const crossing = clipAt(track, at);
    if (crossing && crossing.start < at) splitClip(track, crossing, at, fps, newId);
    for (const clip of track.clips) if (clip.start >= at) clip.start += length;
  }
}

/**
 * Pulls clips that start at or after `from` left by `length`. On a track where that would collide, it moves only as
 * far as the free space allows. Returns the tracks that could not close fully.
 */
export function closeGap(tracks: Track[], from: number, length: number): Track[] {
  const blocked: Track[] = [];
  for (const track of tracks) {
    const index = track.clips.findIndex((c) => c.start >= from);
    if (index < 0) continue;
    const previousEnd = index > 0 ? clipEnd(track.clips[index - 1]!) : 0;
    const room = track.clips[index]!.start - previousEnd;
    const shift = Math.min(length, room);
    if (shift < length) blocked.push(track);
    for (let i = index; i < track.clips.length; i++) track.clips[i]!.start -= shift;
  }
  return blocked;
}

/** A sound that goes round has no moment that could be missed, so it gets shorter in one piece and nobody hears the cuts. Unless its level is animated. */
const isOnePiece = (clip: Clip): boolean => clip.loop !== undefined && !Object.values(clip.keyframes).some((keys) => keys.length);

/** Cuts time ranges out of the given tracks and closes up behind them ("extract"). The ranges are in order and apart from each other. */
export function extractRanges(tracks: Track[], ranges: readonly (readonly [start: number, end: number])[], fps: number, newId: () => string): void {
  /** Where a frame is once everything before it has closed up. */
  const closed = (frame: number) => frame - ranges.reduce((sum, [start, end]) => sum + Math.max(0, Math.min(end, frame) - Math.min(start, frame)), 0);
  for (const track of tracks) {
    const whole = track.clips.filter(isOnePiece);
    if (whole.length) track.clips = track.clips.filter((c) => !isOnePiece(c));
    for (const [start, end] of ranges) clearRange(track, start, end, fps, newId);
    let passed = 0;
    let removed = 0;
    for (const clip of track.clips) {
      for (; passed < ranges.length && ranges[passed]![1] <= clip.start; passed++) removed += ranges[passed]![1] - ranges[passed]![0];
      if (removed) clip.start -= removed;
    }
    for (const clip of whole) {
      const start = closed(clip.start);
      Object.assign(clip, { start, duration: closed(clipEnd(clip)) - start });
      if (!clip.duration) continue;
      fitExtras(clip);
      insertClip(track, clip);
    }
  }
}

export function insertClip(track: Track, clip: Clip): void {
  track.clips.push(clip);
  sortTrack(track);
}

/** Clips that must travel with these ones because they are linked (picture and detached sound) or grouped. */
export function withPartners(seq: Sequence, ids: Iterable<string>, groups = true): Set<string> {
  const out = new Set(ids);
  const links = new Set<string>();
  const groupIds = new Set<string>();
  for (const { clip } of allClips(seq)) {
    if (!out.has(clip.id)) continue;
    if (clip.linkId) links.add(clip.linkId);
    if (groups && clip.groupId) groupIds.add(clip.groupId);
  }
  if (links.size || groupIds.size) {
    for (const { clip } of allClips(seq)) {
      if ((clip.linkId && links.has(clip.linkId)) || (clip.groupId && groupIds.has(clip.groupId))) out.add(clip.id);
    }
  }
  return out;
}

/** A link or a group that has only one clip left ties it to nothing. `among` are the ones to look at, else all that these clips have. */
export function untie(clips: readonly Clip[], among: Iterable<string | undefined> = clips.flatMap((c) => [c.linkId, c.groupId])): void {
  for (const id of new Set(among)) {
    const [clip, more] = id ? clips.filter((c) => c.linkId === id || c.groupId === id) : [];
    if (!clip || more) continue;
    if (clip.linkId === id) delete clip.linkId;
    else delete clip.groupId;
  }
}

/** Best existing track for a new clip: right role and free, then any free track of that kind above `main`. */
export function freeTrack(seq: Sequence, kind: Track['kind'], start: number, end: number, role?: TrackRole, aiOnly = false, fits: (track: Track) => boolean = () => true): Track | undefined {
  const usable = seq.tracks.filter((t) => t.kind === kind && !t.locked && !(aiOnly && t.aiLocked) && isFree(t, start, end) && fits(t));
  if (role) return usable.find((t) => t.role === role) ?? usable.find((t) => !t.role);
  return usable.find((t) => t.role !== 'captions') ?? usable[0];
}

// ---------------------------------------------------------------------------------------------------------------------
// Transitions at cuts

export interface TransitionWindow {
  /** Null when blending from or to nothing. */
  from: Clip | null;
  to: Clip | null;
  transition: NonNullable<Clip['transitionIn']>;
  /** Frames, end exclusive. */
  start: number;
  end: number;
}

/** Every transition on a track with the frames it covers, longest legal length applied. */
export function transitionWindows(track: Track): TransitionWindow[] {
  const out: TransitionWindow[] = [];
  track.clips.forEach((clip, i) => {
    const previous = track.clips[i - 1];
    const next = track.clips[i + 1];
    if (clip.transitionIn) {
      const touching = previous && clipEnd(previous) === clip.start ? previous : null;
      const wanted = clip.transitionIn.duration;
      if (touching) {
        const limit = Math.min(touching.duration, clip.duration);
        const { align } = clip.transitionIn;
        const length = Math.max(1, Math.min(wanted, align === 'center' ? limit * 2 : limit));
        const before = align === 'center' ? Math.floor(length / 2) : align === 'end' ? length : 0;
        out.push({ from: touching, to: clip, transition: clip.transitionIn, start: clip.start - before, end: clip.start - before + length });
      } else {
        out.push({ from: null, to: clip, transition: clip.transitionIn, start: clip.start, end: clip.start + Math.min(wanted, clip.duration) });
      }
    }
    if (clip.transitionOut && !(next && next.start === clipEnd(clip))) {
      const length = Math.min(clip.transitionOut.duration, clip.duration);
      out.push({ from: clip, to: null, transition: clip.transitionOut, start: clipEnd(clip) - length, end: clipEnd(clip) });
    }
  });
  return out;
}

export { makeTransition };

// ---------------------------------------------------------------------------------------------------------------------
// Integrity

/** Returns human-readable problems. Empty means the sequence obeys every timeline rule. Used by tests and on load. */
export function checkSequence(seq: Sequence, project?: Project): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const track of seq.tracks) {
    let end = -1;
    for (const clip of track.clips) {
      const at = `${track.name}/${clip.id}`;
      if (ids.has(clip.id)) problems.push(`${at}: duplicate clip id`);
      ids.add(clip.id);
      if (!Number.isInteger(clip.start) || !Number.isInteger(clip.duration)) problems.push(`${at}: not on a whole frame (${clip.start}, ${clip.duration})`);
      if (clip.start < 0) problems.push(`${at}: starts before zero`);
      if (clip.duration < 1) problems.push(`${at}: shorter than one frame`);
      if (clip.start < end) problems.push(`${at}: overlaps the clip before it`);
      if (!trackAccepts(track, clip)) problems.push(`${at}: ${clip.kind} clip on a ${track.kind} track`);
      if (project && clip.assetId && !project.assets[clip.assetId]) problems.push(`${at}: media ${clip.assetId} is missing`);
      if (project && clip.sequenceId && !project.sequences[clip.sequenceId]) problems.push(`${at}: nested sequence ${clip.sequenceId} is missing`);
      end = clipEnd(clip);
    }
  }
  return problems;
}
