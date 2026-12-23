/** Cutting: placing, splitting, trimming, moving, removing and retiming clips. */
import { z } from 'zod';
import { canReplace, soundsOf, spareTake } from '../alternates';
import { backgroundLevel, UNMEASURED } from '../ambience';
import { isKeptClosed, openedBy, reorder, rippleFor } from '../closed';
import { makeClip, makeSequence, makeTrack } from '../defaults';
import { clipAtFrame } from '../evaluate';
import { bringsVoice } from '../filmed';
import { keepOnFilm } from '../follow';
import { motionPreset } from '../motion';
import { RAMPS } from '../properties';
import { rampMoment, rampOnto } from '../ramps';
import { settleTimed } from '../repair';
import { carryWords, wordsOver } from '../sameSound';
import {
  clampSpeed, clearRange, clipEnd, closeGap, consumed, extractRanges, filledPart, freeTrack, handles, insertClip, isFree,
  momentIn, openGap, removeClip, roundOf, secondsIn, sortTrack, sourceSpan, sourceTimeAt, splitClip, trackAccepts, trimHead, trimTail, withPartners,
} from '../timeline';
import { soundRole } from '../sounds';
import { exactFps } from '../time';
import type { Asset, Clip, SpeedPoint, Track, TrackRole } from '../types';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { at, beat, clipIds, fit, motionLoop, ripple, trackRole } from './schemas';

const ROLE_FOR_ASSET: Partial<Record<NonNullable<Asset['role']>, TrackRole>> = { voiceover: 'voice', music: 'music', sfx: 'sfx', logo: 'overlay', cutout: 'overlay' };

export const placeMode = z
  .enum(['place', 'append', 'insert', 'overwrite'])
  .describe('place: use free space, moving to another track if occupied (safest). append: after the last clip on the track. insert: push everything later to the right. overwrite: replace what is there.');

/** Puts a finished clip on the timeline according to the mode, creating a track when nothing suitable is free. */
export function putClip(ctx: CommandContext, clip: Clip, opts: { track?: Track; role?: TrackRole; mode: z.infer<typeof placeMode> }): void {
  const kind = clip.kind === 'audio' ? 'audio' : 'video';
  const { seq } = ctx;
  if (opts.track && !trackAccepts(opts.track, clip)) throw new CommandError(`"${opts.track.name}" is ${opts.track.kind === 'audio' ? 'an audio' : 'a video'} track and cannot hold a ${clip.kind} clip.`, `Use a ${kind} track: ${seq.tracks.filter((t) => t.kind === kind).map((t) => `${t.id} (${t.name})`).join(', ')}.`);
  if (opts.track) ctx.assertEditable(opts.track);

  const preferred = opts.track ?? seq.tracks.find((t) => t.kind === kind && t.role === opts.role && ctx.canEdit(t)) ?? seq.tracks.find((t) => t.kind === kind && t.role !== 'captions' && ctx.canEdit(t));
  let track = preferred;
  // A new graphic or b-roll goes in front of the others there. A free place behind a full scene would hide it.
  const covered = (t: Track) => (t.role === 'overlay' || t.role === 'broll') && seq.tracks.slice(seq.tracks.indexOf(t) + 1).some((o) => o.role === t.role && !o.hidden && !isFree(o, clip.start, clipEnd(clip)));
  if (track && opts.mode === 'append') clip.start = track.clips.length ? clipEnd(track.clips[track.clips.length - 1]!) : 0;
  else if (track && opts.mode === 'insert') openGap(openedBy(seq, [track], ctx.editableTracks()), clip.start, clip.duration, ctx.fps, ctx.clipId);
  else if (track && opts.mode === 'overwrite') clearRange(track, clip.start, clipEnd(clip), ctx.fps, ctx.clipId);
  else if (!track || !isFree(track, clip.start, clipEnd(clip)) || (!opts.track && covered(track))) {
    const lane = opts.track ? opts.track.role : opts.role;
    // The main track holds the story. What does not fit in there is shown over it.
    const role = lane === 'main' ? 'broll' : lane === 'captions' ? undefined : lane;
    const free = freeTrack(seq, kind, clip.start, clipEnd(clip), role, ctx.actor === 'ai', (t) => !covered(t));
    const row = (t: Track | undefined) => (t ? seq.tracks.indexOf(t) : -1);
    const titles = seq.tracks.findIndex((t) => t.role === 'overlay');
    // A picture that silently lands underneath the one it was meant to sit beside would be invisible, and one in front of the titles would hide them.
    const seen = kind === 'audio' || (row(free) > row(preferred) && !(role === 'broll' && titles >= 0 && row(free) > titles));
    if (free && seen) track = free;
    else {
      const own = seq.tracks.findLastIndex((t) => t.kind === kind && role !== undefined && t.role === role);
      const highest = seq.tracks.findLastIndex((t) => t.kind === kind && t.role !== 'captions');
      // Titles stand in front of every picture, also where no track for them is left.
      const index = kind === 'audio' ? seq.tracks.length : (own >= 0 || (preferred && role !== 'overlay') ? Math.max(own, row(preferred)) : highest) + 1;
      seq.tracks.splice(index, 0, ctx.newTrack(kind, role ? { role } : {}));
      track = seq.tracks[index]!;
    }
    if (preferred && !isFree(preferred, clip.start, clipEnd(clip))) ctx.note(`"${preferred.name}" was occupied there, so it went on ${track.name === preferred.name ? 'another track like it' : `"${track.name}"`}.`);
  }
  insertClip(track!, clip);
}

/**
 * Where each clip goes when the first one is sent to another track: the rest keep their distance from it. The whole set
 * stops at the outermost track together, because letting clips stop one by one would pile them onto the same track.
 */
