/** Pace: footage that plays faster or slower, or in another length, and a whole video at another pace. What belongs together stays together. */
import { z } from 'zod';
import { follow, mainTrack, type Following } from '../closed';
import { keepOnFilm } from '../follow';
import { RAMPS } from '../properties';
import { rampMoment, rampOnto } from '../ramps';
import { moveRow, roomInRow, type End } from '../rows';
import { ownShot, sharers } from '../splitScreen';
import { tempoOf } from '../tempo';
import { exactFps } from '../time';
import {
  clampSpeed, clipEnd, consumed, fitExtras, framesFor, framesTo, handles, paceAt, secondAt, secondsIn, sequenceDuration, sliceRamp, sortTrack, sourceSpan, sourceTimeAt, trimHead, trimTail, withPartners,
  type ClipLocation,
} from '../timeline';
import type { Asset, Clip, SpeedPoint, Track } from '../types';
import { clone } from '../util';
import { command, CommandError, invoke, LockedError, type CommandContext } from './define';
import { editCommands } from './edit';
import { named } from './pile';
import { at, ripple } from './schemas';

const trimClip = named(editCommands, 'trim_clip');

const MIN_SPEED = 0.05;
const MAX_SPEED = 20;
/** Talk at this pace still sounds natural, and beyond the other one it sounds hurried. */
const LIVELY = 1.2;
const HURRIED = 1.35;

const isTimed = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence';
const speedsOf = (clip: Clip): number[] => (isTimed(clip) ? (clip.ramp?.length ? clip.ramp.map((p) => p.speed) : [clip.speed]).filter(Boolean) : []);

/** Stretches what was animated by hand. Squeezed together, two keys can land on one frame; the later one says where the movement ends. */
function scaleKeys(clip: Clip, by: number): void {
  for (const [path, keys] of Object.entries(clip.keyframes)) {
    const moved = keys.map((key) => ({ ...key, t: Math.round(key.t * by) }));
    clip.keyframes[path] = moved.filter((key, i) => moved[i + 1]?.t !== key.t);
  }
}

/** Shows exactly the same material over other frames: speed and animation stretch with the clip. */
function stretch(clip: Clip, start: number, duration: number, fps: number): void {
  const by = duration / clip.duration;
  if (speedsOf(clip).length) {
    if (clip.ramp?.length) clip.ramp = clip.ramp.map((p) => ({ ...p, speed: p.speed / by }));
    else clip.speed = (sourceSpan(clip, fps) * exactFps(fps)) / duration;
  }
  scaleKeys(clip, by);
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
    if (free) continue;
    const before = track.clips.slice(0, index).findLast((c) => !own.has(c.id));
    if (clip.start < anchor) most = Math.min(most, (anchor - (before ? clipEnd(before) : 0)) / (anchor - clip.start));
    const after = track.clips.slice(index + 1).find((c) => !own.has(c.id));
    if (after && clipEnd(clip) > anchor) most = Math.min(most, (after.start - anchor) / (clipEnd(clip) - anchor));
  }
  return { least, most };
}

/** A change of pace: a clip as it was and as it is, and where later clips will be. */
interface Change {
  was: Clip;
  now: Clip;
  /** The clip fills the same place with other footage. */
  slot: boolean;
  /** The animation of linked clips stretches with them. */
  keys: boolean;
}

/**
 * Brings a clip in step that is linked to one with another pace: it goes on showing and saying the same moments at the same time as that one.
 * Returns how many frames longer it got.
 */
