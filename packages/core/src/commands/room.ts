/** Makes room on the timeline for something new, and keeps in one piece what runs on over that place. */
import { hides, roughBox } from '../boxes';
import { belongsTo, mainTrack, openedBy } from '../closed';
import { clipAt, clipEnd, handles, insertClip, openGap, removeClip, trimTail } from '../timeline';
import type { Clip, ClipKind, Track } from '../types';
import type { CommandContext } from './define';

const DRAWN: ReadonlySet<ClipKind> = new Set(['text', 'shape', 'card', 'adjustment']);

/** Frames by which a clip gets longer when something new comes in under it. Null when it is cut in two there, as footage and speech are. */
export function goesOn(ctx: CommandContext, track: Track, clip: Clip, length: number): number | null {
  const { assets } = ctx.project;
  if (track.role === 'music') return Math.min(length, handles(clip, assets[clip.assetId ?? ''], ctx.fps).tail);
  // A short sound belongs to the moment it begins at, a background to all of the scene.
  if (track.role === 'sfx') return clip.loop === undefined ? 0 : length;
  if (track.kind === 'audio' || track.role === 'main' || !(DRAWN.has(clip.kind) || (track.role === 'overlay' && (clip.kind === 'image' || clip.kind === 'solid')))) return null;
  const box = roughBox(ctx.project, ctx.seq, clip);
  // A picture that fills the frame would hide what is new.
  return box && hides(clip, assets) && Math.abs(box.width) >= ctx.seq.width * 0.95 && Math.abs(box.height) >= ctx.seq.height * 0.95 ? null : length;
}

/** So many frames say nothing on their own. They would only flash by. */
const SCRAP = 2;

/** Those that others make room for: what goes into the story, or else the pictures. A sound can begin and end at other moments, and a title lies somewhere over them. */
export function leadersOf<T extends { track: Pick<Track, 'kind' | 'role'> }>(coming: readonly T[]): readonly T[] {
  const story = coming.filter(({ track }) => track.role === 'main');
  const pictures = coming.filter(({ track }) => track.kind === 'video');
  return story.length ? story : pictures.length ? pictures : coming;
}

/** The cut right beside a frame where something is to come in, or else that frame. Nobody means the one or two frames that would be left over there. */
export function cutBeside(receiving: readonly Track[], at: number): number {
  const cuts = receiving.flatMap((t) => t.clips.flatMap((c) => [c.start, clipEnd(c)])).filter((cut) => Math.abs(cut - at) <= SCRAP);
  return cuts.length ? cuts.reduce((best, cut) => (Math.abs(cut - at) < Math.abs(best - at) ? cut : best)) : at;
}

/** Whether what crosses a place belongs to the shots in front of it or behind it, and reaches over it only for a moment. Null when it lies over both. */
function sideOf(clip: Clip, at: number, shots: readonly Clip[], fps: number): 'front' | 'behind' | null {
  const [early, late] = [at - clip.start, clipEnd(clip) - at];
  const [left, right] = [shots.find((s) => s.start < at && clipEnd(s) >= at), shots.find((s) => s.start <= at && clipEnd(s) > at)];
  // What covers most of a short shot is there for that one too.
  const into = (part: number, shot: Clip | undefined, length: number) => !shot || shot.id === clip.id || part * 2 <= length;
  if ((late <= SCRAP || belongsTo(clip, [{ start: clip.start, duration: early }], fps)) && into(late, right, right ? clipEnd(right) - at : 0)) {
    // Behind the last shot, a title over that one ends with it, and one over the whole video goes on.
    return right || (left && clip.start >= left.start - SCRAP) ? 'front' : null;
  }
  return (early <= SCRAP || belongsTo(clip, [{ start: at, duration: late }], fps)) && into(early, left, left ? at - left.start : 0) ? 'behind' : null;
}

/**
 * Opens a gap for something new on the tracks that receive it. Everything later moves along on the others too, unless the main track is kept closed.
 * What lies over the place without moments of its own goes on: cut in two, a title would come in twice, and the music would stop for the new shot.
 * What only just reaches over it stays in one piece with its shots, and a sound with its picture. Only the `cleared` tracks are empty there afterwards.
 */
export function makeRoom(ctx: CommandContext, receiving: readonly Track[], at: number, length: number, cleared = receiving): void {
  const tracks = openedBy(ctx.seq, receiving, ctx.editableTracks());
  const shots = mainTrack(ctx.seq)?.clips ?? [];
  const side = (track: Track, clip: Clip) => (clipEnd(clip) <= at || !tracks.includes(track) ? 'front' : clip.start >= at ? 'behind' : cleared.includes(track) ? null : sideOf(clip, at, shots, ctx.fps));
  const seenWith = (sound: Clip) => ctx.seq.tracks.flatMap((track) => (track.kind === 'video' ? track.clips.filter((c) => c.linkId === sound.linkId).map((c) => side(track, c)) : []));
  const whole = tracks.flatMap((track) => {
    const clip = cleared.includes(track) ? undefined : clipAt(track, at);
    if (!clip || clip.start === at) return [];
    const pictures = track.kind === 'audio' && clip.linkId ? seenWith(clip) : [];
    const mine = track.role === 'music' ? null : !pictures.length ? side(track, clip) : pictures.every((p) => p === pictures[0]) ? pictures[0]! : null;
    const more = mine ? 0 : goesOn(ctx, track, clip, length);
    return more === null ? [] : [{ track, clip, more, by: mine === 'behind' ? length : 0 }];
  });
  for (const { track, clip } of whole) removeClip(track, clip.id);
  openGap(tracks, at, length, ctx.fps, ctx.clipId);
  for (const { track, clip, more, by } of whole) {
    clip.start += by;
    const later = at - clip.start;
    trimTail(clip, more, ctx.fps);
    // What is keyed to a later moment of the picture still happens with it.
    if (more) for (const [path, keys] of Object.entries(clip.keyframes)) clip.keyframes[path] = keys.map((key) => (key.t >= later ? { ...key, t: key.t + more } : key));
    insertClip(track, clip);
  }
}