function destinations(ctx: CommandContext, clips: readonly { clip: Clip; track: Track }[], lead: { clip: Clip; track: Track }, trackId: string | undefined): (track: Track) => Track {
  const { tracks } = ctx.seq;
  const same = tracks.filter((t) => t.kind === lead.track.kind);
  if (!trackId) return (track) => track;
  const target = ctx.track(trackId);
  if (!trackAccepts(target, lead.clip)) throw new CommandError(`"${target.name}" cannot hold a ${lead.clip.kind} clip.`, `Use one of: ${same.map((t) => `${t.id} (${t.name})`).join(', ')}.`);
  const rows = clips.filter((c) => c.track.kind === lead.track.kind).map((c) => same.indexOf(c.track));
  const offset = Math.min(same.length - 1 - Math.max(...rows), Math.max(-Math.min(...rows), same.indexOf(target) - same.indexOf(lead.track)));
  return (track) => (track.kind === lead.track.kind ? same[same.indexOf(track) + offset]! : track);
}

/** How far a clip can grow at each end before its file runs out. */
const roomIn = (ctx: CommandContext, clip: Clip) => handles(clip, clip.assetId ? ctx.project.assets[clip.assetId] : undefined, ctx.fps);

/** A moving picture with holes is there to be put on a film. It is none itself. */
const isSticker = (asset: Asset): boolean => Boolean(asset.loops && asset.hasAlpha);
/** What a moving picture is given when nobody says how long: as many whole rounds as fill about the time of a still. */
const rounds = ({ duration }: Asset): number => duration * Math.max(1, Math.ceil(3 / duration - 0.1));

/** Seconds of source for a new clip, held inside the media that exists. */
export function sourceRange(ctx: CommandContext, asset: Asset, input: { from?: number | undefined; to?: number | undefined; duration?: number | undefined }): { from: number; seconds: number } {
  if (asset.kind === 'image') return { from: 0, seconds: input.duration ?? 3 };
  if (!asset.duration) throw new CommandError(`"${asset.name}" has no known length yet.`, asset.status === 'processing' ? 'It is still importing; try again in a moment.' : 'The file may be damaged. Try importing it again.');
  const part = filledPart(asset);
  const from = Math.min(input.from ?? part.start, Math.max(0, asset.duration - 1 / exactFps(ctx.fps)));
  const wanted = input.to !== undefined ? input.to - from : (input.duration ?? (asset.loops ? rounds(asset) : (from < part.end ? part.end : asset.duration) - from));
  if (wanted <= 0) throw new CommandError('The clip would have no length.', `"${asset.name}" is ${asset.duration.toFixed(2)}s long; "to" must be after "from".`);
  const seconds = Math.min(wanted, secondsIn(asset) - from);
  if (seconds < wanted - 0.05) ctx.note(`Shortened to ${seconds.toFixed(2)}s, all that "${asset.name}" has after ${from.toFixed(2)}s.`);
  return { from, seconds };
}

export function clipFromAsset(ctx: CommandContext, asset: Asset, start: number, range: { from: number; seconds: number }, part: 'both' | 'picture' | 'sound' = 'both'): Clip {
  if (asset.kind === 'lut' || asset.kind === 'font') throw new CommandError(`"${asset.name}" is a ${asset.kind} file, not footage.`, asset.kind === 'lut' ? 'Apply it with set_color { lut: assetId }.' : '');
  if (asset.status === 'error' || asset.status === 'offline') throw new CommandError(`"${asset.name}" cannot be used: ${asset.error ?? asset.status}.`, 'Import the file again or pick other media.');
  if (part === 'sound' && !asset.hasAudio) throw new CommandError(`"${asset.name}" has no sound.`);
  const kind = part === 'sound' ? 'audio' : asset.kind;
  const clip = makeClip(kind, {
    id: ctx.clipId(), name: asset.name, assetId: asset.id, start,
    duration: Math.max(1, ctx.frames(range.seconds)),
    sourceIn: range.from,
    origin: ctx.actor,
    // A product cut-out, a logo or a moving sticker should sit in the frame, footage should fill it.
    ...(kind === 'image' || asset.loops ? { fit: asset.hasAlpha || asset.role === 'logo' || asset.role === 'cutout' ? ('contain' as const) : ('cover' as const) } : {}),
  });
  if (part === 'picture') clip.audio.muted = true;
  if (isSticker(asset)) clip.transform.scale = 0.5;
  return clip;
}

/** Cuts stretches of time out of every track. Shared by the plain command and the transcript-based ones. */
export function cutTime(ctx: CommandContext, ranges: { start: number; end: number }[], opts: { includeMusic?: boolean; close?: boolean } = {}): { cuts: number; removedSeconds: number } {
  const { includeMusic = false, close = true } = opts;
  const merged: [number, number][] = [];
  const frames = ranges.map((r) => [ctx.frames(r.start), ctx.frames(r.end)] as [number, number]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  for (const r of frames) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  if (!merged.length) throw new CommandError('None of the ranges has any length.', 'Each range needs end greater than start by at least one frame.');
  const tracks = ctx.editableTracks().filter((t) => includeMusic || t.role !== 'music');
  if (close) extractRanges(tracks, merged, ctx.fps, ctx.clipId);
  else for (const t of tracks) for (const [start, end] of merged) clearRange(t, start, end, ctx.fps, ctx.clipId);
  const removed = merged.reduce((sum, [start, end]) => sum + end - start, 0);
  const end = Math.max(0, ...tracks.flatMap((t) => t.clips.map(clipEnd)));
  // Music was cut to the length of the edit; keep it that way instead of letting it run on over black.
  if (close && !includeMusic && end > 0) for (const t of ctx.editableTracks()) if (t.role === 'music') clearRange(t, end, Number.MAX_SAFE_INTEGER, ctx.fps, ctx.clipId);
  return { cuts: merged.length, removedSeconds: ctx.seconds(removed) };
}

export const laneFor = (asset: Asset): TrackRole | undefined => {
  const role = asset.role ?? soundRole(asset);
  return role ? ROLE_FOR_ASSET[role] : isSticker(asset) ? 'overlay' : undefined;
};

/** The track that was chosen to receive new clips, unless the caller names a place itself. */
export function receiver(ctx: CommandContext, clip: Clip, named: { trackId?: string | undefined; role?: TrackRole | undefined }): { track?: Track } {
  const track = named.trackId ? ctx.track(named.trackId) : named.role ? undefined : ctx.seq.tracks.find((t) => t.target && trackAccepts(t, clip) && ctx.canEdit(t));
  return track ? { track } : {};
}

/** Music laid under a finished cut stops with it. */
function endWithPicture(ctx: CommandContext, clip: Clip): void {
  const end = Math.max(0, ...ctx.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.map(clipEnd)));
  if (clip.start >= end || clipEnd(clip) <= end) return;
  clip.duration = end - clip.start;
  clip.audio.fadeOut = Math.min(ctx.frames(1.5), clip.duration);
  ctx.note('It was shortened to end with the video. Drag its end to make it longer, or cut it to fit so that its own ending comes last.');
}