function bringAlong(ctx: CommandContext, clip: Clip, { was, now, slot, keys }: Change): number {
  const { fps } = ctx;
  const old = clone(clip);
  const timed = isTimed(clip) && clip.speed > 0 && was.speed > 0;
  // They have never shown the same moments.
  if (timed && old.reversed !== was.reversed) return 0;
  /** Where a frame of the timeline is now. Outside the clip that changed, things keep their distance to it. */
  const place = (frame: number): number => {
    const into = frame - was.start;
    if (into <= 0) return now.start + into;
    if (into >= was.duration) return clipEnd(now) + into - was.duration;
    return now.start + (slot || !isTimed(was) || !was.speed ? (into * now.duration) / was.duration : framesFor(now, consumed(was, into, fps), fps));
  };
  if (!timed || slot) {
    clip.start = Math.max(0, Math.round(place(old.start)));
    clip.duration = Math.max(1, Math.round(place(clipEnd(old))) - clip.start);
  }
  if (timed) {
    const meet = Math.max(old.start, was.start);
    /** How far the clocks of both files are apart. One that is late stays late when both are turned round. */
    const apart = (secondAt(old, meet - old.start, fps) - secondAt(was, meet - was.start, fps)) * (now.reversed === was.reversed ? 1 : -1);
    if (!slot) {
      const ends = [old.sourceIn, old.sourceIn + sourceSpan(old, fps)].map((second) => now.start + framesTo(now, second - apart, fps));
      clip.start = Math.max(0, Math.round(Math.min(...ends)));
      clip.duration = Math.max(1, Math.round(Math.max(...ends)) - clip.start);
    }
    const [from, to] = [clip.start - now.start, clipEnd(clip) - now.start];
    clip.speed = now.ramp?.length || was.ramp?.length ? now.speed : clampSpeed((old.speed * now.speed) / was.speed);
    if (now.ramp?.length) clip.ramp = sliceRamp(now.ramp, from / now.duration, to / now.duration);
    else delete clip.ramp;
    clip.reversed = now.reversed;
    clip.preservePitch = now.preservePitch;
    clip.sourceIn = apart + secondAt(now, now.reversed ? to : from, fps);
    keepInFile(ctx, clip);
  }
  if (keys) scaleKeys(clip, clip.duration / old.duration);
  else if (timed) keepOnFilm(ctx, clip, old);
  fitExtras(clip);
  return clip.duration - old.duration;
}

/** Takes off what lies before the beginning of the file or behind its end. */
function keepInFile(ctx: CommandContext, clip: Clip): void {
  const rate = exactFps(ctx.fps);
  const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
  const cut = (seconds: number, pace: number) => Math.min(clip.duration - 1, Math.ceil((seconds / pace) * rate - 0.5));
  const early = cut(-clip.sourceIn, paceAt(clip, clip.reversed ? 1 : 0));
  if (early > 0) (clip.reversed ? trimTail(clip, -early, ctx.fps) : trimHead(clip, early, ctx.fps));
  clip.sourceIn = Math.max(0, clip.sourceIn);
  const late = asset?.duration ? cut(clip.sourceIn + sourceSpan(clip, ctx.fps) - secondsIn(asset, clip), paceAt(clip, clip.reversed ? 0 : 1)) : 0;
  if (late > 0) (clip.reversed ? trimHead(clip, late, ctx.fps) : trimTail(clip, -late, ctx.fps));
}

/** Lets the edges of a linked clip meet its neighbours where they met before, and never lie over them. `after` is where the next one begins now, `meets` whether it still belongs to its end. */
function fitBetween(ctx: CommandContext, { clip, track, index }: ClipLocation, old: Clip, after: (next: Clip) => number, held: boolean, meets = track.clips[index + 1]?.start === clipEnd(old)): void {
  const [before, next] = [track.clips[index - 1], track.clips[index + 1]];
  const room = handles(clip, clip.assetId ? ctx.project.assets[clip.assetId] : undefined, ctx.fps);
  const early = before ? clipEnd(before) - clip.start : 0;
  if (early > 0 || (before && held && clipEnd(before) === old.start)) trimHead(clip, Math.min(clip.duration - 1, Math.max(early, -room.head)), ctx.fps);
  const late = next ? after(next) - clipEnd(clip) : 0;
  if (late < 0 || meets) trimTail(clip, Math.max(1 - clip.duration, Math.min(late, room.tail)), ctx.fps);
}

