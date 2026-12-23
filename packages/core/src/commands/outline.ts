/** A line around somebody in a shot, as on a sticker, while the shot itself stays as it is. */
import { z } from 'zod';
import { copyInFront, cutOutOf } from '../behind';
import { clipEnd, insertClip, isFree } from '../timeline';
import type { Track } from '../types';
import { alternateCommands } from './alternates';
import { command, CommandError, invoke, type CommandContext } from './define';
import { hex } from './schemas';

const keepTake = alternateCommands.find((c) => c.name === 'keep_take') as Extract<(typeof alternateCommands)[number], { name: 'keep_take' }>;

/** The place right above a clip: over what it shows, and under everything that lies over it. */
function rightAbove(ctx: CommandContext, track: Track, start: number, end: number): Track {
  const { tracks } = ctx.seq;
  const at = tracks.indexOf(track) + 1;
  const next = tracks[at];
  if (next?.kind === 'video' && next.role !== 'captions' && !next.hidden && ctx.canEdit(next) && isFree(next, start, end)) return next;
  tracks.splice(at, 0, ctx.newTrack('video', { role: 'broll' }));
  return tracks[at]!;
}

export const outlineCommands = [
  command({
    name: 'line_around', title: 'Line around it', group: 'clip',
    description:
      'Puts a line around the person or the thing that was cut out of a clip, as on a sticker, and keeps the rest of the picture: the cut-out lies over the clip, in step with it, and moves with it. Cut it out first (remove_background). A nice moment for it is a frozen frame. For a cut-out that should stay without its background, give the clip a stroke with set_clip instead.',
    input: z.object({
      clipId: z.string().describe('The clip, whether it shows the whole picture or its cut-out.'), assetId: z.string().optional().describe('What was cut out of it. Not needed when the clip shows that.'),
      color: hex.default('#ffffff'), width: z.number().min(1).max(80).default(14).describe('Pixels at a 1080px short side.'),
    }),
    run(ctx, { clipId, assetId, color, width }) {
      const { clip, track } = ctx.clip(clipId);
      const shown = assetId ?? clip.assetId;
      const asset = shown ? ctx.asset(shown) : undefined;
      const cut = asset && cutOutOf(asset, ctx.project.assets);
      if (!cut) throw new CommandError(`Nothing was cut out of "${clip.name}" yet.`, ctx.actor === 'ai' ? 'Use remove_background for it first.' : 'Choose "Cut out the background" for it first.');
      if (clip.assetId === cut.assetId) invoke(ctx, keepTake, { assetId: cut.of, clipIds: [clipId] });
      const copy = copyInFront(clip, cut, asset, ctx.fps);
      if (!copy) throw new CommandError(`"${asset.name}" was not cut out of what "${clip.name}" shows.`, ctx.actor === 'ai' ? 'Use remove_background for this clip.' : 'Cut out this clip once more.');
      const over = rightAbove(ctx, track, clip.start, clipEnd(clip));
      clip.groupId ??= ctx.newId('grp');
      const line = { ...copy, id: ctx.clipId(), name: `${clip.name} (line)`, groupId: clip.groupId, stroke: { color, width }, origin: ctx.actor };
      insertClip(over, line);
      return ctx.describe(line.id);
    },
  }),
];