/** Lays the moment a speed ramp is made for on the picture that was at this second of the timeline before. Says how many seconds of the file are missing, when it gets no nearer. */
function layMoment(ctx: CommandContext, clip: Clip, before: Clip, second: number, lengthOf: (clip: Clip) => number): number {
  if (!clip.ramp) throw new CommandError('This clip has no speed ramp whose moment could be moved.', 'Choose one with "ramp" first.');
  if (rampMoment(clip.ramp) === null) throw new CommandError('This ramp runs straight from one end of the clip to the other, so there is no moment in it to move.', 'Give it a point in between, or choose a preset.');
  const frame = ctx.frames(second) - before.start;
  if (frame < 0 || frame >= before.duration) throw new CommandError(`${second}s is not inside that clip.`, `It runs ${ctx.seconds(before.start)}s to ${ctx.seconds(clipEnd(before))}s.`);
  const picture = sourceTimeAt(before, frame, ctx.fps);
  const seen = (ramp: SpeedPoint[]): number => {
    const duration = lengthOf({ ...clip, ramp });
    return sourceTimeAt({ ...clip, ramp, duration }, rampMoment(ramp)! * duration - 0.5, ctx.fps);
  };
  clip.ramp = rampOnto(clip.ramp, picture, clip.reversed, seen);
  return Math.abs(seen(clip.ramp) - picture);
}