/** After a clip got another pace: everything linked to it gets the same one, and what lies behind it closes up or makes room. */
function finish(ctx: CommandContext, clips: readonly ClipLocation[], mode: Following, change: Change): void {
  const lead = clips.find((c) => c.clip.id === change.now.id)!;
  const ends = new Map(clips.map(({ clip }) => [clip.id, clip.id === change.now.id ? clipEnd(change.was) : clipEnd(clip)]));
  const olds = new Map(clips.map(({ clip }) => [clip.id, clone(clip)]));
  const story = mainTrack(ctx.seq);
  let grown = change.now.duration - change.was.duration;
  for (const { clip, track } of clips) {
    if (clip.id === change.now.id) continue;
    const by = bringAlong(ctx, clip, change);
    // The picture says how much later the rest of the video begins.
    if (track.id === story?.id) grown = by;
  }
  const held = change.now.start === change.was.start;
  const rest = clips.filter((c) => c !== lead);
  if (mode === 'row') {
    const next = ({ track, index }: ClipLocation) => track.clips[index + 1]?.start;
    const before = new Map(rest.map((c) => [c, next(c)]));
    pushRow(ctx, lead, rest, grown, ends);
    // Sound ends with its picture where the next one is not its own to push, such as the sound of a shot of the story.
    for (const c of rest) fitBetween(ctx, c, olds.get(c.clip.id)!, (n) => n.start, held, before.get(c) === ends.get(c.clip.id) && (!grown || next(c) !== before.get(c)));
  } else {
    // Where nothing follows, the sound leaves the same hole as the picture.
    const leaves = mode === 'none' && clipEnd(change.now) < clipEnd(change.was);
    for (const c of rest) fitBetween(ctx, c, olds.get(c.clip.id)!, (n) => n.start + (mode === 'none' ? 0 : grown), held, leaves ? false : undefined);
    if (mode !== 'none') pushOn(ctx, clips, mode, grown, ends);
  }
  // Sound that lay far from its picture can end up over something else. That makes room.
  for (const { track } of clips) {
    sortTrack(track);
    track.clips.forEach((clip, i) => (clip.start = Math.max(clip.start, i ? clipEnd(track.clips[i - 1]!) : 0)));
  }
}

/** How long a clip can get of what is wanted, where it lies over or under the main track and pushes what comes behind it. */
function longest(ctx: CommandContext, track: Track, was: Clip, wanted: number): number {
  const by = wanted - was.duration;
  return by > 0 ? was.duration + roomInRow(ctx.seq, [{ track, at: clipEnd(was), by }], (t) => ctx.canEdit(t)) : wanted;
}

/** Lets what touches the clips that changed close up or make room, over or under the main track. A sound with no room to get longer pushes nothing. */
function pushRow(ctx: CommandContext, lead: ClipLocation, rest: readonly ClipLocation[], grown: number, ends: ReadonlyMap<string, number>): void {
  const canEdit = (track: Track) => ctx.canEdit(track);
  const endOf = ({ clip, track }: ClipLocation): End => ({ track, at: ends.get(clip.id)!, by: grown, clip: clip.id });
  moveRow(ctx.seq, [endOf(lead), ...rest.map(endOf).filter((end) => grown < 0 || roomInRow(ctx.seq, [endOf(lead), end], canEdit) === grown)], canEdit);
}

/** Lets what lies behind the clips that changed close up or make room. */
function pushOn(ctx: CommandContext, clips: readonly ClipLocation[], mode: Following, grown: number, ends: ReadonlyMap<string, number>): void {
  const story = mainTrack(ctx.seq);
  const own = new Set(clips.map((c) => c.track.id));
  const edited = new Set(clips.map((c) => c.clip.id));
  const behind = (track: Track, from: number) => {
    // Its own clips are already where they belong.
    follow({ ...track, clips: track.clips.filter((c) => !edited.has(c.id) || clipEnd(c) <= from) }, from, grown);
  };
  for (const { clip, track } of clips) if (mode !== 'along' || track.id === story?.id) behind(track, ends.get(clip.id)!);
  const others = (mode === 'all' ? ctx.editableTracks() : mode === 'along' ? ctx.musicTracks() : []).filter((t) => !own.has(t.id));
  const first = (clips.find((c) => c.track.id === story?.id) ?? clips[0]!).clip.id;
  for (const track of others) follow(track, ends.get(first)!, grown);
}

/** Lays the moment a speed ramp is made for on the picture that was at this second of the timeline before. Says how many seconds of the file are missing, when it gets no nearer. */
function layMoment(ctx: CommandContext, clip: Clip, before: Clip, second: number, lengthOf: (clip: Clip) => number): number {
  if (!clip.ramp) throw new CommandError('This clip has no speed ramp whose moment could be moved.', 'Choose one with "ramp" first.');
  if (rampMoment(clip.ramp) === null) throw new CommandError('This ramp runs straight from one end of the clip to the other, so there is no moment in it to move.', 'Give it a point in between, or choose a preset.');
  const frame = ctx.frames(second) - before.start;
  if (frame < 0 || frame >= before.duration) throw new CommandError(`${ctx.at(ctx.frames(second))} is not inside that clip.`, `It runs from ${ctx.at(before.start)} to ${ctx.at(clipEnd(before))}.`);
  const picture = sourceTimeAt(before, frame, ctx.fps);
  const seen = (ramp: SpeedPoint[]): number => {
    const duration = lengthOf({ ...clip, ramp });
    return sourceTimeAt({ ...clip, ramp, duration }, rampMoment(ramp)! * duration - 0.5, ctx.fps);
  };
  clip.ramp = rampOnto(clip.ramp, picture, clip.reversed, seen);
  return Math.abs(seen(clip.ramp) - picture);
}

