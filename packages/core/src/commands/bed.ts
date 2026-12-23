/** Lays music under a whole video: from the first frame to the last, and as quiet as it has to be beside the voice. */
import { musicBeside } from '../balance';
import { bedOf } from '../bed';
import { usable } from '../built';
import { exactFps } from '../time';
import { findClip, sequenceDuration } from '../timeline';
import type { Asset } from '../types';
import { invoke, type CommandContext } from './define';
import { addClip } from './pile';

/** Seconds of the fade at its end. */
const FADE = 0.8;

/** Up to second `end` of the open timeline, again and again where it is too short. */
export function layMusic(ctx: CommandContext, music: Asset, end: number, voices: readonly Pick<Asset, 'loudness'>[]): void {
  const notes = ctx.notes.length;
  for (let at = 0; at < end - 0.1; at += music.duration) {
    const { clipId } = invoke(ctx, addClip, { assetId: music.id, at, duration: Math.min(music.duration, end - at), role: 'music', mode: 'overwrite' });
    const { clip } = findClip(ctx.seq, clipId)!;
    clip.audio.volume = musicBeside(music, voices);
    if (at + music.duration >= end - 0.1) clip.audio.fadeOut = Math.min(clip.duration, ctx.frames(FADE));
  }
  // Which track it took is nothing to say when a whole video is made.
  ctx.notes.length = notes;
}

/** This music under the open clip, in place of what the app had laid there. Without any, that is only taken away. */
export function changeBed(ctx: CommandContext, music: Asset | undefined): void {
  const { seq, project: { assets } } = ctx;
  const old = new Set(bedOf(seq).map((c) => c.id));
  for (const track of seq.tracks) if (track.clips.some((c) => old.has(c.id))) track.clips = track.clips.filter((c) => !old.has(c.id));
  delete seq.bed;
  if (!usable(music)) return;
  const heard = seq.tracks.filter((t) => t.role === 'main' || t.role === 'voice').flatMap((t) => t.clips.map((c) => c.assetId ?? ''));
  layMusic(ctx, music, sequenceDuration(seq) / exactFps(seq.fps), [...new Set(heard)].flatMap((id) => (assets[id]?.hasAudio ? [assets[id]] : [])));
  seq.bed = music.id;
}
