/** Timeline tools: footage in another length, an edge brought to a time, a file fitted into a place, named parts of files, and what receives an edit. */
import { z } from 'zod';
import { mainTrack, rippleFor } from '../closed';
import { numbered } from '../defaults';
import { exactFps } from '../time';
import { clipEnd, closeGap, fitExtras, handles, sortTrack, sourceSpan, trimHead, trimTail, withPartners, type ClipLocation } from '../timeline';
import type { Clip, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { clipFromAsset, laneFor, putClip, receiver, sourceRange } from './edit';
import { at, ripple, trackRole } from './schemas';

const MIN_SPEED = 0.05;
const MAX_SPEED = 20;

const speedsOf = (clip: Clip): number[] => (clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence' ? (clip.ramp?.length ? clip.ramp.map((p) => p.speed) : [clip.speed]).filter(Boolean) : []);

/** Shows exactly the same material over other frames: speed and animation stretch with the clip. */
function stretch(clip: Clip, start: number, duration: number, fps: number): void {
  const by = duration / clip.duration;
  if (speedsOf(clip).length) {
    if (clip.ramp?.length) clip.ramp = clip.ramp.map((p) => ({ ...p, speed: p.speed / by }));
    else clip.speed = (sourceSpan(clip, fps) * exactFps(fps)) / duration;
  }
  for (const [path, keys] of Object.entries(clip.keyframes)) {
    const moved = keys.map((key) => ({ ...key, t: Math.round(key.t * by) }));
    // Squeezed together, two keys can land on one frame. The later one says where the movement ends.
    clip.keyframes[path] = moved.filter((key, i) => moved[i + 1]?.t !== key.t);
  }
  clip.start = start;
  clip.duration = duration;
  fitExtras(clip);
}

/** How much longer (above 1) or shorter the clips may get around a fixed frame before one meets its neighbour, a speed limit or nothing. */
function stretchRoom(clips: readonly ClipLocation[], anchor: number, free: boolean): { least: number; most: number } {
  const own = new Set(clips.map((c) => c.clip.id));
  let least = Math.max(...clips.map((c) => 1 / c.clip.duration));
  let most = Infinity;
  for (const { clip, track, index } of clips) {
    for (const speed of speedsOf(clip)) {
      least = Math.max(least, speed / MAX_SPEED);
      most = Math.min(most, speed / MIN_SPEED);
    }
    const before = track.clips.slice(0, index).findLast((c) => !own.has(c.id));
    if (clip.start < anchor) most = Math.min(most, (anchor - (before ? clipEnd(before) : 0)) / (anchor - clip.start));
    const after = free ? undefined : track.clips.slice(index + 1).find((c) => !own.has(c.id));
    if (after && clipEnd(clip) > anchor) most = Math.min(most, (after.start - anchor) / (clipEnd(clip) - anchor));
  }
  return { least, most };
}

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
    name: 'stretch_clip', title: 'Rate stretch', group: 'edit',
    description: 'Shows the same footage in another length: moves one edge (start or end, timeline seconds) or sets the length (seconds), and the speed changes to match. Linked sound goes along. Use it to make a shot last exactly as long as a spoken line or a beat. To show more or less of the footage use trim_clip, for a given speed or a ramp set_speed.',
    input: z.object({
      clipId: z.string(),
      start: at.optional().describe('New left edge; the right one stays.'),
      end: at.optional().describe('New right edge; the left one stays.'),
      seconds: z.number().min(0.03).optional().describe('New length; the left edge stays.'),
      ripple: ripple.default('none'),
    }),
    run(ctx, input) {
      if ([input.start, input.end, input.seconds].filter((v) => v !== undefined).length !== 1) throw new CommandError('Say how long the clip should be in one way.', 'Give start, end or seconds.');
      const { clip } = ctx.clip(input.clipId);
      if (clip.kind === 'caption') throw new CommandError('A caption lasts as long as its words are spoken.', 'Change its length with trim_clip.');
      const clips = [...withPartners(ctx.seq, [input.clipId], false)].map((id) => ctx.clip(id));
      const mode = rippleFor(ctx.seq, clips.map((c) => c.track), input.ripple);
      const oldEnd = clipEnd(clip);
      const wanted = input.seconds !== undefined ? ctx.frames(input.seconds) : input.end !== undefined ? ctx.frames(input.end) - clip.start : oldEnd - ctx.frames(input.start!);
      // When later clips follow, the clip keeps its place, as it does for a trim.
      const anchor = input.start !== undefined && mode === 'none' ? oldEnd : clip.start;
      const { least, most } = stretchRoom(clips, anchor, mode !== 'none');
      if (wanted < 1 && input.seconds === undefined) throw new CommandError('That would leave nothing of the clip.', `It runs ${ctx.seconds(clip.start)}s to ${ctx.seconds(oldEnd)}s.`);
      const length = Math.max(Math.ceil(clip.duration * least - 1e-6), Math.min(Math.floor(clip.duration * most + 1e-6), Math.max(1, wanted)));
      const by = length / clip.duration;
      const place = (frame: number) => anchor + Math.round((frame - anchor) * by);

      const grown = new Map<Track, { from: number; frames: number }>();
      for (const { clip: own, track } of clips) {
        const [start, end] = [place(own.start), place(clipEnd(own))];
        const last = grown.get(track);
        if (!last || clipEnd(own) > last.from) grown.set(track, { from: clipEnd(own), frames: end - clipEnd(own) });
        stretch(own, start, Math.max(1, end - start), ctx.fps);
      }
      if (mode !== 'none') {
        const ids = new Set(clips.map((c) => c.clip.id));
        for (const track of mode === 'all' ? ctx.editableTracks() : grown.keys()) {
          const { from, frames } = grown.get(track) ?? { from: oldEnd, frames: length - (oldEnd - clip.start) };
          const later = track.clips.filter((c) => c.start >= from && !ids.has(c.id));
          if (frames > 0) for (const c of later) c.start += frames;
          else if (later.length) closeGap([track], later[0]!.start, -frames);
        }
      }
      for (const { track } of clips) sortTrack(track);
      const slowest = Math.min(...clips.flatMap((c) => speedsOf(c.clip)));
      if (length > wanted) ctx.note(`Stopped at ${MAX_SPEED}x speed.`);
      else if (length < wanted) ctx.note(slowest < MIN_SPEED * 1.05 ? `Stopped at ${MIN_SPEED}x speed.` : 'Stopped at the neighbouring clip.');
      return { ...ctx.describe(input.clipId), speed: Math.round((clip.ramp?.length ? sourceSpan(clip, ctx.fps) / (clip.duration / exactFps(ctx.fps)) : clip.speed) * 1000) / 1000 };
    },
  }),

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
      if (cut === to) throw new CommandError(`The nearest edge is already at ${ctx.seconds(to)}s.`, 'Choose a time beside the cut.');

      const there = chosen.filter((c) => c.start === cut || clipEnd(c) === cut).map((c) => c.id);
      const tracks = new Set([...withPartners(ctx.seq, there, false)].map((id) => ctx.clip(id)).filter(({ clip }) => clip.start === cut || clipEnd(clip) === cut).map((c) => c.track));
      const cuts = [...tracks].map((track) => cutAt(track, cut));
      const rooms = cuts.map((c) => cutRoom(ctx, c, cut));
      const by = Math.min(...rooms.map((r) => r.on), Math.max(...rooms.map((r) => -r.back), to - cut));
      if (!by) throw new CommandError(`The edge at ${ctx.seconds(cut)}s cannot go ${to > cut ? 'later' : 'earlier'}.`, 'There is no more footage there, or another clip is in the way.');
      if (by !== to - cut) ctx.note(`Stopped at ${ctx.seconds(cut + by)}s, where the footage ends or the next clip begins.`);
      for (const { left, right } of cuts) {
        if (left) trimTail(left, by, ctx.fps);
        if (right) trimHead(right, by, ctx.fps);
      }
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
