/** Timeline tools: an edge brought to a time, a file fitted into a place, named parts of files, and what receives an edit. */
import { z } from 'zod';
import { mainTrack } from '../closed';
import { numbered } from '../defaults';
import { exactFps } from '../time';
import { clipEnd, handles, trimHead, trimTail, withPartners } from '../timeline';
import type { Clip, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { clipFromAsset, laneFor, putClip, receiver, sourceRange } from './edit';
import { endMusic, storyEnd } from './ending';
import { at, trackRole } from './schemas';

const MIN_SPEED = 0.05;
const MAX_SPEED = 20;

/** The clips that meet at a frame, on one track. */
interface Cut {
  track: Track;
  left: Clip | undefined;
  right: Clip | undefined;
}

const cutAt = (track: Track, frame: number): Cut => ({ track, left: track.clips.find((c) => clipEnd(c) === frame), right: track.clips.find((c) => c.start === frame) });

/** How far a cut can go earlier and later. */
function cutRoom(ctx: CommandContext, { track, left, right }: Cut, frame: number): { back: number; on: number } {
  const room = (clip: Clip) => handles(clip, clip.assetId ? ctx.project.assets[clip.assetId] : undefined, ctx.fps);
  const before = track.clips.findLast((c) => clipEnd(c) <= frame);
  const after = track.clips.find((c) => c.start >= frame);
  return {
    back: Math.min(left ? left.duration - 1 : frame - (before ? clipEnd(before) : 0), right ? room(right).head : Infinity),
    on: Math.min(right ? right.duration - 1 : after ? after.start - frame : Infinity, left ? room(left).tail : Infinity),
  };
}

export const toolCommands = [
  command({
    name: 'extend_edit', title: 'Extend edit', group: 'edit',
    description: 'Brings the nearest edge of a clip to a time. Where two clips meet, the cut between them moves there: one gets longer, the other shorter, and nothing else moves. A free edge is trimmed or extended. Linked sound that is cut at the same place goes along. Use it to put a cut on a beat or on the end of a word.',
    input: z.object({ to: at, clipIds: z.array(z.string()).min(1).optional().describe('Whose edges to look at; without it, every cut of the main track.') }),
    run(ctx, input) {
      const to = ctx.frames(input.to);
      const main = mainTrack(ctx.seq);
      if (!input.clipIds && main) ctx.assertEditable(main);
      const chosen = input.clipIds ? input.clipIds.map((id) => ctx.clip(id).clip) : (main?.clips ?? []);
      if (!chosen.length) throw new CommandError('There is no clip on the main track.', 'Say which clips to extend with clipIds.');
      const edges = chosen.flatMap((clip) => [clip.start, clipEnd(clip)]);
      const cut = edges.reduce((best, edge) => (Math.abs(edge - to) < Math.abs(best - to) ? edge : best));
      if (cut === to) throw new CommandError(`The nearest edge is already at ${ctx.at(to)}.`, 'Choose a time beside the cut.');

      const there = chosen.filter((c) => c.start === cut || clipEnd(c) === cut).map((c) => c.id);
      const tracks = new Set([...withPartners(ctx.seq, there, false)].map((id) => ctx.clip(id)).filter(({ clip }) => clip.start === cut || clipEnd(clip) === cut).map((c) => c.track));
      const cuts = [...tracks].map((track) => cutAt(track, cut));
      const rooms = cuts.map((c) => cutRoom(ctx, c, cut));
      const by = Math.min(...rooms.map((r) => r.on), Math.max(...rooms.map((r) => -r.back), to - cut));
      if (!by) throw new CommandError(`The edge at ${ctx.at(cut)} cannot go ${to > cut ? 'later' : 'earlier'}.`, 'There is no more footage there, or another clip is in the way.');
      if (by !== to - cut) ctx.note(`Stopped at ${ctx.at(cut + by)}, where the footage ends or the next clip begins.`);
      const videoWas = storyEnd(ctx.seq);
      for (const { left, right } of cuts) {
        if (left) trimTail(left, by, ctx.fps);
        if (right) trimHead(right, by, ctx.fps);
      }
      // Where a shot of the main track changed, that is seen to after the edit.
      if ([...tracks].some((t) => t.kind === 'video') && ![...tracks].some((t) => t.id === main?.id) && storyEnd(ctx.seq) !== videoWas) endMusic(ctx, videoWas);
      return { cut: ctx.seconds(cut + by), was: ctx.seconds(cut), clipIds: cuts.flatMap((c) => [c.left?.id, c.right?.id]).filter((id) => id !== undefined) };
    },
  }),

  command({
    name: 'fit_to_fill', title: 'Fit to fill', group: 'edit',
    description: 'Four-point edit: puts a stretch of a file (from, to) into a stretch of the timeline (start, end) and changes its speed so that it fits exactly. It replaces what is there and moves nothing else. Use it to fill a gap, or to swap a shot when all of the new action has to be seen.',
    input: z.object({
      assetId: z.string(),
      from: z.number().min(0).optional().describe('Seconds in the file. The whole file without from and to.'),
      to: z.number().min(0).optional(),
      start: at,
      end: at,
      trackId: z.string().optional(),
      role: trackRole.optional().describe('Which lane to prefer when trackId is not given.'),
      part: z.enum(['both', 'picture', 'sound']).default('both'),
      name: z.string().max(200).optional(),
    }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      const start = ctx.frames(input.start);
      const duration = ctx.frames(input.end) - start;
      if (duration < 1) throw new CommandError('The place on the timeline has no length.', '"end" must be after "start".');
      const range = sourceRange(ctx, asset, input);
      const clip = clipFromAsset(ctx, asset, start, range, input.part);
      if (input.name) clip.name = input.name;
      clip.duration = duration;
      if (clip.kind !== 'image') {
        const slot = duration / exactFps(ctx.fps);
        const speed = range.seconds / slot;
        if (speed < MIN_SPEED || speed > MAX_SPEED) throw new CommandError(`${range.seconds.toFixed(2)}s of footage in ${slot.toFixed(2)}s would play at ${speed > 1 ? Math.round(speed) : speed.toFixed(3)}x speed.`, `Between ${MIN_SPEED}x and ${MAX_SPEED}x is possible. Choose a ${speed > 1 ? 'shorter' : 'longer'} part of the file, or a ${speed > 1 ? 'longer' : 'shorter'} place.`);
        clip.speed = speed;
      }
      putClip(ctx, clip, { role: input.role ?? laneFor(asset) ?? (clip.kind === 'audio' ? 'voice' : 'main'), mode: 'overwrite', ...receiver(ctx, clip, input) });
      return { ...ctx.describe(clip.id), speed: Math.round(clip.speed * 1000) / 1000 };
    },
  }),

  command({
    name: 'save_subclip', title: 'Save subclip', group: 'library',
    description: 'Gives a part of a file a name, so that it is found again: "opens the box", "laughs at the price". Good for sorting a long recording before cutting. Put it on the timeline with add_clip and its from and to. With subclipId it changes one that exists.',
    input: z.object({ assetId: z.string(), subclipId: z.string().optional(), name: z.string().trim().min(1).max(120).optional(), from: z.number().min(0).optional(), to: z.number().min(0).optional() }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      if (!asset.duration || (asset.kind !== 'video' && asset.kind !== 'audio')) throw new CommandError(`"${asset.name}" has no length to take a part of.`, 'Subclips are parts of videos and sounds.');
      const list = asset.subclips ?? [];
      const old = input.subclipId ? list.find((s) => s.id === input.subclipId) : undefined;
      if (input.subclipId && !old) throw new CommandError(`"${asset.name}" has no subclip ${input.subclipId}.`, `Its subclips: ${list.map((s) => `${s.id} (${s.name})`).join(', ') || 'none'}.`);
      const start = Math.min(input.from ?? old?.in ?? 0, asset.duration);
      const end = Math.min(input.to ?? old?.out ?? asset.duration, asset.duration);
      if (end - start < 0.02) throw new CommandError('The subclip would have no length.', `"${asset.name}" is ${asset.duration.toFixed(2)}s long; "to" must be after "from".`);
      const others = list.filter((s) => s !== old);
      const saved = { id: old?.id ?? ctx.newId('sub'), name: input.name ?? old?.name ?? numbered(asset.name.replace(/\.\w{2,4}$/, ''), [asset, ...others]), in: start, out: end };
      asset.subclips = [...others, saved].sort((a, b) => a.in - b.in || a.out - b.out);
      return { subclipId: saved.id, name: saved.name, from: saved.in, to: saved.out };
    },
  }),

  command({
    name: 'remove_subclip', title: 'Remove subclip', group: 'library',
    description: 'Forgets a named part of a file. Clips on the timeline that were made from it stay.',
    input: z.object({ assetId: z.string(), subclipId: z.string() }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      const left = (asset.subclips ?? []).filter((s) => s.id !== input.subclipId);
      if (left.length === (asset.subclips?.length ?? 0)) throw new CommandError(`"${asset.name}" has no subclip ${input.subclipId}.`);
      if (left.length) asset.subclips = left;
      else delete asset.subclips;
      return { left: left.length };
    },
  }),

  command({
    name: 'keep_closed_up', title: 'Main track without gaps', group: 'track',
    description: 'Keeps the main track without gaps, or lets it have them again. While it is on, every edit closes the main track up: clips are put between others, later ones follow, and titles, b-roll and sounds go along with the footage they lie over. Music stays. Good for talking footage and quick assembly; switch it off to leave a gap on purpose.',
    input: z.object({ on: z.boolean() }),
    run(ctx, { on }) {
      const main = mainTrack(ctx.seq);
      if (!main) throw new CommandError('This sequence has no main track.', 'Make a track the main one with set_track and role "main".');
      ctx.assertEditable(main);
      if (on) ctx.seq.closedUp = true;
      else delete ctx.seq.closedUp;
      return { trackId: main.id, on };
    },
  }),

  command({
    name: 'set_target', title: 'Choose receiving track', group: 'track', undoable: false,
    description: 'Chooses the track that receives media added without trackId or role: one for picture and one for sound. The user sees it marked at the track. Usually their choice; name the track in the edit itself instead of changing it.',
    input: z.object({ trackId: z.string(), on: z.boolean().default(true) }),
    run(ctx, input) {
      const track = ctx.track(input.trackId);
      if (track.role === 'captions') throw new CommandError(`"${track.name}" only holds captions.`, 'Choose another track.');
      for (const other of ctx.seq.tracks) if (other.target && other.kind === track.kind) delete other.target;
      if (input.on) track.target = true;
      return { trackId: track.id, on: input.on };
    },
  }),
];
