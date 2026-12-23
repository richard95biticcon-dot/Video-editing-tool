/** A recording that was taken apart: its voice, music and effects go under a clip in place of the sound they were made from. */
import { z } from 'zod';
import { joinTakes, lineUp, soundsOf } from '../alternates';
import { makeClip } from '../defaults';
import { carryWords, wordsOver } from '../sameSound';
import { clipEnd, insertClip, isFree, removeClip, sourceSpan } from '../timeline';
import type { Asset, AssetRole, Clip, Track, TrackRole } from '../types';
import { clone } from '../util';
import { putSound } from './alternates';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands, putClip } from './edit';

const detachAudio = editCommands.find((c) => c.name === 'detach_audio') as Extract<(typeof editCommands)[number], { name: 'detach_audio' }>;

const LANES: Partial<Record<AssetRole, TrackRole>> = { voiceover: 'voice', music: 'music', sfx: 'sfx' };
const laneOf = ({ role }: Asset): TrackRole => LANES[role ?? 'sfx'] ?? 'sfx';
const isPart = (asset: Asset | undefined): boolean => asset?.ai?.capability === 'split-sound';

/**
 * Music that was heard all along already has its place under the voice: on a track that goes down for every word it would be gone. What comes out of a
 * song goes down together with it.
 */
function musicLane(ctx: CommandContext, clip: Clip, beside: Track): Track {
  const { tracks } = ctx.seq;
  const goesDown = beside.role === 'music' && beside.duck.enabled;
  const there = tracks.find((t) => t.kind === 'audio' && t.role === 'music' && t.duck.enabled === goesDown && ctx.canEdit(t) && isFree(t, clip.start, clipEnd(clip)));
  if (there) return there;
  const track = ctx.newTrack('audio', { role: 'music' });
  track.duck = goesDown ? clone(beside.duck) : { ...track.duck, enabled: false };
  const last = tracks.findLastIndex((t) => t.role === 'music');
  tracks.splice(last < 0 ? tracks.length : last + 1, 0, track);
  return track;
}

/** Plays a part from the same moment on and as loud as the sound it comes from, without what was done to that for the sake of the voice. */
function lay(ctx: CommandContext, sound: Clip, beside: Track, part: Asset): Clip {
  const { volume, pan, channels, fadeIn, fadeOut } = sound.audio;
  const moved = Object.fromEntries((['audio.volume', 'audio.pan'] as const).flatMap((key) => (sound.keyframes[key] ? [[key, clone(sound.keyframes[key])]] : [])));
  const clip = makeClip('audio', {
    id: ctx.clipId(), start: sound.start, duration: sound.duration, assetId: sound.assetId!, sourceIn: sound.sourceIn, speed: sound.speed, reversed: sound.reversed, preservePitch: sound.preservePitch,
    enabled: sound.enabled, linkId: sound.linkId!, ...(sound.groupId && { groupId: sound.groupId }), ...(sound.ramp && { ramp: clone(sound.ramp) }), keyframes: moved, origin: ctx.actor,
  });
  Object.assign(clip.audio, { volume, pan, channels, fadeIn, fadeOut });
  putSound(clip, part, lineUp(sound, part, ctx.project.assets, ctx.fps), ctx.fps);
  // Singing belongs to its song, and is nothing that anybody says over it.
  const lane = beside.role === 'music' ? 'music' : laneOf(part);
  if (lane === 'music') insertClip(musicLane(ctx, clip, beside), clip);
  else putClip(ctx, clip, { role: lane, mode: 'place' });
  return clip;
}

/** Whether a part has anything of what a sound plays. It may have been made from another stretch of the recording. */
function covers(ctx: CommandContext, sound: Clip, part: Asset): boolean {
  const from = lineUp(sound, part, ctx.project.assets, ctx.fps, ctx.transcripts);
  return from < part.duration && from + sourceSpan(sound, ctx.fps) > 0;
}

/** One part takes the place of the sound and keeps that as another take. With the voice go the captions and the covered words. */
function takeOver(ctx: CommandContext, sound: Clip, part: Asset): void {
  const before = ctx.asset(sound.assetId!);
  joinTakes(sound, [part], ctx.project.assets, ctx.fps, ctx.transcripts);
  putSound(sound, part, lineUp(sound, part, ctx.project.assets, ctx.fps, ctx.transcripts), ctx.fps);
  const inOther = carryWords(ctx.project, ctx.transcripts, before, part);
  if (inOther) for (const word of wordsOver(ctx.seq, sound, ctx.fps)) if (word.ref) word.ref = inOther(word.ref) ?? word.ref;
}

export const partCommands = [
  command({
    name: 'lay_parts', title: 'Voice, music and effects', group: 'edit',
    description:
      'Puts the parts of a recording that was taken apart (split-sound: its voice, music and effects) under a clip in place of its own sound, each on its own track and in step with the picture. Together they sound as before; from then on each can be turned down, muted, cut or replaced by itself. The original sound is kept: it is another take of the voice (of the music, when it lay on a music track), or it is muted when no part takes its place. Parts that were there from an earlier try are taken out.',
    input: z.object({ clipId: z.string().describe('The clip whose sound was taken apart: the video, or its sound on a track of its own.'), assetIds: z.array(z.string()).min(1).max(12).describe('The parts, as the split returned them.') }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      const parts = input.assetIds.map((id) => ctx.asset(id));
      const silent = parts.find((part) => part.kind !== 'audio');
      if (silent) throw new CommandError(`"${silent.name}" is not a sound.`);
      const { assets } = ctx.project;
      if (clip.kind !== 'audio' && !(clip.kind === 'video' && assets[clip.assetId ?? '']?.hasAudio)) throw new CommandError(`"${clip.name}" has no sound that could be taken apart.`);

      const beside = soundsOf(ctx.seq, assets, clip);
      const partFor = (role: TrackRole | undefined) => parts.find((part) => laneOf(part) === role);
      // What was taken off the picture before goes on being its sound.
      const own = clip.kind === 'audio' ? clip : (beside.find(({ track }) => track.role === 'voice') ?? beside[0])?.clip;
      const { clip: sound, track } = ctx.clip(own?.id ?? (partFor('voice') ? invoke(ctx, detachAudio, { clipId: clip.id }).clipId : clip.id));
      const heir = sound.kind === 'audio' ? (partFor(track.role) ?? partFor('voice')) : undefined;
      const other = parts.find((part) => !covers(ctx, sound, part));
      if (other) throw new CommandError(`"${other.name}" has nothing of the seconds that "${clip.name}" plays.`, 'It was made from another part of the recording, or came back shorter than what was sent. Split the sound of this clip, or of the whole file.');
      for (const { clip: old } of beside) if (old.id !== sound.id && isPart(assets[old.assetId!])) removeClip(ctx.clip(old.id).track, old.id);

      sound.linkId ??= clip.linkId ??= ctx.newId('lnk');
      const laid = parts.filter((part) => part !== heir).map((part) => ({ part, id: lay(ctx, sound, track, part).id }));
      if (heir) takeOver(ctx, sound, heir);
      else sound.audio.muted = true;
      const clips = [...(heir ? [{ part: heir, id: sound.id }] : []), ...laid];
      return { clipIds: clips.map(({ id }) => id), parts: clips.map(({ part, id }) => ({ clipId: id, assetId: part.id, name: part.name, track: ctx.clip(id).track.name })) };
    },
  }),
];