const isHeard = (clip: Clip, assets: Readonly<Record<string, Asset>>): boolean => !clip.audio.muted && (clip.kind !== 'video' || !!assets[clip.assetId ?? '']?.hasAudio);

/** The clip itself and what is linked to it. */
const linked = (ctx: CommandContext, id: string): ClipLocation[] => [...withPartners(ctx.seq, [id], false)].map((one) => ctx.clip(one));

/** Where the beginning of a music piece belongs that is made of several, one right behind the other. */
const rowsOf = (track: Track): Clip[][] => track.clips.reduce<Clip[][]>((rows, clip) => {
  const last = rows.at(-1)?.at(-1);
  if (last && clipEnd(last) === clip.start) rows.at(-1)!.push(clip);
  else rows.push([clip]);
  return rows;
}, []);

export const speedCommands = [
  command({
    name: 'set_speed', title: 'Change speed', group: 'edit',
    description: 'Changes playback speed, slow motion included, plays a clip in reverse (backwards), or applies a speed ramp. Linked sound gets the same, and captions, titles and later clips stay with their moments. keep "content" plays the same footage in more or less time; keep "duration" fills the same slot with more or less footage. set_pace does it for the whole video.',
    input: z.object({
      clipId: z.string(),
      speed: z.number().min(MIN_SPEED).max(MAX_SPEED).optional(),
      ramp: z.union([z.enum(RAMPS.map((r) => r.id) as [string, ...string[]]), z.array(z.object({ t: z.number().min(0).max(1), speed: z.number().min(MIN_SPEED).max(MAX_SPEED) })).min(2).max(24), z.null()]).optional().describe(`Custom points, null to remove the ramp, or a preset. ${RAMPS.map((r) => `${r.id}: ${r.about}`).join(' ')}`),
      moment: z.number().min(0).optional().describe('Second on the timeline, inside the clip. The moment a ramp is made for, such as the slow part of hero, is laid on the picture that is there now: a flip, a pour, a smile. Look at the footage first to find it. Without "ramp" it moves the ramp the clip has.'),
      reversed: z.boolean().optional(),
      preservePitch: z.boolean().optional(),
      keep: z.enum(['content', 'duration']).default('content'),
      ripple: ripple.default('all'),
    }),
    run(ctx, input) {
      const { project, seq } = ctx;
      const { clip: one } = ctx.clip(input.clipId);
      const [clips, others] = [[...ownShot(project, seq, one)].map((id) => ctx.clip(id)), sharers(project, seq, one)];
      const asked = clips.find((c) => c.clip.id === input.clipId)!;
      if (!isTimed(asked.clip)) throw new CommandError(`A ${asked.clip.kind} clip has no speed.`, 'Change its length with trim_clip.');
      // Shots that share the frame are there for as long as the one that is heard, or the lowest. That one says how long it is, and any other keeps the length.
      const leads = !others.length || clips.some((c) => c.track.id === mainTrack(seq)?.id || isHeard(c.clip, project.assets));
      const keep = leads ? input.keep : 'duration';
      // Sound can begin before its picture. The picture keeps its place among the others, whichever of the two was asked.
      const { clip, track, index } = clips.find((c) => c.track.id === mainTrack(ctx.seq)?.id && isTimed(c.clip)) ?? asked;
      const oldSpan = sourceSpan(clip, ctx.fps);
      const was = clone(clip);
      if (input.reversed !== undefined) clip.reversed = input.reversed;
      if (input.preservePitch !== undefined) clip.preservePitch = input.preservePitch;
      if (input.speed !== undefined) {
        clip.speed = clampSpeed(input.speed);
        delete clip.ramp;
      }
      if (input.ramp === null) delete clip.ramp;
      else if (input.ramp !== undefined) clip.ramp = typeof input.ramp === 'string' ? clone(RAMPS.find((r) => r.id === input.ramp)!.points) : [...input.ramp].sort((a, b) => a.t - b.t);

      const mode = ctx.following(clips.map((c) => c.track), input.ripple);
      if (input.speed !== undefined || input.ramp !== undefined || input.moment !== undefined) {
        const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        const next = track.clips[index + 1];
        const free = (length: number): number => (mode === 'row' ? longest(ctx, track, was, length) : mode === 'none' && next ? Math.min(length, next.start - clip.start) : length);
        const lengthOf = (c: Clip): number => {
          const perFrame = consumed(c, c.duration, ctx.fps) / c.duration;
          const wanted = keep === 'content' ? Math.max(1, Math.round(oldSpan / perFrame)) : c.duration;
          return asset?.duration ? Math.min(wanted, Math.max(1, Math.floor((secondsIn(asset, c) - c.sourceIn) / perFrame + 1e-3))) : wanted;
        };
        const missed = input.moment === undefined ? 0 : layMoment(ctx, clip, was, input.moment, (c) => free(lengthOf(c)));
        if (missed > 0.1) ctx.note(`The moment of the ramp lies ${missed.toFixed(1)} s of footage away from that picture. ${keep === 'duration' ? 'Keep the footage instead of the length to get there.' : 'Nearer is not possible here.'}`);
        const duration = lengthOf(clip);
        clip.duration = free(duration);
        if (clip.duration < duration) ctx.note(mode === 'none' ? 'Cut short by the next clip. Use ripple "all" to push it along.' : 'Cut short by the next clip, which stays with a shot of the story.');
      }
      keepOnFilm(ctx, clip, was);
      finish(ctx, clips, mode, { was, now: clip, slot: keep === 'duration', keys: false });
      const lowest = others.length && !clips.some((c) => c.track.id === mainTrack(seq)?.id) ? others.find((o) => o.track.id === mainTrack(seq)?.id) : undefined;
      if (lowest && clip.duration !== was.duration) invoke(ctx, trimClip, { clipId: lowest.clip.id, endBy: ctx.seconds(clip.duration - was.duration), ripple: input.ripple, alone: true });
      return ctx.describe(input.clipId);
    },
  }),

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
      const clips = linked(ctx, input.clipId);
      const mode = ctx.following(clips.map((c) => c.track), input.ripple);
      const was = clone(clip);
      const wanted = input.seconds !== undefined ? ctx.frames(input.seconds) : input.end !== undefined ? ctx.frames(input.end) - clip.start : clipEnd(clip) - ctx.frames(input.start!);
      // When later clips follow, the clip keeps its place, as it does for a trim.
      const anchor = input.start !== undefined && mode === 'none' ? clipEnd(clip) : clip.start;
      const { track } = ctx.clip(input.clipId);
      const { least, most } = stretchRoom(clips, anchor, mode !== 'none');
      if (wanted < 1 && input.seconds === undefined) throw new CommandError('That would leave nothing of the clip.', `It runs from ${ctx.at(clip.start)} to ${ctx.at(clipEnd(clip))}.`);
      const fits = Math.max(Math.ceil(clip.duration * least - 1e-6), Math.min(Math.floor(clip.duration * most + 1e-6), Math.max(1, wanted)));
      const length = mode === 'row' ? longest(ctx, track, clip, fits) : fits;

      stretch(clip, anchor === was.start ? anchor : anchor - length, length, ctx.fps);
      finish(ctx, clips, mode, { was, now: clip, slot: false, keys: true });
      for (const { track } of clips) sortTrack(track);
      const slowest = Math.min(...clips.flatMap((c) => speedsOf(c.clip)));
      if (length > wanted) ctx.note(`Stopped at ${MAX_SPEED}x speed.`);
      else if (length < wanted) ctx.note(slowest < MIN_SPEED * 1.05 ? `Stopped at ${MIN_SPEED}x speed.` : 'Stopped at the neighbouring clip.');
      return { ...ctx.describe(input.clipId), speed: Math.round((clip.ramp?.length ? sourceSpan(clip, ctx.fps) / (clip.duration / exactFps(ctx.fps)) : clip.speed) * 1000) / 1000 };
    },
  }),

  command({
    name: 'set_pace', title: 'Pace of the whole video', group: 'edit',
    description: 'Makes everything on the timeline faster or slower at once, or shorter to an exact length, such as 15 seconds. Shots, voices, titles, captions and cuts stay in step, and voices keep their pitch. 1.1 to 1.25 makes talk livelier without sounding hurried; beyond 1.4 it is hard to follow. Music and sound effects keep their own speed, and the music stops with the video. For one shot use set_speed.',
    input: z.object({
      by: z.number().min(0.4).max(3).optional().describe('Compared with now: 1.15 is 15% faster, 0.9 a tenth slower.'),
      to: z.number().min(0.4).max(3).optional().describe('Compared with the recordings instead: 1 plays them as they were filmed, whatever the pace is now.'),
      seconds: z.number().min(1).max(36000).optional().describe('Or how long the whole should last. Only for the last bit: what is more than a third too long has to be cut first.'),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const filled = seq.tracks.filter((t) => t.clips.length);
      if (!filled.length) throw new CommandError('There is nothing on the timeline yet.', 'Add clips first.');
      if ([input.by, input.to, input.seconds].filter((way) => way !== undefined).length !== 1) throw new CommandError('Say the new pace in one way.', 'Give by, to or seconds.');
      const now = tempoOf(seq);
      if (input.to !== undefined && now === null) throw new CommandError('Nothing here was recorded at a pace of its own: there are only pictures and titles.', 'Say with by how much faster it should be.');
      const lengthOf = () => Math.max(0, ...seq.tracks.filter((t) => t.role !== 'music').flatMap((t) => t.clips.map(clipEnd)));
      const old = lengthOf() || Math.max(...filled.flatMap((t) => t.clips.map(clipEnd)));
      const by = input.by ?? (input.seconds !== undefined ? old / ctx.frames(input.seconds) : input.to! / now!);
      const pace = by * (now ?? 1);
      if (input.seconds !== undefined && (pace > HURRIED || pace < 1 / HURRIED)) {
        const cut = ctx.seconds(old) - input.seconds * Math.max(1, LIVELY / (now ?? 1));
        throw new CommandError(`It lasts ${ctx.seconds(old).toFixed(1)} s. To last ${input.seconds} s it would play at ${pace.toFixed(2)} times its own speed.`, by > 1 ? `Cut about ${cut.toFixed(1)} s first, then call this again.` : 'Add something, or leave shots on screen for longer.');
      }
      if (Math.abs(by - 1) < 1e-6) return { seconds: ctx.seconds(sequenceDuration(seq)), was: ctx.seconds(sequenceDuration(seq)) };
      const locked = filled.find((t) => t.role !== 'music' && !ctx.canEdit(t));
      if (locked) throw new LockedError(locked.id, ctx.seq.id, `"${locked.name}" is locked, and everything has to get the new pace together.`, ctx.actor === 'ai' ? 'Ask the user to unlock it.' : 'Unlock the track first.');
      const to = (frame: number) => Math.round(frame / by);
      const cuts = (mainTrack(seq)?.clips ?? []).flatMap((c) => [c.start, clipEnd(c)]);
      for (const track of filled) {
        if (track.role === 'music') continue;
        for (const clip of track.clips) {
          if (track.role === 'sfx' && clip.kind === 'audio' && clip.loop === undefined) {
            // The cut it was made for is somewhere inside it, and it stays on that.
            const middle = clip.start + clip.duration / 2;
            const cut = cuts.filter((c) => c >= clip.start && c <= clipEnd(clip)).reduce<number | null>((best, c) => (best === null || Math.abs(c - middle) < Math.abs(best - middle) ? c : best), null) ?? clip.start;
            clip.start = Math.max(0, to(cut) - (cut - clip.start));
          } else repace(clip, to, by);
        }
        apart(track);
      }
      const end = lengthOf() || to(old);
      for (const track of filled) if (track.role === 'music') ctx.canEdit(track) ? endMusic(ctx, track, to, { old, end }) : ctx.note(`"${track.name}" is locked, so the music there stayed as it was.`);
      for (const marker of seq.markers) if (marker.kind !== 'beat') Object.assign(marker, { at: to(marker.at), duration: to(marker.duration) });
      if (seq.markers.some((m) => m.kind === 'beat')) ctx.note(`The music keeps its speed, so cuts that were on the beat are beside it now. ${ctx.actor === 'ai' ? 'Put them back with snap_cuts_to_beat' : '"Cut on the beat" puts them back'}.`);
      if (seq.inPoint !== null) seq.inPoint = to(seq.inPoint);
      if (seq.outPoint !== null) seq.outPoint = to(seq.outPoint);
      if (seq.cover && !seq.cover.gone) seq.cover.at = to(seq.cover.at);
      return { seconds: ctx.seconds(end), was: ctx.seconds(old) };
    },
  }),
];

