/** Sound that only fills the quiet: rain, a street, the hum of a room. It lies under shots for as long as they are, however short its file is. */
import { z } from 'zod';
import { backgroundLevel, backgroundsIn, UNMEASURED } from '../ambience';
import { makeClip } from '../defaults';
import { clearRange, clipEnd, fitExtras, momentIn, sourceSpan } from '../timeline';
import type { Asset, Clip } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { clipFromAsset, putClip, sourceRange } from './edit';
import { clipIds } from './schemas';

/** Seconds for which one round of a sound lies over the next. Music has to stay in time instead. */
const blendFor = (asset: Pick<Asset, 'role'> | null | undefined): number => (asset?.role === 'music' ? 0 : 1);
/** Seconds in which a background comes and goes. */
const FADE = 0.3;

const blend = z.number().min(0).max(10).optional();

/** Takes away what goes round there already, because two at once would only be noise. What is left of it on both sides goes over into the new one. */
function makeWay(ctx: CommandContext, { start, duration }: Pick<Clip, 'start' | 'duration'>, fade: number): void {
  const end = start + duration;
  for (const track of ctx.editableTracks()) {
    for (const old of backgroundsIn({ tracks: [track] }, { start, duration })) {
      clearRange(track, Math.max(old.start, start), Math.min(clipEnd(old), end), ctx.fps, ctx.clipId);
      for (const left of track.clips) {
        if (left.loop !== undefined && clipEnd(left) === start) left.audio.fadeOut = fade;
        if (left.loop !== undefined && left.start === end) left.audio.fadeIn = fade;
      }
    }
  }
}

export const ambienceCommands = [
  command({
    name: 'loop_sound', title: 'Loop a sound', group: 'clip',
    description: 'Lets sounds begin again whenever their file is over, so that their clips can be drawn out as long as anybody likes (trim_clip). Made for backgrounds such as rain or a street. For music that should end with the video use fit_music instead. Switched off, a clip that is longer than its file gets shorter.',
    input: z.object({
      clipIds,
      on: z.boolean().default(true),
      blend: blend.describe('Seconds for which the end of one round lies over the beginning of the next, so that nobody hears where it begins again. Left out: 1, and 0 for music, which has to stay in time.'),
    }),
    run(ctx, input) {
      for (const id of input.clipIds) {
        const { clip, track } = ctx.clip(id);
        const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        if (clip.kind !== 'audio') throw new CommandError(`"${clip.name}" is not a sound.`, asset?.hasAudio ? 'Take its sound off first (detach_audio), and let that begin again.' : '');
        if (input.on) {
          clip.loop = input.blend ?? clip.loop ?? (track.role === 'music' ? 0 : blendFor(asset));
          continue;
        }
        if (clip.loop === undefined) continue;
        clip.sourceIn = asset ? momentIn(asset, clip.sourceIn, clip) : 0;
        delete clip.loop;
        const span = sourceSpan(clip, ctx.fps);
        const left = asset ? asset.duration - clip.sourceIn : span;
        if (span <= left + 1e-3) continue;
        clip.duration = Math.max(1, Math.floor((clip.duration * left) / span + 1e-3));
        fitExtras(clip);
        ctx.note(`"${clip.name}" is over after ${ctx.seconds(clip.duration).toFixed(1)} s now, because its file is.`);
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'lay_background', title: 'Background sound', group: 'edit',
    // The copilot has background_sound, which makes the sound first.
    ai: false,
    description: 'Lays a sound quietly under shots, from the beginning of the first to the end of the last one. It begins again whenever its file is over. Others that lie there already make way for it.',
    input: z.object({
      clipIds: clipIds.describe('The shots.'),
      assetId: z.string().optional(),
      making: z.object({ jobId: z.string(), name: z.string() }).optional().describe('Instead of assetId: a sound that does not exist yet.'),
      volume: z.number().min(-60).max(12).optional().describe('dB. Left out, it stays well below a voice.'),
      blend: blend.describe('Seconds for which one round lies over the next. Left out: 1, and 0 for music.'),
    }),
    run(ctx, { assetId = '', making, volume, ...input }) {
      const shots = input.clipIds.map((id) => ctx.clip(id).clip);
      const start = Math.min(...shots.map((c) => c.start));
      const duration = Math.max(...shots.map(clipEnd)) - start;
      const asset = making ? null : ctx.asset(assetId);
      const clip = asset ? clipFromAsset(ctx, asset, start, { ...sourceRange(ctx, asset, {}), seconds: ctx.seconds(duration) }, 'sound')
        : makeClip('audio', { id: ctx.clipId(), name: making!.name, start, duration, pendingJobId: making!.jobId, origin: ctx.actor });
      clip.loop = input.blend ?? blendFor(asset);
      clip.audio.volume = volume ?? (asset ? backgroundLevel(ctx.project, ctx.seq, asset, clip) : UNMEASURED);
      const fade = Math.min(ctx.frames(FADE), duration >> 2);
      clip.audio.fadeIn = clip.audio.fadeOut = fade;
      makeWay(ctx, clip, fade);
      putClip(ctx, clip, { role: 'sfx', mode: 'place' });
      return ctx.describe(clip.id);
    },
  }),
];
