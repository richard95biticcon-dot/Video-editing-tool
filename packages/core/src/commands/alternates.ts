/** Deciding between takes of a shot. Which ones there are is worked out in alternates.ts. */
import { z } from 'zod';
import { alternatesOf, canReplace, goesOnAt, isPictured, joinTakes, takesOf } from '../alternates';
import { wordsOver } from '../sameSound';
import { exactFps } from '../time';
import { allClips, clipEnd, handles, secondsIn, sourceSpan, trimHead, type ClipLocation } from '../timeline';
import type { Asset, Clip } from '../types';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { clipIds } from './schemas';

const replaceMedia = editCommands.find((c) => c.name === 'replace_media') as Extract<(typeof editCommands)[number], { name: 'replace_media' }>;
const trimClip = editCommands.find((c) => c.name === 'trim_clip') as Extract<(typeof editCommands)[number], { name: 'trim_clip' }>;

/** Gives a sound the one of another file, so far after the beginning of the picture as it was. What the file does not have is cut off. */
export function putSound(clip: Clip, take: Asset, from: number, fps: number): void {
  Object.assign(clip, { assetId: take.id, name: take.name, sourceIn: from });
  const pace = sourceSpan(clip, fps) / clip.duration;
  if (from < 0 && pace > 0) {
    trimHead(clip, Math.min(clip.duration - 1, Math.ceil((-from / pace) - 1e-6)), fps);
    clip.sourceIn = Math.max(0, clip.sourceIn);
  }
  const room = secondsIn(take, clip) - clip.sourceIn;
  if (sourceSpan(clip, fps) > room) clip.duration = Math.max(1, Math.floor(clip.duration * (Math.max(0, room) / sourceSpan(clip, fps)) + 1e-6));
}

/** Whether captions over a clip were written down from what is said in a file. */
const isCaptioned = (ctx: CommandContext, clip: Clip, assetId: string): boolean => wordsOver(ctx.seq, clip, ctx.fps).some((w) => w.ref?.startsWith(`${assetId}:`));

/** Gives a clip files to keep beside the one it shows. */
function join(ctx: CommandContext, { clip, track }: ClipLocation, assetIds: readonly string[]): void {
  const files = assetIds.map((id) => ctx.asset(id));
  const odd = files.find((file) => !canReplace(file, track.kind === 'audio'));
  if (odd) throw new CommandError(`"${odd.name}" cannot be a take of "${clip.name}".`, track.kind === 'audio' ? 'Only sounds can take the place of a sound.' : 'Only pictures and videos can take the place of what is seen.');
  joinTakes(clip, files, ctx.project.assets, ctx.fps, ctx.transcripts);
}

/** Exactly these stay with a clip, in this order. The one it shows always does. */
function setTakes(ctx: CommandContext, place: ClipLocation, assetIds: readonly string[]): void {
  join(ctx, place, assetIds);
  const { clip } = place;
  const kept = (clip.takes ?? []).filter((t) => t.assetId === clip.assetId || assetIds.includes(t.assetId)).sort((a, b) => assetIds.indexOf(a.assetId) - assetIds.indexOf(b.assetId));
  if (kept.length > (clip.assetId ? 1 : 0)) clip.takes = kept;
  else delete clip.takes;
}

/** A line that is heard from beginning to end, and not only a part of its file. */
const isWhole = ({ clip, track }: ClipLocation, file: Asset, fps: number): boolean =>
  clip.kind === 'audio' && track.role !== 'music' && clip.loop === undefined && clip.speed > 0 && !clip.ramp?.length && clip.sourceIn < 0.1 && clip.sourceIn + sourceSpan(clip, fps) > file.duration - 0.1;

/** How many frames a clip should have with another take. What the take before was too short for is remembered, and a whole line stays whole. */
function lengthWith(place: ClipLocation, before: Asset | undefined, take: Asset, fps: number): number {
  const { clip } = place;
  if (before && isWhole(place, before, fps)) return Math.floor((take.duration / clip.speed) * exactFps(fps) + 1e-3);
  const short = clip.takes?.find((t) => t.assetId === clip.assetId)?.short;
  return short?.is === clip.duration ? short.was : clip.duration;
}

/** Puts a take into a clip. The sound that was taken off the clip and still belongs to it goes along. */
function putTake(ctx: CommandContext, id: string, take: Asset): void {
  const place = ctx.clip(id);
  const { clip } = place;
  const before = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
  if (before?.id === take.id) return;
  const sounds = allClips(ctx.seq).flatMap(({ clip: c }) => (c.kind === 'audio' && clip.kind !== 'audio' && clip.linkId && c.linkId === clip.linkId && c.assetId === clip.assetId ? [ctx.clip(c.id).clip] : []));
  const length = lengthWith(place, before, take, ctx.fps);
  const began = clip.sourceIn;
  const [was, is] = [before, take].map((file) => clip.takes?.find((t) => t.assetId === file?.id));
  invoke(ctx, replaceMedia, { clipIds: [id], assetId: take.id, from: goesOnAt(clip, take, ctx.project.assets, ctx.fps, ctx.transcripts) });
  if (before && isCaptioned(ctx, clip, before.id)) ctx.note(`The captions there still follow what is said in "${before.name}". Make them again if "${take.name}" says it differently.`);
  delete was?.short;
  // A background stays as far back as it was, however loud its new file is.
  if (clip.loop !== undefined && before?.loudness !== undefined && take.loudness !== undefined) clip.audio.volume = Math.min(12, Math.max(-60, clip.audio.volume + before.loudness - take.loudness));
  // A still has no moments, and a short take may have to begin earlier. The takes after it should not begin earlier for that.
  const at = was && clip.sourceIn - began + was.at;
  if (is && at !== undefined && Math.abs(at - is.at) > 1e-6) is.at = at;
  if (sounds.length && !take.hasAudio) ctx.note(`"${take.name}" has no sound, so the sound of "${before!.name}" stays.`);
  else for (const sound of sounds) putSound(sound, take, clip.sourceIn + sound.sourceIn - began, ctx.fps);

  const room = handles(clip, take, ctx.fps).tail;
  if (length > clip.duration && room > 0) invoke(ctx, trimClip, { clipId: id, endBy: ctx.seconds(Math.min(room, length - clip.duration)) });
  if (is && length > clip.duration && handles(clip, take, ctx.fps).tail < 1) is.short = { was: length, is: clip.duration };
}