/** One clip of a video that gets another pace. A sound that goes round keeps its own. */
function repace(clip: Clip, to: (frame: number) => number, by: number): void {
  const [start, end] = [to(clip.start), to(clipEnd(clip))];
  // Rounded, so that going back to the pace it had gives the same number again.
  const faster = (speed: number) => clampSpeed(Math.round(speed * by * 1e6) / 1e6);
  if (isTimed(clip) && clip.speed && clip.loop === undefined) {
    clip.speed = faster(clip.speed);
    if (clip.ramp) clip.ramp = clip.ramp.map((p) => ({ ...p, speed: faster(p.speed) }));
  }
  scaleKeys(clip, 1 / by);
  for (const timed of [clip.motionIn, clip.motionOut, clip.motionLoop, clip.transitionIn, clip.transitionOut]) if (timed) timed.duration = Math.max(1, to(timed.duration));
  if (clip.caption) clip.caption.words = clip.caption.words.map((w) => ({ ...w, start: w.start / by, end: w.end / by }));
  if (clip.front) clip.front = { into: to(clip.front.into), length: to(clip.front.length) };
  clip.audio.fadeIn = to(clip.audio.fadeIn);
  clip.audio.fadeOut = to(clip.audio.fadeOut);
  clip.start = start;
  clip.duration = Math.max(1, end - start);
  fitExtras(clip);
}

