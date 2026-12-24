/** What every edit does with a shot of one of several cameras: a clean beginning, its sound beside it, the colour of the camera, and a cut through all that belongs to it. */
import { makeClip } from '../defaults';
import { exactFps } from '../time';
import { clipEnd, insertClip, isFree, splitClip, withPartners, type ClipLocation } from '../timeline';
import type { Asset, Clip, ColorGrade, Sequence, Track, TrackRole } from '../types';
import { clone } from '../util';
import type { CommandContext } from './define';

/** A picture begins with a whole one of its file. Between two of them, rounding would show some twice and others never. */
export function onPicture(clip: Clip, { fps }: Asset): Clip {
  if (clip.kind === 'video' && fps > 0) clip.sourceIn = Math.round(clip.sourceIn * exactFps(fps)) / exactFps(fps);
  return clip;
}

/** Ids of effects are part of keyframe paths, so every copy of a clip gets its own. */
export function ownEffects(ctx: CommandContext, clip: Clip): void {
  for (const effect of clip.effects) {
    const id = ctx.newId('fx');
    for (const path of Object.keys(clip.keyframes).filter((p) => p.startsWith(`effects.${effect.id}.`))) {
      clip.keyframes[path.replace(effect.id, id)] = clip.keyframes[path]!;
      delete clip.keyframes[path];
    }
    effect.id = id;
  }
}

/** A track where all of these fit: the one they come from, another one for the same purpose, or a new one above the last of those. */
export function laneFor(ctx: CommandContext, clips: Clip[], kind: Track['kind'], role: TrackRole, from?: Track): Track {
  const { tracks } = ctx.seq;
  const fits = (t: Track) => t.kind === kind && ctx.canEdit(t) && clips.every((c) => isFree(t, c.start, clipEnd(c)));
  const found = from && fits(from) ? from : tracks.find((t) => t.role === role && fits(t));
  if (found) return found;
  const last = tracks.findLastIndex((t) => t.kind === kind && (t.role === role || (kind === 'video' && t.role === 'main')));
  const track = ctx.newTrack(kind, { role });
  tracks.splice(last < 0 ? tracks.length : last + 1, 0, track);
  return track;
}

/** Cuts a picture and what is linked to it at a frame, so that both halves stay in step. */
export function cutLinked(ctx: CommandContext, { clip, track }: ClipLocation, frame: number): Clip {
  const partners = withPartners(ctx.seq, [clip.id], false);
  const right = splitClip(track, clip, frame, ctx.fps, ctx.clipId)!;
  for (const other of ctx.editableTracks()) {
    const partner = other.clips.find((c) => partners.has(c.id) && c.id !== clip.id && c.start < frame && clipEnd(c) > frame);
    if (partner) splitClip(other, partner, frame, ctx.fps, ctx.clipId);
  }
  return right;
}

/** Puts the sound of a clip on a track of its own, so that the picture can be exchanged. */
export function keepSound(ctx: CommandContext, clip: Clip): void {
  const sound = makeClip('audio', { id: ctx.clipId(), name: clip.name, assetId: clip.assetId!, start: clip.start, duration: clip.duration, sourceIn: clip.sourceIn, speed: clip.speed, reversed: clip.reversed, preservePitch: clip.preservePitch, audio: { ...clip.audio }, origin: ctx.actor, ...(clip.ramp ? { ramp: clone(clip.ramp) } : {}) });
  const volume = clip.keyframes['audio.volume'];
  if (volume) sound.keyframes['audio.volume'] = clone(volume);
  delete clip.keyframes['audio.volume'];
  clip.linkId ??= ctx.newId('lnk');
  sound.linkId = clip.linkId;
  clip.audio.muted = true;
  insertClip(laneFor(ctx, [sound], 'audio', 'voice'), sound);
}

/** The colours that most shots of a recording have on a timeline, apart from one of them. Undefined when there are no others. */
export function usualColor(seq: Sequence, assetId: string, except?: string): ColorGrade | undefined {
  const counted = new Map<string, { color: ColorGrade; shots: number }>();
  for (const track of seq.tracks) {
    if (track.kind !== 'video') continue;
    for (const clip of track.clips) {
      if (clip.assetId !== assetId || clip.id === except) continue;
      const key = JSON.stringify(clip.color);
      counted.set(key, { color: clip.color, shots: (counted.get(key)?.shots ?? 0) + 1 });
    }
  }
  const [most] = [...counted.values()].sort((a, b) => b.shots - a.shots);
  return most && clone(most.color);
}