export const alternateCommands = [
  command({
    name: 'keep_take', title: 'Keep a take', group: 'edit',
    description: 'Decides between takes of the same shot. Without clipIds the one that is kept becomes the favourite of them in the library. With clipIds it goes into those clips instead, from the same moment on and with its own sound. The take that was there and the others stay with the clip, so that a person can go back to them, see next_take.',
    input: z.object({
      assetId: z.string().describe('The take to keep.'),
      others: z.array(z.string()).max(12).default([]).describe('The takes it was compared with. They stop being favourites, or stay with the clips.'),
      clipIds: clipIds.optional().describe('Clips on the open timeline that show another take now.'),
    }),
    run(ctx, input) {
      const take = ctx.asset(input.assetId);
      if (input.clipIds) {
        for (const id of input.clipIds) {
          join(ctx, ctx.clip(id), [...input.others, take.id]);
          putTake(ctx, id, take);
        }
        return { kept: take.id, clipIds: input.clipIds };
      }
      if (!isPictured(take)) throw new CommandError(`"${take.name}" is neither a picture nor a video.`, 'Takes are compared by what they show.');
      for (const other of input.others.map((id) => ctx.asset(id))) if (other.favorite) other.favorite = false;
      take.favorite = true;
      return { kept: take.id };
    },
  }),

  command({
    name: 'next_take', title: 'Switch take', group: 'edit',
    description: 'Shows the next of the takes that stay with a clip, or the one before it, from the same moment on. After the last comes the first. A clip that has no other takes yet gets those that the library has of its shot. To put in a certain one, use keep_take with clipIds.',
    input: z.object({ clipIds, back: z.boolean().default(false).describe('The one before instead of the next.') }),
    run(ctx, input) {
      const places = input.clipIds.map((id) => ctx.clip(id));
      // Sound that was taken off a picture goes along with it.
      const led = ({ clip }: ClipLocation): boolean => clip.kind === 'audio' && Boolean(clip.linkId) && places.some(({ clip: c }) => c.kind !== 'audio' && c.linkId === clip.linkId && c.assetId === clip.assetId);
      const switched = places.filter((place) => !led(place)).flatMap((place) => {
        const { clip } = place;
        const { assets } = ctx.project;
        const shown = assets[clip.assetId ?? ''];
        if (shown && !takesOf(clip, assets).length) setTakes(ctx, place, [shown, ...alternatesOf(assets, shown)].sort((a, b) => a.createdAt - b.createdAt).map((a) => a.id));
        const takes = takesOf(clip, assets);
        if (!takes.length) return [];
        const now = takes.findIndex((t) => t.assetId === clip.assetId);
        const next = now < 0 ? 0 : (now + (input.back ? takes.length - 1 : 1)) % takes.length;
        const take = assets[takes[next]!.assetId]!;
        putTake(ctx, clip.id, take);
        return [{ clipId: clip.id, assetId: take.id, name: take.name, take: next + 1, of: takes.length }];
      });
      if (!switched.length) throw new CommandError(places.length > 1 ? 'None of these clips has another take.' : `"${places[0]!.clip.name}" has no other take.`, 'Make another version of it, or give it others from the library, in the inspector under Takes.');
      return { switched };
    },
  }),

  command({
    name: 'set_takes', title: 'Takes of a clip', group: 'edit',
    description: 'Decides which versions of its shot or line stay with a clip, beside the one it shows, so that a person can switch between them where they are. Useful after making several versions for one place: put the best one in, and the others here. An empty list leaves only the one it shows. Nothing leaves the library.',
    input: z.object({ clipId: z.string(), assetIds: z.array(z.string()).max(24).describe('All of them, in the order in which they are switched through.') }),
    run(ctx, input) {
      const place = ctx.clip(input.clipId);
      setTakes(ctx, place, input.assetIds);
      return { clipId: input.clipId, takes: takesOf(place.clip, ctx.project.assets).map((t) => t.assetId) };
    },
  }),

  command({
    name: 'join_takes', title: 'Another take is ready', group: 'edit', ai: false, undoable: false,
    description: 'Gives a clip versions that were made for it, beside the one it shows. A fact and not an edit: taking the switch to a new version back does not lose the version.',
    input: z.object({ clipId: z.string(), assetIds: z.array(z.string()).min(1).max(24) }),
    run(ctx, input) {
      join(ctx, ctx.clip(input.clipId), input.assetIds);
      return { clipId: input.clipId };
    },
  }),
];
