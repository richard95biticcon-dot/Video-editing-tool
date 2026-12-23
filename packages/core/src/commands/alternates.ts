/** Deciding between takes of a shot. Which ones there are is worked out in alternates.ts. */
import { z } from 'zod';
import { goesOnAt, isPictured } from '../alternates';
import { allClips, clipEnd, secondsIn, sourceSpan, trimHead } from '../timeline';
import type { Asset, Clip } from '../types';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { clipIds } from './schemas';

const replaceMedia = editCommands.find((c) => c.name === 'replace_media') as Extract<(typeof editCommands)[number], { name: 'replace_media' }>;

/** Gives a sound the one of another file, so far after the beginning of the picture as it was. What the file does not have is cut off. */
function putSound(clip: Clip, take: Asset, from: number, fps: number): void {
  Object.assign(clip, { assetId: take.id, name: take.name, sourceIn: from });
  const pace = sourceSpan(clip, fps) / clip.duration;
  if (from < 0 && pace > 0) {
    trimHead(clip, Math.min(clip.duration - 1, Math.ceil((-from / pace) - 1e-6)), fps);
    clip.sourceIn = Math.max(0, clip.sourceIn);
  }
  const room = secondsIn(take) - clip.sourceIn;
  if (sourceSpan(clip, fps) > room) clip.duration = Math.max(1, Math.floor(clip.duration * (Math.max(0, room) / sourceSpan(clip, fps)) + 1e-6));
}

/** Whether captions over a clip were written down from what is said in a file. */
const isCaptioned = (ctx: CommandContext, clip: Clip, assetId: string): boolean =>
  allClips(ctx.seq).some(({ clip: c }) => c.start < clipEnd(clip) && clipEnd(c) > clip.start && c.caption?.words.some((w) => w.ref?.startsWith(`${assetId}:`)));

/** Puts a take into a clip. The sound that was taken off the clip and still belongs to it goes along. */
function putTake(ctx: CommandContext, id: string, take: Asset): void {
  const { clip } = ctx.clip(id);
  const before = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
  if (before?.id === take.id) return;
  if (before && isCaptioned(ctx, clip, before.id)) ctx.note(`The captions there still follow what is said in "${before.name}". Make them again if "${take.name}" says it differently.`);
  const sounds = allClips(ctx.seq).flatMap(({ clip: c }) => (c.kind === 'audio' && clip.linkId && c.linkId === clip.linkId && c.assetId === clip.assetId ? [ctx.clip(c.id).clip] : []));
  const began = clip.sourceIn;
  invoke(ctx, replaceMedia, { clipIds: [id], assetId: take.id, from: goesOnAt(clip, before, take, ctx.fps, ctx.transcripts) });
  if (!sounds.length) return;
  if (!take.hasAudio) return ctx.note(`"${take.name}" has no sound, so the sound of "${before!.name}" stays.`);
  for (const sound of sounds) putSound(sound, take, clip.sourceIn + sound.sourceIn - began, ctx.fps);
}

export const alternateCommands = [
  command({
    name: 'keep_take', title: 'Keep a take', group: 'edit',
    description: 'Decides between takes of the same shot, pictures or videos. Without clipIds the one that is kept becomes the favourite of them in the library. With clipIds it goes into those clips instead, from the same moment on and with its own sound, and replaces the take that is there. The other takes stay in the library.',
    input: z.object({
      assetId: z.string().describe('The take to keep.'),
      others: z.array(z.string()).max(12).default([]).describe('The takes it was compared with. They stop being favourites.'),
      clipIds: clipIds.optional().describe('Clips on the open timeline that show another take now.'),
    }),
    run(ctx, input) {
      const take = ctx.asset(input.assetId);
      if (!isPictured(take)) throw new CommandError(`"${take.name}" is neither a picture nor a video.`, 'Takes are compared by what they show.');
      if (input.clipIds) {
        for (const id of input.clipIds) putTake(ctx, id, take);
        return { kept: take.id, clipIds: input.clipIds };
      }
      for (const other of input.others.map((id) => ctx.asset(id))) if (other.favorite) other.favorite = false;
      take.favorite = true;
      return { kept: take.id };
    },
  }),
];