export const editCommands = [
  command({
    name: 'add_clip', title: 'Add clip', group: 'edit',
    description: 'Places media from the library on the timeline. Video and audio use a range of the source (from/to, seconds in the source file); images use duration. Omit "at" with mode "append" to build a sequence shot by shot.',
    input: z.object({
      assetId: z.string(),
      at: at.optional(),
      mode: placeMode.default('place'),
      trackId: z.string().optional(),
      role: trackRole.optional().describe('Which lane to prefer when trackId is not given. Without either it goes to the track marked "receives", if there is one.'),
      from: z.number().min(0).optional(),
      to: z.number().min(0).optional(),
      duration: z.number().min(0.03).optional(),
      part: z.enum(['both', 'picture', 'sound']).default('both').describe('For a video with sound: both, only the picture (its sound is muted), or only the sound, on a sound track.'),
      fit: fit.optional(),
      motion: motionLoop.optional().describe('Camera move or loop, e.g. push-in for a still.'),
      volume: z.number().min(-60).max(12).optional().describe('dB.'),
      beat: beat.optional(),
      name: z.string().optional(),
    }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      const clip = clipFromAsset(ctx, asset, ctx.frames(input.at ?? 0), sourceRange(ctx, asset, input), input.part);
      if (input.fit) clip.fit = input.fit;
      if (input.beat) clip.beat = input.beat;
      if (input.name) clip.name = input.name;
      if (input.volume !== undefined) clip.audio.volume = input.volume;
      if (input.motion) clip.motionLoop = { id: input.motion.id, duration: ctx.frames(input.motion.seconds ?? motionPreset(input.motion.id)!.seconds) || clip.duration, strength: input.motion.strength ?? 1 };
      const role = input.role ?? laneFor(asset) ?? (clip.kind === 'audio' ? 'voice' : 'main');
      if (role === 'music' && input.to === undefined && input.duration === undefined) endWithPicture(ctx, clip);
      putClip(ctx, clip, { role, mode: input.at === undefined && input.mode === 'place' ? 'append' : input.mode, ...receiver(ctx, clip, input) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'add_placeholder', title: 'Reserve space', group: 'edit', ai: false,
    description: 'Reserves space for media that is still being generated.',
    input: z.object({ kind: z.enum(['video', 'image', 'audio']), at, duration: z.number().min(0.03), jobId: z.string(), name: z.string(), role: trackRole.optional(), trackId: z.string().optional(), mode: placeMode.default('place'), beat: beat.optional() }),
    run(ctx, input) {
      const clip = makeClip(input.kind, { id: ctx.clipId(), name: input.name, start: ctx.frames(input.at), duration: Math.max(1, ctx.frames(input.duration)), pendingJobId: input.jobId, fill: '#1c1830', fit: 'cover', origin: ctx.actor, ...(input.beat ? { beat: input.beat } : {}) });
      putClip(ctx, clip, { mode: input.mode, role: input.role ?? (input.kind === 'audio' ? 'voice' : 'main'), ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'resolve_job', title: 'Generated media ready', group: 'edit', ai: false, undoable: false,
    description: 'Fills every placeholder waiting on a job, on every sequence, and the hooks and script beats it was made for.',
    input: z.object({ jobId: z.string(), assetId: z.string().nullable() }),
    run(ctx, { jobId, assetId }) {
      let filled = 0;
      for (const seq of Object.values(ctx.project.sequences)) {
        for (const track of seq.tracks) {
          for (const clip of [...track.clips]) {
            if (clip.pendingJobId !== jobId) continue;
            const spare = assetId ? undefined : spareTake(clip, ctx.project.assets, jobId);
            if (spare) clip.name = spare.name;
            // Several versions were ordered at once, and another one is still being made.
            if (spare?.status === 'processing') {
              clip.pendingJobId = spare.ai!.jobId!;
              continue;
            }
            const asset = assetId ? ctx.project.assets[assetId] : spare;
            delete clip.pendingJobId;
            if (!asset) {
              clip.name = `Failed: ${clip.name}`;
              continue;
            }
            clip.assetId = asset.id;
            clip.kind = asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'image' : 'video';
            filled++;
            if (clip.timed) {
              settleTimed(clip, asset, seq.fps);
              continue;
            }
            clip.sourceIn = 0;
            // Nobody could know how loud it would be. Who asked for a certain level gets that.
            if (clip.loop !== undefined && clip.audio.volume === UNMEASURED) clip.audio.volume = backgroundLevel(ctx.project, seq, asset, clip);
            if (asset.kind !== 'image' && asset.duration && clip.loop === undefined) {
              const whole = Math.max(1, Math.round(asset.duration * exactFps(seq.fps)));
              const next = track.clips.find((c) => c.start > clip.start);
              // Keep the reserved slot, because the edit around it was timed to it. Only a spoken line may outgrow it: how long it takes to say was a guess, and cutting off its end is worse.
              clip.duration = track.role === 'voice' ? Math.min(whole, next ? next.start - clip.start : whole) : Math.min(clip.duration, whole);
            }
          }
        }
      }
      const made = assetId ? ctx.project.assets[assetId] : undefined;
      // A failed job stays on its hook or beat, so that the card can say what went wrong and offer another try.
      if (made) for (const idea of [...ctx.project.ad.hooks, ...ctx.project.ad.scripts.flatMap((s) => s.beats)]) {
        if (idea.jobId !== jobId) continue;
        const { rewritten } = idea;
        idea.jobId = null;
        delete idea.rewritten;
        const speaks = bringsVoice(made);
        if (rewritten && (made.kind === 'audio' || speaks)) continue;
        if (made.kind === 'audio') idea.voAssetId = made.id;
        else Object.assign(idea, { assetId: made.id, sourceIn: 0, ...(speaks ? { voAssetId: made.id, voPart: null, sourceOut: null, sourceNext: null } : {}) });
        filled++;
      }
      return { filled };
    },
  }),

  command({
    name: 'split_clip', title: 'Split', group: 'edit',
    description: 'Cuts clips in two at a time. Pass clipIds to cut only those, or omit them to cut every unlocked track at that point.',
    input: z.object({ at, clipIds: z.array(z.string()).optional() }),
    run(ctx, input) {
      const frame = ctx.frames(input.at);
      const ids = input.clipIds ? withPartners(ctx.seq, input.clipIds, false) : null;
      if (ids) for (const id of input.clipIds!) ctx.clip(id);
      const created: string[] = [];
      for (const track of ctx.editableTracks()) {
        const clip = track.clips.find((c) => frame > c.start && frame < clipEnd(c));
        if (!clip || (ids && !ids.has(clip.id))) continue;
        created.push(splitClip(track, clip, frame, ctx.fps, ctx.clipId)!.id);
      }
      if (!created.length) throw new CommandError(`Nothing to cut at ${input.at}s.`, 'The time must fall inside a clip, not on its edge.');
      return { newClipIds: created };
    },
  }),

  command({
    name: 'trim_clip', title: 'Trim', group: 'edit',
    description: 'Moves a clip\'s left and/or right edge, to timeline times (start, end) or by an amount (startBy, endBy; negative is earlier). With ripple, later clips close up or make room, and trimming the left edge keeps the clip where it starts.',
    input: z.object({ clipId: z.string(), start: at.optional(), end: at.optional(), startBy: z.number().optional().describe('Seconds.'), endBy: z.number().optional().describe('Seconds.'), ripple: ripple.default('none') }),
    run(ctx, input) {
      const main = ctx.clip(input.clipId);
      if ([input.start, input.end, input.startBy, input.endBy].every((v) => v === undefined)) throw new CommandError('Nothing to trim.', 'Give start or startBy, end or endBy, or one of each.');
      const headWanted = input.start === undefined ? ctx.frames(input.startBy ?? 0) : ctx.frames(input.start) - main.clip.start;
      const tailWanted = input.end === undefined ? ctx.frames(input.endBy ?? 0) : ctx.frames(input.end) - clipEnd(main.clip);
      const partners = [...withPartners(ctx.seq, [input.clipId], false)].map((id) => ctx.clip(id));
      const mode = rippleFor(ctx.seq, partners.map((p) => p.track), input.ripple);
      let head = headWanted;
      let tail = tailWanted;
      for (const { clip, track, index } of partners) {
        const room = handles(clip, clip.assetId ? ctx.project.assets[clip.assetId] : undefined, ctx.fps);
        head = Math.max(head, -room.head);
        tail = Math.min(tail, room.tail);
        if (mode === 'none') {
          const previous = track.clips[index - 1];
          const next = track.clips[index + 1];
          head = Math.max(head, (previous ? clipEnd(previous) : 0) - clip.start);
          if (next) tail = Math.min(tail, next.start - clipEnd(clip));
        }
      }
      if (main.clip.duration - head + tail < 1) throw new CommandError('That would leave nothing of the clip.', `It runs ${ctx.seconds(main.clip.start)}s to ${ctx.seconds(clipEnd(main.clip))}s. Use delete_clips to remove it.`);
      const swallowed = partners.find(({ clip }) => clip.duration - head + tail < 1);
      if (swallowed) throw new CommandError(`That would leave nothing of "${swallowed.clip.name}", which is linked to this clip.`, 'Unlink them first (link_clips with "unlink"), or trim less.');
      if (head !== headWanted || tail !== tailWanted) ctx.note('Stopped at the end of the available media or at the neighbouring clip.');

      const oldEnd = clipEnd(main.clip);
      const growth = tail - head;
      const shift = (track: Track, from: number) => {
        if (growth > 0) for (const clip of track.clips) { if (clip.start >= from) clip.start += growth; }
        else if (growth < 0) closeGap([track], from, -growth);
      };
      for (const track of ctx.editableTracks()) {
        // Right to left, and measured from each clip's own end: linked sound often ends earlier or later than its picture.
        const own = partners.filter((p) => p.track.id === track.id).sort((x, y) => y.clip.start - x.clip.start);
        for (const { clip } of own) {
          const end = clipEnd(clip);
          if (mode !== 'none' && growth > 0) shift(track, end);
          trimHead(clip, head, ctx.fps);
          trimTail(clip, tail, ctx.fps);
          if (mode !== 'none') {
            clip.start -= head;
            if (growth < 0) shift(track, end);
          }
        }
        if (!own.length && mode === 'all') shift(track, oldEnd);
        sortTrack(track);
      }
      return ctx.describe(input.clipId);
    },
  }),

  command({
    name: 'move_clips', title: 'Move', group: 'edit',
    description: 'Moves clips in time and/or to another track. "to" sets where the earliest one starts; "by" shifts them. mode "insert" reorders: it closes the hole they leave and pushes later clips on the target track.',
    input: z.object({
      clipIds,
      to: at.optional(),
      by: z.number().optional().describe('Seconds, negative is earlier.'),
      trackId: z.string().optional().describe('Destination for the first clip; others keep their relative tracks.'),
      mode: z.enum(['overwrite', 'insert', 'place']).default('overwrite'),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const ids = withPartners(seq, input.clipIds);
      const moving = [...ids].map((id) => ctx.clip(id));
      const lead = ctx.clip(input.clipIds[0]!);
      const earliest = Math.min(...moving.map((m) => m.clip.start));
      const delta = Math.max(-earliest, input.to !== undefined ? ctx.frames(input.to) - earliest : ctx.frames(input.by ?? 0));

      const destination = destinations(ctx, moving, lead, input.trackId);
      const plan = moving.map(({ clip, track }) => {
        const dest = destination(track);
        ctx.assertEditable(dest);
        return { from: track, dest, clip: clone(clip) };
      });
      const home = plan.find((m) => isKeptClosed(seq, m.dest))?.dest;
      if (home) {
        // Linked sound and titles stay out of it: they go along with the clip they lie over.
        reorder(home, plan.filter((m) => m.dest === home), delta);
        return ctx.describe(input.clipIds[0]!);
      }
      for (const { from, clip } of plan) removeClip(from, clip.id);

      if (input.mode === 'insert') {
        let start = earliest + delta;
        for (const { from, clip } of [...plan].sort((a, b) => b.clip.start - a.clip.start)) {
          closeGap([from], clipEnd(clip), clip.duration);
          if (from === plan[0]!.dest && clip.start < start) start = Math.max(0, start - clip.duration);
        }
        const length = Math.max(...plan.map((m) => clipEnd(m.clip))) - earliest;
        openGap([...new Set(plan.map((m) => m.dest))], start, length, ctx.fps, ctx.clipId);
        for (const { dest, clip } of plan) {
          clip.start = start + (clip.start - earliest);
          insertClip(dest, clip);
        }
      } else {
        for (const { dest, clip } of plan) {
          clip.start += delta;
          if (input.mode === 'place' && !isFree(dest, clip.start, clipEnd(clip))) throw new CommandError(`"${dest.name}" is occupied there.`, 'Use mode "insert" to push clips along, "overwrite" to replace them, or another track.');
        }
        for (const { dest, clip } of plan) {
          clearRange(dest, clip.start, clipEnd(clip), ctx.fps, ctx.clipId, ids);
          insertClip(dest, clip);
        }
      }
      return ctx.describe(input.clipIds[0]!);
    },
  }),

  command({
    name: 'slip_clip', title: 'Slip', group: 'edit',
    description: 'Shows a different part of the source without moving the clip or changing its length.',
    input: z.object({ clipId: z.string(), by: z.number().describe('Seconds of source; positive shows later material.') }),
    run(ctx, input) {
      for (const id of withPartners(ctx.seq, [input.clipId], false)) {
        const { clip } = ctx.clip(id);
        const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        if (!asset || asset.kind === 'image') throw new CommandError('Only video and audio clips can be slipped.');
        const limit = roundOf(asset, clip)?.round ?? Math.max(0, asset.duration - sourceSpan(clip, ctx.fps));
        const wanted = momentIn(asset, clip.sourceIn, clip) + input.by;
        const before = clone(clip);
        clip.sourceIn = Math.min(limit, Math.max(0, wanted));
        // Only this take is lined up anew. The others that stay with the clip begin where they did.
        const take = clip.takes?.find((t) => t.assetId === clip.assetId);
        if (take) take.at += clip.sourceIn - before.sourceIn;
        keepOnFilm(ctx, clip, before);
        if (Math.abs(clip.sourceIn - wanted) > 0.02) ctx.note('Reached the end of the source media.');
      }
      return { ...ctx.describe(input.clipId), sourceIn: ctx.clip(input.clipId).clip.sourceIn };
    },
  }),

  command({
    name: 'roll_edit', title: 'Roll edit', group: 'edit',
    description: 'Moves the cut between this clip and the one before it. One gets longer, the other shorter; nothing else moves. Linked sound that is cut at the same place goes along.',
    input: z.object({ clipId: z.string(), by: z.number().describe('Seconds, positive is later.') }),
    run(ctx, input) {
      const { clip, track, index } = ctx.clip(input.clipId);
      const previous = track.clips[index - 1];
      if (!previous || clipEnd(previous) !== clip.start) throw new CommandError('No clip touches the start of this one.', 'Rolling needs two clips that meet at a cut. Use trim_clip instead.');
      const before = withPartners(ctx.seq, [previous.id], false);
      const cuts = [...withPartners(ctx.seq, [clip.id], false)].flatMap((id) => {
        const found = ctx.clip(id);
        const left = found.track.clips[found.index - 1];
        return left && before.has(left.id) && clipEnd(left) === clip.start && found.clip.start === clip.start ? [{ left, right: found.clip }] : [];
      });
      const wanted = ctx.frames(input.by);
      const later = Math.min(...cuts.map(({ left, right }) => Math.min(right.duration - 1, roomIn(ctx, left).tail)));
      const earlier = Math.max(...cuts.map(({ left, right }) => Math.max(1 - left.duration, -roomIn(ctx, right).head)));
      const delta = Math.min(later, Math.max(earlier, wanted));
      if (delta !== wanted) ctx.note('Stopped at the end of the available media.');
      for (const { left, right } of cuts) {
        trimTail(left, delta, ctx.fps);
        trimHead(right, delta, ctx.fps);
      }
      return { cut: ctx.seconds(clip.start) };
    },
  }),

  command({
    name: 'slide_clip', title: 'Slide', group: 'edit',
    description: 'Moves a clip between its neighbours: the one before and the one after stretch or shrink to fill, total length unchanged. Linked sound goes along.',
    input: z.object({ clipId: z.string(), by: z.number().describe('Seconds, positive is later.') }),
    run(ctx, input) {
      const moving = [...withPartners(ctx.seq, [input.clipId], false)].map((id) => {
        const { clip, track, index } = ctx.clip(id);
        const [previous, next] = [track.clips[index - 1], track.clips[index + 1]];
        const [before, after] = [previous && clipEnd(previous) === clip.start ? previous : undefined, next?.start === clipEnd(clip) ? next : undefined];
        return {
          clip, before, after,
          earlier: Math.max(before ? 1 - before.duration : (previous ? clipEnd(previous) : 0) - clip.start, after ? -roomIn(ctx, after).head : -Infinity),
          later: Math.min(before ? roomIn(ctx, before).tail : Infinity, after ? after.duration - 1 : next ? next.start - clipEnd(clip) : Infinity),
        };
      });
      const main = moving.find(({ clip }) => clip.id === input.clipId)!;
      if (!main.before || !main.after) throw new CommandError('Sliding needs a clip touching on both sides.', 'Use move_clips instead.');
      const delta = Math.min(...moving.map((m) => m.later), Math.max(...moving.map((m) => m.earlier), ctx.frames(input.by)));
      for (const { clip, before, after } of moving) {
        if (before) trimTail(before, delta, ctx.fps);
        if (after) trimHead(after, delta, ctx.fps);
        clip.start += delta;
      }
      return ctx.describe(input.clipId);
    },
  }),

  command({
    name: 'delete_clips', title: 'Delete', group: 'edit',
    description: 'Removes clips. ripple "track" or "all" also closes the hole they leave.',
    input: z.object({ clipIds, ripple: ripple.default('none') }),
    run(ctx, input) {
      const ids = withPartners(ctx.seq, input.clipIds);
      const doomed = [...ids].map((id) => ctx.clip(id)).map(({ clip, track }) => ({ id: clip.id, start: clip.start, end: clipEnd(clip), track }));
      for (const d of doomed) removeClip(d.track, d.id);
      const mode = rippleFor(ctx.seq, doomed.map((d) => d.track), input.ripple);
      if (mode === 'track') {
        for (const d of doomed.sort((a, b) => b.start - a.start)) closeGap([d.track], d.end, d.end - d.start);
      } else if (mode === 'all') {
        // Merge what was removed into time ranges first, so a picture and its sound close one gap, not two.
        const ranges: [number, number][] = [];
        for (const d of doomed.sort((a, b) => a.start - b.start)) {
          const last = ranges[ranges.length - 1];
          if (last && d.start <= last[1]) last[1] = Math.max(last[1], d.end);
          else ranges.push([d.start, d.end]);
        }
        const blocked = new Set<string>();
        for (const [start, end] of ranges.reverse()) for (const t of closeGap(ctx.editableTracks(), end, end - start)) blocked.add(t.name);
        if (blocked.size) ctx.note(`Clips on ${[...blocked].join(', ')} still cover part of the removed time, so those tracks moved less.`);
      }
      return { deleted: doomed.map((d) => d.id) };
    },
  }),

  command({
    name: 'delete_ranges', title: 'Cut out time', group: 'edit',
    description: 'Cuts stretches of time out of the edit and closes up. The way to remove pauses, filler words or sentences: give every range in current timeline seconds in one call. Music tracks keep playing underneath unless includeMusic is true.',
    input: z.object({
      ranges: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) })).min(1).max(2000),
      includeMusic: z.boolean().default(false),
      close: z.boolean().default(true).describe('false leaves gaps instead of closing up.'),
    }),
    run: (ctx, input) => cutTime(ctx, input.ranges, input),
  }),

  command({
    name: 'close_gaps', title: 'Close gaps', group: 'edit',
    description: 'Removes empty space between clips on a track.',
    input: z.object({ trackId: z.string().optional().describe('Defaults to the main track.') }),
    run(ctx, input) {
      const track = input.trackId ? ctx.track(input.trackId) : (ctx.seq.tracks.find((t) => t.role === 'main') ?? ctx.seq.tracks[0]!);
      ctx.assertEditable(track);
      let cursor = 0;
      let closed = 0;
      for (const clip of track.clips) {
        if (clip.start > cursor) { closed++; clip.start = cursor; }
        cursor = clipEnd(clip);
      }
      return { closed, end: ctx.seconds(cursor) };
    },
  }),

  command({
    name: 'duplicate_clips', title: 'Duplicate', group: 'edit',
    description: 'Copies clips, by default straight after the originals.',
    input: z.object({ clipIds, at: at.optional(), trackId: z.string().optional().describe('Destination for the first clip; others keep their relative tracks.'), mode: z.enum(['place', 'insert', 'overwrite']).default('place') }),
    run(ctx, input) {
      const sources = [...withPartners(ctx.seq, input.clipIds)].map((id) => ctx.clip(id));
      const destination = destinations(ctx, sources, ctx.clip(input.clipIds[0]!), input.trackId);
      const start = Math.min(...sources.map((s) => s.clip.start));
      const end = Math.max(...sources.map((s) => clipEnd(s.clip)));
      const target = input.at !== undefined ? ctx.frames(input.at) : end;
      const copies = sources.map(({ clip, track }) => ({ track: destination(track), clip: clone(clip) }));
      if (input.mode === 'insert') openGap(openedBy(ctx.seq, copies.map((c) => c.track), ctx.editableTracks()), target, end - start, ctx.fps, ctx.clipId);
      const links = new Map<string, string>();
      for (const { clip, track } of copies) {
        clip.id = ctx.clipId();
        clip.start = target + (clip.start - start);
        clip.origin = ctx.actor;
        delete clip.transitionIn;
        for (const key of ['linkId', 'groupId'] as const) {
          const old = clip[key];
          if (!old) continue;
          if (!links.has(old)) links.set(old, ctx.newId(key === 'linkId' ? 'lnk' : 'grp'));
          clip[key] = links.get(old)!;
        }
        putClip(ctx, clip, { track, mode: input.mode === 'insert' ? 'overwrite' : input.mode, ...(track.role ? { role: track.role } : {}) });
      }
      return { newClipIds: copies.map((c) => c.clip.id) };
    },
  }),

  command({
    name: 'replace_media', title: 'Replace media', group: 'edit',
    description: 'Swaps the media inside clips and keeps timing, effects, animation and position. Use it to try a different shot or a new voiceover take.',
    input: z.object({ clipIds, assetId: z.string(), from: z.number().min(0).default(0).describe('Where to start in the new source, seconds.') }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      for (const id of input.clipIds) {
        const { clip, track } = ctx.clip(id);
        const before = ctx.project.assets[clip.assetId ?? ''];
        const sound = track.kind === 'audio';
        if (!canReplace(asset, sound)) throw new CommandError(sound ? `"${asset.name}" has no sound.` : `"${asset.name}" cannot be seen, and "${track.name}" is a track for pictures.`);
        const kind = sound ? 'audio' : asset.kind === 'image' ? 'image' : 'video';
        const shown = clip.takes?.some((t) => t.assetId === asset.id) ? undefined : clip.takes?.find((t) => t.assetId === clip.assetId);
        const late = clip.sourceIn - (shown?.at ?? 0);
        clip.kind = kind;
        clip.assetId = asset.id;
        clip.name = asset.name;
        delete clip.pendingJobId;
        // It was timed for something else that never came.
        if (clip.timed) clip.speed = 1;
        delete clip.timed;
        if (kind === 'image') Object.assign(clip, { sourceIn: 0, speed: 1, reversed: false, ramp: undefined });
        else {
          const span = sourceSpan(clip, ctx.fps);
          const latest = secondsIn(asset, clip) - span;
          // What a service sends back is often a picture short. The last one stays that long, which nobody sees, while everybody would see a hole.
          const hair = sound ? 0 : 0.07;
          clip.sourceIn = Math.max(0, input.from <= latest + hair ? input.from : latest);
          if (latest < -hair) {
            clip.duration = Math.max(1, Math.floor(clip.duration * (asset.duration / span)));
            ctx.note(`"${asset.name}" is only ${asset.duration.toFixed(2)}s, so the clip got shorter.`);
          }
        }
        // Of the versions that stay with the clip, it takes the place of the one that was there.
        if (shown) Object.assign(shown, { assetId: asset.id, at: clip.sourceIn - late });
        const inOther = before && carryWords(ctx.project, ctx.transcripts, before, asset);
        if (inOther) for (const word of wordsOver(ctx.seq, clip, ctx.fps)) if (word.ref) word.ref = inOther(word.ref) ?? word.ref;
      }
      return { replaced: input.clipIds };
    },
  }),

  command({
    name: 'set_speed', title: 'Change speed', group: 'edit',
    description: 'Changes playback speed, reverses, or applies a speed ramp. keep "content" plays the same footage in more or less time; keep "duration" fills the same slot with more or less footage.',
    input: z.object({
      clipId: z.string(),
      speed: z.number().min(0.05).max(20).optional(),
      ramp: z.union([z.enum(RAMPS.map((r) => r.id) as [string, ...string[]]), z.array(z.object({ t: z.number().min(0).max(1), speed: z.number().min(0.05).max(20) })).min(2).max(24), z.null()]).optional().describe(`Custom points, null to remove the ramp, or a preset. ${RAMPS.map((r) => `${r.id}: ${r.about}`).join(' ')}`),
      moment: z.number().min(0).optional().describe('Second on the timeline, inside the clip. The moment a ramp is made for, such as the slow part of hero, is laid on the picture that is there now: a flip, a pour, a smile. Look at the footage first to find it. Without "ramp" it moves the ramp the clip has.'),
      reversed: z.boolean().optional(),
      preservePitch: z.boolean().optional(),
      keep: z.enum(['content', 'duration']).default('content'),
      ripple: ripple.default('track'),
    }),
    run(ctx, input) {
      const { clip, track, index } = ctx.clip(input.clipId);
      if (clip.kind !== 'video' && clip.kind !== 'audio' && clip.kind !== 'sequence') throw new CommandError(`A ${clip.kind} clip has no speed.`, 'Change its length with trim_clip.');
      const oldSpan = sourceSpan(clip, ctx.fps);
      const oldEnd = clipEnd(clip);
      const before = clone(clip);
      if (input.reversed !== undefined) clip.reversed = input.reversed;
      if (input.preservePitch !== undefined) clip.preservePitch = input.preservePitch;
      if (input.speed !== undefined) {
        clip.speed = clampSpeed(input.speed);
        delete clip.ramp;
      }
      if (input.ramp === null) delete clip.ramp;
      else if (input.ramp !== undefined) clip.ramp = typeof input.ramp === 'string' ? clone(RAMPS.find((r) => r.id === input.ramp)!.points) : [...input.ramp].sort((a, b) => a.t - b.t);
      if (input.speed === undefined && input.ramp === undefined && input.moment === undefined) {
        keepOnFilm(ctx, clip, before);
        return ctx.describe(clip.id);
      }

      const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
      const next = track.clips[index + 1];
      const mode = rippleFor(ctx.seq, [track], input.ripple);
      const room = mode === 'none' && next ? next.start - clip.start : Infinity;
      const lengthOf = (c: Clip): number => {
        const perFrame = consumed(c, c.duration, ctx.fps) / c.duration;
        const wanted = input.keep === 'content' ? Math.max(1, Math.round(oldSpan / perFrame)) : c.duration;
        return asset?.duration ? Math.min(wanted, Math.max(1, Math.floor((secondsIn(asset, c) - c.sourceIn) / perFrame + 1e-3))) : wanted;
      };
      const missed = input.moment === undefined ? 0 : layMoment(ctx, clip, before, input.moment, (c) => Math.min(room, lengthOf(c)));
      if (missed > 0.1) ctx.note(`The moment of the ramp lies ${missed.toFixed(1)} s of footage away from that picture. ${input.keep === 'duration' ? 'Keep the footage instead of the length to get there.' : 'Nearer is not possible here.'}`);
      let duration = lengthOf(clip);
      if (duration > room) {
        duration = room;
        ctx.note('Cut short by the next clip. Use ripple "track" to push it along.');
      }
      const change = duration - clip.duration;
      if (mode !== 'none' && change) {
        const tracks = mode === 'all' ? ctx.editableTracks() : [track];
        if (change > 0) for (const t of tracks) for (const c of t.clips) if (c.start >= oldEnd) c.start += change;
        clip.duration = duration;
        if (change < 0) closeGap(tracks, oldEnd, -change);
      } else clip.duration = duration;
      keepOnFilm(ctx, clip, before);
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'freeze_frame', title: 'Freeze frame', group: 'edit',
    description: 'Holds one frame of a video clip, pushing the rest later. Good for a label, a reaction or a price reveal.',
    input: z.object({ clipId: z.string(), at, seconds: z.number().min(0.1).max(30).default(1) }),
    run(ctx, input) {
      const { clip, track } = ctx.clip(input.clipId);
      const frame = ctx.frames(input.at);
      if (clip.kind !== 'video') throw new CommandError('Only video clips can be frozen.');
      if (frame < clip.start || frame >= clipEnd(clip)) throw new CommandError(`${input.at}s is not inside that clip.`, `It runs ${ctx.seconds(clip.start)}s to ${ctx.seconds(clipEnd(clip))}s.`);
      const time = sourceTimeAt(clip, frame - clip.start, ctx.fps);
      const length = Math.max(1, ctx.frames(input.seconds));
      // Everything that was moving stops where it is.
      const still = clone(clipAtFrame(clip, frame - clip.start));
      openGap(openedBy(ctx.seq, [track], ctx.editableTracks()), frame, length, ctx.fps, ctx.clipId);
      Object.assign(still, { id: ctx.clipId(), name: `${clip.name} (freeze)`, start: frame, duration: length, sourceIn: time, speed: 0, reversed: false, keyframes: {}, origin: ctx.actor });
      for (const key of ['ramp', 'linkId', 'transitionIn', 'transitionOut', 'motionIn', 'motionOut'] as const) delete still[key];
      still.audio.muted = true;
      insertClip(track, still);
      return ctx.describe(still.id);
    },
  }),

  command({
    name: 'detach_audio', title: 'Detach audio', group: 'edit',
    description: 'Splits a video clip\'s sound onto its own audio track so it can be cut separately (J and L cuts). They stay linked until unlinked.',
    input: z.object({ clipId: z.string(), linked: z.boolean().default(true) }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
      if (clip.kind !== 'video' || !asset?.hasAudio) throw new CommandError('This clip has no sound to detach.');
      const [there] = clip.audio.muted ? soundsOf(ctx.seq, ctx.project.assets, clip) : [];
      if (there) throw new CommandError(`The sound of "${clip.name}" is on "${there.track.name}" already.`, `It is the clip ${there.clip.id}.`);
      const sound = makeClip('audio', {
        id: ctx.clipId(), name: clip.name, assetId: asset.id, start: clip.start, duration: clip.duration, sourceIn: clip.sourceIn,
        speed: clip.speed, reversed: clip.reversed, preservePitch: clip.preservePitch, audio: { ...clip.audio }, origin: ctx.actor,
        ...(clip.ramp ? { ramp: clone(clip.ramp) } : {}),
      });
      const volume = clip.keyframes['audio.volume'];
      if (volume) {
        sound.keyframes['audio.volume'] = clone(volume);
        delete clip.keyframes['audio.volume'];
      }
      clip.audio.muted = true;
      sound.audio.muted = false;
      if (input.linked) clip.linkId = sound.linkId = ctx.newId('lnk');
      putClip(ctx, sound, { role: 'voice', mode: 'place' });
      return ctx.describe(sound.id);
    },
  }),

  command({
    name: 'link_clips', title: 'Link or group', group: 'edit',
    description: 'Ties clips together so they move as one, or releases them. "link" is for picture with its own sound; "group" for a set such as a lower third.',
    input: z.object({ clipIds, action: z.enum(['link', 'unlink', 'group', 'ungroup']) }),
    run(ctx, input) {
      const id = input.action === 'link' ? ctx.newId('lnk') : ctx.newId('grp');
      const key = input.action.endsWith('link') ? 'linkId' : 'groupId';
      const removing = input.action.startsWith('un');
      for (const clipId of removing ? withPartners(ctx.seq, input.clipIds) : input.clipIds) {
        const { clip } = ctx.clip(clipId);
        if (removing) delete clip[key];
        else clip[key] = id;
      }
      return { ok: true };
    },
  }),

  command({
    name: 'nest_clips', title: 'Nest', group: 'edit',
    description: 'Folds clips into their own sequence that behaves as one clip, so effects and motion apply to the whole.',
    input: z.object({ clipIds, name: z.string().default('Nested') }),
    run(ctx, input) {
      const { seq } = ctx;
      const chosen = [...withPartners(seq, input.clipIds)].map((id) => ctx.clip(id));
      const start = Math.min(...chosen.map((c) => c.clip.start));
      const end = Math.max(...chosen.map((c) => clipEnd(c.clip)));
      const nested = makeSequence({ id: ctx.newId('seq'), name: input.name, width: seq.width, height: seq.height, fps: seq.fps, background: '#00000000', tracks: [], createdAt: ctx.now });
      for (const track of seq.tracks) {
        const own = chosen.filter((c) => c.track.id === track.id).map((c) => clone(c.clip));
        if (!own.length) continue;
        const copy = makeTrack(track.kind, { ...clone({ ...track, clips: [] }), id: ctx.newId('trk') });
        copy.clips = own.map((c) => ({ ...c, start: c.start - start })).sort((a, b) => a.start - b.start);
        nested.tracks.push(copy);
      }
      const hasPicture = nested.tracks.some((t) => t.kind === 'video');
      if (!hasPicture) throw new CommandError('Nesting needs at least one picture clip.');
      const home = chosen.find((c) => c.track.kind === 'video')!.track;
      for (const { track, clip } of chosen) removeClip(track, clip.id);
      ctx.project.sequences[nested.id] = nested;
      const clip = makeClip('sequence', { id: ctx.clipId(), name: input.name, sequenceId: nested.id, start, duration: end - start, origin: ctx.actor });
      clearRange(home, start, end, ctx.fps, ctx.clipId);
      insertClip(home, clip);
      return { ...ctx.describe(clip.id), sequenceId: nested.id };
    },
  }),
];
