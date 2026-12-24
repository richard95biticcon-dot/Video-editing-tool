/** What every edit does with a shot of one of several cameras: a clean beginning, its sound beside it, the colour of the camera, and a cut through all that belongs to it. */
import { isBalanced, markBalanced, turnBy } from '../balance';
import { gainOf } from '../buses';
import { makeClip, makeTrack, numbered } from '../defaults';
import { mayTalk } from '../sounds';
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

const soundsLike = (a: Track, b: Track): boolean => a.kind === b.kind && a.role === b.role && a.bus === b.bus && a.volume === b.volume && a.pan === b.pan && a.muted === b.muted && a.solo === b.solo;

/** A track on which a sound is heard as on its own one, and that is free for it: one that there is already, or a new one right behind. */
export function laneLike(ctx: CommandContext, { tracks }: Sequence, home: Track, free: (track: Track) => boolean): Track {
  const other = tracks.find((t) => t.id !== home.id && soundsLike(t, home) && ctx.canEdit(t) && free(t));
  if (other) return other;
  const { volume, pan, muted, solo, duck, height, role, bus } = home;
  const track = makeTrack(home.kind, { id: ctx.newId('trk'), volume, pan, muted, solo, duck: clone(duck), height, ...(role && { role }), ...(bus && { bus }) });
  track.name = numbered(track.name, tracks);
  tracks.splice(tracks.findIndex((t) => t.id === home.id) + 1, 0, track);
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

/**
 * Puts the sound of a shot on a track of its own, so that the picture can be exchanged or moved alone. It is heard there as it was: as loud, on the same
 * side, and not at all when the shot was switched off or its track silent. The street behind a shot goes to the effects, not to the voices.
 */
export function keepSound(ctx: CommandContext, clip: Clip, linked = true): Clip {
  const { project: { assets }, seq } = ctx;
  const { track: from } = ctx.clip(clip.id);
  const sound = makeClip('audio', {
    id: ctx.clipId(), name: clip.name, assetId: clip.assetId!, start: clip.start, duration: clip.duration, sourceIn: clip.sourceIn, speed: clip.speed,
    reversed: clip.reversed, preservePitch: clip.preservePitch, enabled: clip.enabled, audio: { ...clone(clip.audio), muted: from.muted }, origin: ctx.actor, ...(clip.ramp ? { ramp: clone(clip.ramp) } : {}),
  });
  for (const path of Object.keys(clip.keyframes).filter((p) => p.startsWith('audio.'))) {
    sound.keyframes[path] = clone(clip.keyframes[path]!);
    delete clip.keyframes[path];
  }
  clip.audio.muted = true;
  // Whatever the picture is linked to already stays with it.
  if (linked) sound.linkId = clip.linkId ??= ctx.newId('lnk');
  const lane = laneFor(ctx, [sound], 'audio', mayTalk(assets[clip.assetId!]!) ? 'voice' : 'sfx');
  insertClip(lane, sound);
  const [louder, balanced] = [gainOf(seq, from, assets) - gainOf(seq, lane, assets), isBalanced(assets, sound)];
  if (Number.isFinite(louder)) turnBy(sound, louder);
  else if (louder < 0) sound.audio.muted = true;
  if (balanced) markBalanced(assets, sound);
  const aside = from.pan - lane.pan;
  const to = (pan: number) => Math.max(-1, Math.min(1, pan + aside));
  sound.audio.pan = to(sound.audio.pan);
  for (const key of sound.keyframes['audio.pan'] ?? []) key.v = to(key.v);
  return sound;
}

/** The colours that most shots of a recording have on a timeline now, apart from one of them. Undefined when there are no others. */
export function usualColors(seq: Sequence): (assetId: string, except?: Clip) => ColorGrade | undefined {
  const known = new Map<string, Map<string, { color: ColorGrade; shots: Set<string> }>>();
  const count = (assetId: string) => {
    const counted = new Map<string, { color: ColorGrade; shots: Set<string> }>();
    for (const clip of seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips.filter((c) => c.assetId === assetId) : []))) {
      const key = JSON.stringify(clip.color);
      const alike = counted.get(key) ?? { color: clone(clip.color), shots: new Set<string>() };
      counted.set(key, alike);
      alike.shots.add(clip.id);
    }
    known.set(assetId, counted);
    return counted;
  };
  return (assetId, except) => {
    const others = [...(known.get(assetId) ?? count(assetId)).values()].map(({ color, shots }) => ({ color, shots: shots.size - Number(!!except && shots.has(except.id)) }));
    const [most] = others.filter(({ shots }) => shots).sort((a, b) => b.shots - a.shots);
    return most && clone(most.color);
  };
}