/** After rounding, or where sounds kept their length, a clip can reach into the next one. It ends there, and one that would have no room begins later. */
function apart(track: Track): void {
  sortTrack(track);
  track.clips.forEach((clip, i) => {
    const next = track.clips[i + 1];
    if (!next || clipEnd(clip) <= next.start) return;
    if (next.start <= clip.start) {
      next.duration = Math.max(1, clipEnd(next) - clip.start - 1);
      next.start = clip.start + 1;
    }
    clip.duration = next.start - clip.start;
    fitExtras(clip);
  });
}

/**
 * Music keeps its speed and so covers another part of the video. Where it was cut off at some moment it ends at that moment still, as far as the file
 * goes. Where it came to its own ending it keeps that, unless the video is over sooner.
 */
function endMusic(ctx: CommandContext, track: Track, to: (frame: number) => number, { old, end }: { old: number; end: number }): void {
  const { fps, markers } = ctx.seq;
  const ai = ctx.actor === 'ai';
  for (const row of rowsOf(track)) {
    const [from, was] = [row[0]!.start, clipEnd(row.at(-1)!)];
    const move = to(from) - from;
    for (const marker of markers) if (marker.kind === 'beat' && marker.at >= from && marker.at < was) marker.at += move;
    for (const clip of row) {
      // What was drawn by hand, such as quieter music under a sentence, belongs to the video and not to the music.
      const frame = (t: number) => to(clip.start + t) - clip.start - move;
      for (const keys of Object.values(clip.keyframes)) for (const key of keys) key.t = frame(key.t);
      clip.start += move;
    }
    const left = isTimed(row.at(-1)!) ? handles(row.at(-1)!, ctx.project.assets[row.at(-1)!.assetId ?? ''], fps).tail : 0;
    const ownEnding = left < 3;
    const until = ownEnding ? Math.max(end, to(was)) : to(was);
    const last = row.filter((c) => c.start < until).at(-1)!;
    track.clips = track.clips.filter((c) => !row.includes(c) || c.start < until);
    if (clipEnd(last) > until) {
      trimTail(last, until - clipEnd(last), fps);
      if (ownEnding) {
        if (!last.audio.fadeOut) last.audio.fadeOut = Math.min(ctx.frames(1.5), last.duration);
        ctx.note(`The music keeps its speed and stops with the video now, before its own ending. ${ai ? 'fit_music cuts it so that the ending comes last' : '"Cut the music to fit" in the Audio panel brings the ending back'}.`);
      }
    } else if (!ownEnding) trimTail(last, Math.min(until - clipEnd(last), left), fps);
    if (was >= old && clipEnd(last) < end) ctx.note(`The music is over ${ctx.seconds(end - clipEnd(last))} s before the video now. Choose a longer piece, or loop it.`);
  }
  apart(track);
}
