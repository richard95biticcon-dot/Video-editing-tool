/** Makes room on the timeline for something new, and keeps in one piece what runs on over that place. */
import { hides, roughBox } from '../boxes';
import { openedBy } from '../closed';
import { clipAt, handles, insertClip, openGap, removeClip, trimTail } from '../timeline';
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

/**
 * Opens a gap for something new on the tracks that receive it. Everything later moves along on the others too, unless the main track is kept closed.
 * What lies over the place without moments of its own goes on: cut in two, a title would come in twice, and the music would stop for the new shot.
 */
export function makeRoom(ctx: CommandContext, receiving: readonly Track[], at: number, length: number): void {
  const tracks = openedBy(ctx.seq, receiving, ctx.editableTracks());
  const whole = tracks.flatMap((track) => {
    const clip = receiving.includes(track) ? undefined : clipAt(track, at);
    const more = clip && clip.start < at ? goesOn(ctx, track, clip, length) : null;
    return more === null ? [] : [{ track, clip: clip!, more }];
  });
  for (const { track, clip } of whole) removeClip(track, clip.id);
  openGap(tracks, at, length, ctx.fps, ctx.clipId);
  for (const { track, clip, more } of whole) {
    const later = at - clip.start;
    trimTail(clip, more, ctx.fps);
    // What is keyed to a later moment of the picture still happens with it.
    if (more) for (const [path, keys] of Object.entries(clip.keyframes)) clip.keyframes[path] = keys.map((key) => (key.t >= later ? { ...key, t: key.t + more } : key));
    insertClip(track, clip);
  }
}
