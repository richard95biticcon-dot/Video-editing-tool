/** Tracks, markers and sequences. */
import { z } from 'zod';
import { handedOn } from '../built';
import { seatCaptions } from '../captionSeat';
import { mainTrack } from '../closed';
import { ASPECTS, aspectOf, makeSequence } from '../defaults';
import { PLATFORMS } from '../marketing/platforms';
import { forgetRemarks, remarksOf } from '../notes';
import { areaFor, captionsCovered, placementsFor } from '../safe';
import { captionsOf } from '../seams';
import { exactFps } from '../time';
import { allClips, clipEnd, findClip, holdsSequence, sequenceDuration, untie } from '../timeline';
import type { Marker, Put, Sequence } from '../types';
import { clone } from '../util';
import { freeName, inShape, sameShape } from '../versions';
import { playInto } from './buses';
import { command, CommandError, type CommandContext } from './define';
import { goesInRow, putCopy, putInRow } from './edit';
import { receiveCaptions } from './graphics';
import { NOTE_COLOR } from './notes';
import { bringScenes } from './readyScenes';
import { refit } from './reshape';
import { cutBeside, leadersOf, makeRoom } from './room';
import { at, hex, trackRole } from './schemas';

/** Seconds that pass at most between a cut and the first word after it. */
const BREATH = 0.35;

/** A chapter begins with its first shot, not with the first word in it. A card at a later frame would let that shot flash up. */
function cutBefore(seq: Sequence, at: number, most: number): number {
  const shot = mainTrack(seq)?.clips.find((c) => c.start <= at && clipEnd(c) > at);
  return shot && at - shot.start <= most ? shot.start : at;
}

export const aspect = z.enum(Object.keys(ASPECTS) as [string, ...string[]]).describe('9:16 Reels/TikTok/Shorts, 4:5 and 1:1 feed, 16:9 YouTube, 2:3 Pinterest.');
const frameSize = z.number().int().min(16).max(8192);
const fps = z.union([z.literal(23.976), z.literal(24), z.literal(25), z.literal(29.97), z.literal(30), z.literal(50), z.literal(59.94), z.literal(60)]);
const MARKER_COLORS: Record<Marker['kind'], string> = { note: '#5aa9ff', chapter: '#2fcfc0', beat: '#ff7ab8', todo: '#ffb020', feedback: NOTE_COLOR };

/** A copy that shares nothing with the original: fresh ids for every track, clip, effect, link and group. */
export function copySequence(source: Sequence, newId: (prefix: 'seq' | 'trk' | 'clp' | 'fx' | 'lnk' | 'grp' | 'mrk') => string, now: number): Sequence {
  const copy = clone(source);
  copy.id = newId('seq');
  copy.createdAt = now;
  forgetRemarks(copy);
  // What somebody has put where is known in the copy as well.
  const put: Record<string, Put> = {};
  const renamed = (old: string, id: string): string => {
    if (source.put?.[old]) put[id] = { ...source.put[old], taken: true };
    return id;
  };
  const ids = new Map<string, string>();
  const renew = (old: string, prefix: 'lnk' | 'grp') => {
    if (!ids.has(old)) ids.set(old, newId(prefix));
    return ids.get(old)!;
  };
  for (const marker of copy.markers) marker.id = newId('mrk');
  for (const track of copy.tracks) {
    track.id = renamed(track.id, newId('trk'));
    for (const clip of track.clips) {
      clip.id = renamed(clip.id, newId('clp'));
      if (clip.linkId) clip.linkId = renew(clip.linkId, 'lnk');
      if (clip.groupId) clip.groupId = renew(clip.groupId, 'grp');
      for (const effect of clip.effects) {
        const old = effect.id;
        effect.id = newId('fx');
        for (const path of Object.keys(clip.keyframes)) {
          if (!path.startsWith(`effects.${old}.`)) continue;
          clip.keyframes[path.replace(old, effect.id)] = clip.keyframes[path]!;
          delete clip.keyframes[path];
        }
      }
    }
  }
  if (Object.keys(put).length) copy.put = put;
  else delete copy.put;
  return copy;
}

/** Changes the frame rate while keeping every clip at the same time in seconds. */
export function conformFps(seq: Sequence, next: number): void {
  if (next === seq.fps) return;
  const ratio = exactFps(next) / exactFps(seq.fps);
  const at = (frame: number) => Math.round(frame * ratio);
  for (const track of seq.tracks) {
    for (const clip of track.clips) {
      const end = at(clipEnd(clip));
      clip.start = at(clip.start);
      clip.duration = Math.max(1, end - clip.start);
      for (const keys of Object.values(clip.keyframes)) for (const key of keys) key.t = at(key.t);
      for (const m of [clip.motionIn, clip.motionOut, clip.motionLoop]) if (m) m.duration = Math.max(1, at(m.duration));
      for (const t of [clip.transitionIn, clip.transitionOut]) if (t) t.duration = Math.max(1, at(t.duration));
      clip.audio.fadeIn = at(clip.audio.fadeIn);
      clip.audio.fadeOut = at(clip.audio.fadeOut);
    }
    // Very short clips can round onto their neighbour; push the later one along by that frame.
    let cursor = 0;
    for (const clip of track.clips) {
      if (clip.start < cursor) {
        clip.duration = Math.max(1, clipEnd(clip) - cursor);
        clip.start = cursor;
      }
      cursor = clipEnd(clip);
    }
  }
  for (const marker of seq.markers) { marker.at = at(marker.at); marker.duration = at(marker.duration); }
  if (seq.inPoint !== null) seq.inPoint = at(seq.inPoint);
  if (seq.outPoint !== null) seq.outPoint = at(seq.outPoint);
  seq.fps = next;
}

/** Adds a copy to the project. It knows what it was made from, and a copy of an ad is an ad as well. */
export function addCopy(ctx: CommandContext, source: Sequence, copy: Sequence): void {
  const { sequences, ad } = ctx.project;
  const shape = aspectOf(copy.width, copy.height);
  Object.assign(copy, { madeFrom: source.id, built: { ...handedOn(source, copy), took: { ...source.edition } } });
  if (!sameShape(source, copy)) delete copy.put;
  if (copy.variant) Object.assign(copy.variant, { parentId: source.id, aspect: shape });
  sequences[copy.id] = copy;
  const listed = ad.variants.find((v) => v.sequenceId === source.id);
  if (listed) ad.variants.push({ ...listed, id: ctx.newId('var'), name: copy.name, aspect: shape, sequenceId: copy.id });
}

/** Puts a timeline that was just made in the place of an older one, and takes over what belongs to that place: its name and tag, the texts for the post, its cover, and what people have said about it. */
export function takePlace(ctx: CommandContext, next: Sequence, old: Sequence): Sequence {
  const { sequences, ad } = ctx.project;
  const { id, name, createdAt, markers, madeFrom, variant, placement, clearOf, runsAs, posts, episode, verdicts, cover } = clone(old);
  delete sequences[next.id];
  ad.variants = ad.variants.filter((v) => v.sequenceId !== next.id);
  sequences[id] = {
    ...next, id, name, createdAt, markers: [...next.markers.filter((m) => !m.feedback), ...markers.filter((m) => m.feedback)].sort((a, b) => a.at - b.at),
    ...(madeFrom ? { madeFrom } : {}), ...(variant ? { variant } : {}), ...(placement ? { placement } : {}), ...(clearOf ? { clearOf } : {}), ...(runsAs ? { runsAs } : {}), ...(posts ? { posts } : {}), ...(episode ? { episode } : {}), ...(verdicts ? { verdicts } : {}), ...(cover ? { cover } : {}),
  };
  ctx.copied.add(id);
  return sequences[id];
}

/** After its shape, when that is what makes the copy different. */
function copyName(source: Sequence, copy: Sequence): string {
  const [from, to] = [aspectOf(source.width, source.height), aspectOf(copy.width, copy.height)];
  const named = inShape(source.name, from, to);
  return named !== source.name ? named : `${source.name} ${from === to ? 'copy' : to}`;
}

export const structureCommands = [
  command({
    name: 'add_track', title: 'Add track', group: 'track',
    description: 'Adds a video or audio track. Video tracks stack upward: later ones cover earlier ones. Placing a clip already creates tracks when needed, so this is rarely necessary.',
    input: z.object({ kind: z.enum(['video', 'audio']), role: trackRole.optional(), name: z.string().max(60).optional(), index: z.number().int().min(0).optional().describe('0 = bottom of the stack.') }),
    run(ctx, input) {
      const track = ctx.newTrack(input.kind, { ...(input.role && { role: input.role }), ...(input.name && { name: input.name }) });
      const videoCount = ctx.seq.tracks.filter((t) => t.kind === 'video').length;
      const [lo, hi] = input.kind === 'video' ? [0, videoCount] : [videoCount, ctx.seq.tracks.length];
      ctx.seq.tracks.splice(input.index === undefined ? hi : Math.min(hi, Math.max(lo, lo + input.index)), 0, track);
      return { trackId: track.id };
    },
  }),

  command({
    name: 'set_track', title: 'Change track', group: 'track',
    description: 'Changes a track: level, pan, mute, solo, hide, name, lock, and ducking. Duck music so it drops automatically whenever someone speaks. aiLocked protects a track from AI edits while the user can still work on it.',
    input: z.object({
      trackId: z.string(),
      name: z.string().max(60).optional(), role: trackRole.nullable().optional(),
      muted: z.boolean().optional(), solo: z.boolean().optional(), hidden: z.boolean().optional(),
      locked: z.boolean().optional(), aiLocked: z.boolean().optional(),
      volume: z.number().min(-60).max(12).optional().describe('dB.'), pan: z.number().min(-1).max(1).optional(),
      duck: z.object({ enabled: z.boolean(), amount: z.number().min(0).max(40).describe('dB of reduction under speech.'), attack: z.number().min(0.01).max(2), release: z.number().min(0.01).max(4) }).partial().optional(),
      height: z.number().min(24).max(300).optional(),
      group: z.string().nullable().optional().describe('Sound group it plays into: "voice", "music", "effects" or the id of another one. null = by what lies on it.'),
    }),
    run(ctx, { trackId, role, duck, group, ...v }) {
      const track = ctx.track(trackId);
      if (ctx.actor === 'ai' && (track.locked || track.aiLocked)) ctx.assertEditable(track);
      for (const [key, value] of Object.entries(v)) if (value !== undefined) (track as unknown as Record<string, unknown>)[key] = value;
      if (duck) Object.assign(track.duck, duck);
      if (group !== undefined) playInto(ctx, track, group);
      if (role === null) delete track.role;
      else if (role) track.role = role;
      return { trackId };
    },
  }),

  command({
    name: 'remove_track', title: 'Remove track', group: 'track',
    description: 'Deletes a track and everything on it.',
    input: z.object({ trackId: z.string() }),
    run(ctx, input) {
      const track = ctx.track(input.trackId);
      ctx.assertEditable(track);
      if (track.kind === 'video' && ctx.seq.tracks.filter((t) => t.kind === 'video').length === 1) throw new CommandError('A sequence needs at least one video track.');
      ctx.seq.tracks.splice(ctx.seq.tracks.indexOf(track), 1);
      return { removedClips: track.clips.length };
    },
  }),

  command({
    name: 'move_track', title: 'Reorder tracks', group: 'track',
    description: 'Moves a track up or down in the stack. index counts within its kind; for video 0 is the bottom layer.',
    input: z.object({ trackId: z.string(), index: z.number().int().min(0) }),
    run(ctx, input) {
      const track = ctx.track(input.trackId);
      const { tracks } = ctx.seq;
      const same = tracks.filter((t) => t.kind === track.kind && t.id !== track.id);
      const others = tracks.filter((t) => t.kind !== track.kind);
      same.splice(Math.min(same.length, input.index), 0, track);
      ctx.seq.tracks = track.kind === 'video' ? [...same, ...others] : [...others, ...same];
      return { trackId: track.id };
    },
  }),

  command({
    name: 'add_marker', title: 'Add marker', group: 'sequence',
    description: 'Drops a marker on the timeline: a note, chapter, music beat, or to-do for the user. Chapters go into the exported file, and the export window has them as a list of times for under the video: give each a short name, where a new subject begins. YouTube shows them from three on, each at least 10 seconds long. Markers stay with their moment when something before them is cut, moved or put in, and a chapter goes when all of it is cut out.',
    input: z.object({ at, name: z.string().max(300).default(''), kind: z.enum(['note', 'chapter', 'beat', 'todo']).default('note'), color: hex.optional(), duration: z.number().min(0).max(7200).default(0) }),
    run(ctx, input) {
      const at = ctx.frames(input.at);
      const marker = { id: ctx.newId('mrk'), at: input.kind === 'chapter' ? cutBefore(ctx.seq, at, ctx.frames(BREATH)) : at, duration: ctx.frames(input.duration), name: input.name, color: input.color ?? MARKER_COLORS[input.kind], kind: input.kind };
      ctx.seq.markers.push(marker);
      ctx.seq.markers.sort((a, b) => a.at - b.at);
      return { markerId: marker.id };
    },
  }),

  command({
    name: 'set_marker', title: 'Edit marker', group: 'sequence',
    description: 'Moves, renames or recolours a marker.',
    input: z.object({ markerId: z.string(), at: at.optional(), name: z.string().max(300).optional(), color: hex.optional(), kind: z.enum(['note', 'chapter', 'beat', 'todo']).optional(), duration: z.number().min(0).max(7200).optional() }),
    run(ctx, input) {
      const marker = ctx.seq.markers.find((m) => m.id === input.markerId);
      if (!marker) throw new CommandError(`No marker "${input.markerId}".`);
      if (marker.feedback) throw new CommandError(`"${input.markerId}" is a note.`, 'Change it with set_note.');
      if (input.at !== undefined) marker.at = ctx.frames(input.at);
      if (input.duration !== undefined) marker.duration = ctx.frames(input.duration);
      if (input.name !== undefined) marker.name = input.name;
      const { kind = marker.kind } = input;
      // Each kind has a colour, until somebody chooses another.
      if (input.color) marker.color = input.color;
      else if (marker.color === MARKER_COLORS[marker.kind]) marker.color = MARKER_COLORS[kind];
      marker.kind = kind;
      ctx.seq.markers.sort((a, b) => a.at - b.at);
      return { markerId: marker.id };
    },
  }),

  command({
    name: 'remove_markers', title: 'Remove markers', group: 'sequence',
    description: 'Removes markers by id, or all of one kind, or all. The notes of people (add_note) only go when they are named.',
    input: z.object({ markerIds: z.array(z.string()).optional(), kind: z.enum(['note', 'chapter', 'beat', 'todo']).optional() }),
    run(ctx, input) {
      const before = ctx.seq.markers.length;
      ctx.seq.markers = ctx.seq.markers.filter((m) => (input.markerIds ? !input.markerIds.includes(m.id) : input.kind ? m.kind !== input.kind : m.feedback));
      return { removed: before - ctx.seq.markers.length };
    },
  }),

  command({
    name: 'set_range', title: 'Set in/out', group: 'sequence',
    description: 'Sets the in and out points used for looping and for exporting only part of the sequence. null clears one.',
    input: z.object({ in: at.nullable().optional(), out: at.nullable().optional() }),
    run(ctx, input) {
      if (input.in !== undefined) ctx.seq.inPoint = input.in === null ? null : ctx.frames(input.in);
      if (input.out !== undefined) ctx.seq.outPoint = input.out === null ? null : ctx.frames(input.out);
      const { inPoint, outPoint } = ctx.seq;
      if (inPoint !== null && outPoint !== null && outPoint <= inPoint) {
        // Setting one end past the other means the user is starting a new range.
        if (input.in !== undefined) ctx.seq.outPoint = null;
        else ctx.seq.inPoint = null;
      }
      return { in: ctx.seq.inPoint === null ? null : ctx.seconds(ctx.seq.inPoint), out: ctx.seq.outPoint === null ? null : ctx.seconds(ctx.seq.outPoint) };
    },
  }),

  command({
    name: 'create_sequence', title: 'New sequence', group: 'sequence',
    description: 'Creates an empty sequence and opens it.',
    input: z.object({ name: z.string().max(200), aspect: aspect.default('9:16'), width: frameSize.optional(), height: frameSize.optional(), fps: fps.default(30), activate: z.boolean().default(true) }),
    run(ctx, input) {
      const size = ASPECTS[input.aspect]!;
      const seq = makeSequence({ id: ctx.newId('seq'), name: input.name, width: input.width ?? size.width, height: input.height ?? size.height, fps: input.fps, createdAt: ctx.now });
      for (const track of seq.tracks) track.id = ctx.newId('trk');
      ctx.project.sequences[seq.id] = seq;
      if (input.activate) ctx.project.activeSequenceId = seq.id;
      return { sequenceId: seq.id };
    },
  }),

  command({
    name: 'duplicate_sequence', title: 'Duplicate sequence', group: 'sequence',
    description: 'Copies a sequence, optionally into another aspect ratio. The safe way to try a different version: the original stays untouched. In another shape, texts move clear of the app buttons and footage keeps showing what it showed; run auto_reframe afterwards when people are cut off, or show_whole when upright footage went into a wide frame. update_versions brings later changes into the copy.',
    input: z.object({ sequenceId: z.string().optional(), name: z.string().max(200).optional(), aspect: aspect.optional(), activate: z.boolean().default(true) }),
    run(ctx, input) {
      const source = ctx.sequence(input.sequenceId);
      const copy = copySequence(source, ctx.newId, ctx.now);
      const size = input.aspect ? ASPECTS[input.aspect]! : null;
      if (size) Object.assign(copy, { width: size.width, height: size.height });
      delete copy.asShot;
      copy.name = freeName(ctx.project, input.name ?? copyName(source, copy));
      // This may be where they are worked through. In another shape the spots in the picture would be wrong.
      if (sameShape(source, copy)) copy.markers.push(...clone(remarksOf(source)).map((m) => ({ ...m, id: ctx.newId('mrk') })));
      addCopy(ctx, source, copy);
      refit(ctx, copy, copy.tracks.flatMap((t) => t.clips), source);
      if (input.activate) ctx.project.activeSequenceId = copy.id;
      return { sequenceId: copy.id, name: copy.name };
    },
  }),

  command({
    name: 'set_sequence', title: 'Sequence settings', group: 'sequence',
    description: 'Changes a sequence (a timeline): its name, to rename it, shape or format (aspect, such as 9:16 upright, 1:1 square or 16:9 wide) or size, frame rate, background colour, loudness target, master level, the ad placement whose safe zones are shown, the text and caption that go with the post, or the number of a podcast episode. For another shape beside this one use duplicate_sequence with an aspect.',
    input: z.object({
      sequenceId: z.string().optional(),
      name: z.string().min(1).max(200).optional(),
      aspect: aspect.optional(), width: frameSize.optional(), height: frameSize.optional(),
      fps: fps.optional(), background: hex.optional(),
      loudness: z.number().min(-30).max(-6).optional().describe('LUFS; -14 suits social platforms.'),
      masterVolume: z.number().min(-60).max(12).optional(),
      placement: z.string().nullable().optional().describe('Placement id, e.g. from the platform list.'),
      clearOf: z.array(z.string()).max(12).optional().describe('Platforms whose buttons it keeps clear of besides those it is for anyway, such as pinterest.'),
      runsAs: z.enum(['ad', 'post']).nullable().optional().describe('Whether it runs as an ad or as a normal post. The apps cover more of an ad: a longer text and a button. null goes by the project.'),
      posts: z.record(z.string().max(40), z.object({ title: z.string().max(200).default(''), text: z.string().max(5000).default('') })).optional().describe('What to write beside the video when it is posted, by platform: tiktok, instagram, youtube, linkedin, x, facebook (for Meta ads too: title is the headline, text the primary text), snapchat (title is the brand, text the headline), pinterest, podcast (the name of the episode and its show notes). Platforms you leave out keep theirs. Give all ads of one script the same texts. The person copies them beside the exported file.'),
      episode: z.object({ number: z.number().int().min(1).max(99_999).nullable(), season: z.number().int().min(1).max(999).nullable() }).partial().optional().describe('Of a podcast.'),
    }),
    run(ctx, input) {
      const seq = ctx.sequence(input.sequenceId);
      if (input.posts) seq.posts = { ...seq.posts, ...input.posts };
      if (input.episode) {
        const { number = seq.episode?.number, season = seq.episode?.season } = input.episode;
        if (number ?? season) seq.episode = { ...(number ? { number } : {}), ...(season ? { season } : {}) };
        else delete seq.episode;
      }
      const before = aspectOf(seq.width, seq.height);
      const was = { width: seq.width, height: seq.height };
      if (input.aspect ?? input.width ?? input.height ?? input.fps ?? input.placement) delete seq.asShot;
      if (input.aspect) Object.assign(seq, { width: ASPECTS[input.aspect]!.width, height: ASPECTS[input.aspect]!.height });
      if (input.width) seq.width = input.width;
      if (input.height) seq.height = input.height;
      refit(ctx, seq, seq.tracks.flatMap((t) => t.clips), was);
      if (input.fps) conformFps(seq, input.fps);
      if (input.background) seq.background = input.background;
      if (input.loudness !== undefined) seq.loudness = input.loudness;
      if (input.masterVolume !== undefined) seq.masterVolume = input.masterVolume;
      if (input.placement === null) delete seq.placement;
      else if (input.placement) {
        if (!placementsFor(seq).some((p) => p.id === input.placement)) throw new CommandError(`"${input.placement}" does not take ${aspectOf(seq.width, seq.height)} video.`, `Placements for this shape: ${placementsFor(seq).map((p) => `${p.id} (${p.name})`).join(', ') || 'none'}.`);
        seq.placement = input.placement;
      }
      if (input.clearOf) {
        const strange = input.clearOf.find((id) => !PLATFORMS.some((p) => p.id === id));
        if (strange) throw new CommandError(`There is no platform "${strange}".`, `The platforms are ${PLATFORMS.map((p) => p.id).join(', ')}.`);
        seq.clearOf = [...new Set(input.clearOf)];
        if (!seq.clearOf.length) delete seq.clearOf;
      }
      if (input.runsAs === null) delete seq.runsAs;
      else if (input.runsAs) seq.runsAs = input.runsAs;
      if (input.runsAs !== undefined || input.clearOf) seatCaptions(ctx.project, seq);
      const captions = input.placement || input.runsAs ? captionsOf(seq) : undefined;
      if (captions && captionsCovered(captions.captionStyle!, seq, areaFor(ctx.project, seq))) {
        ctx.note(`The app would cover the captions there. ${ctx.actor === 'ai' ? 'place_captions moves them' : '"Put them in the clear" in the Captions panel, under Style, moves them'}.`);
      }
      const shape = aspectOf(seq.width, seq.height);
      const named = inShape(seq.name, before, shape);
      if (input.name) seq.name = input.name;
      else if (named !== seq.name) seq.name = freeName(ctx.project, named);
      if (seq.variant) seq.variant.aspect = shape;
      return { sequenceId: seq.id, width: seq.width, height: seq.height, fps: seq.fps };
    },
  }),

  command({
    name: 'activate_sequence', title: 'Open sequence', group: 'sequence', undoable: false,
    description: 'Opens another sequence, in front of the person as well. Edits work on the open one; those that name clips of another one work there without opening it.',
    input: z.object({ sequenceId: z.string() }),
    run(ctx, input) {
      const seq = ctx.sequence(input.sequenceId);
      ctx.project.activeSequenceId = seq.id;
      return { name: seq.name, seconds: Math.round((sequenceDuration(seq) / exactFps(seq.fps)) * 100) / 100 };
    },
  }),

  command({
    name: 'delete_sequence', title: 'Delete sequence', group: 'sequence',
    description: 'Deletes a sequence. The last one cannot be deleted, nor one that is nested inside another.',
    input: z.object({ sequenceId: z.string() }),
    run(ctx, input) {
      const seq = ctx.sequence(input.sequenceId);
      const others = Object.values(ctx.project.sequences).filter((s) => s.id !== seq.id);
      // A scene is a piece of a timeline, also when its clip is gone. What stays has to be one to work on.
      const whole = others.filter((s) => !s.scene);
      if (!whole.length) throw new CommandError('This is the only sequence.', 'Create another one first.');
      const user = others.find((s) => s.tracks.some((t) => t.clips.some((c) => c.sequenceId === seq.id)));
      if (user) throw new CommandError(`"${seq.name}" is used inside "${user.name}".`, 'Remove it from there first.');
      if (ctx.actor === 'ai' && seq.tracks.some((t) => (t.locked || t.aiLocked) && t.clips.length)) throw new CommandError(`"${seq.name}" has tracks the user protected.`, 'Ask before deleting it.');
      delete ctx.project.sequences[seq.id];
      if (ctx.project.activeSequenceId === seq.id) ctx.project.activeSequenceId = whole.sort((a, b) => b.createdAt - a.createdAt)[0]!.id;
      ctx.project.ad.variants = ctx.project.ad.variants.filter((v) => v.sequenceId !== seq.id);
      for (const c of ctx.project.clip.candidates) if (c.sequenceId === seq.id) { c.sequenceId = null; c.status = 'kept'; }
      return { deleted: seq.id };
    },
  }),

  command({
    name: 'paste_clips', title: 'Paste', group: 'edit', ai: false,
    description: 'Puts copied clips on the open sequence. "from" is the sequence they were copied from, holding only those clips, so a copy survives deleting the original and works across sequences with other frame rates. "sequences" are those nested in them, for when they are not there any more.',
    input: z.object({
      from: z.custom<Sequence>((v) => typeof v === 'object' && v !== null && 'tracks' in v),
      sequences: z.record(z.string(), z.custom<Sequence>((v) => typeof v === 'object' && v !== null && 'tracks' in v)).default({}),
      at,
      mode: z.enum(['place', 'insert', 'overwrite']).default('place'),
    }),
    run(ctx, input) {
      const source = copySequence(input.from, ctx.newId, ctx.now);
      conformFps(source, ctx.fps);
      const found = source.tracks.flatMap((track, i) => track.clips.map((clip, j) => ({ clip, track, originalTrackId: input.from.tracks[i]!.id, joined: j > 0 && clipEnd(track.clips[j - 1]!) === clip.start })));
      if (!found.length) throw new CommandError('There is nothing to paste.', 'Select clips and copy them first.');
      const brought = Object.values(input.sequences).filter(({ id }) => !ctx.project.sequences[id]).map(clone);
      for (const seq of brought) ctx.project.sequences[seq.id] = seq;
      for (const { clip } of [...found, ...brought.flatMap(allClips)]) {
        const inner = ctx.project.sequences[clip.sequenceId ?? ''];
        if (inner && (inner.id === ctx.seq.id || holdsSequence(ctx.project, inner, ctx.seq.id))) throw new CommandError(`"${clip.name}" shows this timeline, so it cannot lie in it as well.`, 'Paste it on another one.');
        if ((clip.assetId && !ctx.project.assets[clip.assetId]) || (clip.sequenceId && !ctx.project.sequences[clip.sequenceId])) throw new CommandError(`"${clip.name}" uses media that is not in this project.`, 'Import that file here first, then paste again.');
      }
      const lead = input.mode === 'insert' ? leadersOf(found) : found;
      const start = Math.min(...lead.map(({ clip }) => clip.start));
      const length = Math.max(...lead.map(({ clip }) => clipEnd(clip))) - start;
      const like = (coming: readonly (typeof found)[number][]) => ctx.seq.tracks.filter((t) => coming.some((f) => f.originalTrackId === t.id || (f.track.role && f.track.role === t.role)));
      const target = input.mode === 'insert' ? cutBeside(like(lead), ctx.frames(input.at)) : ctx.frames(input.at);
      if (input.mode === 'insert') makeRoom(ctx, like(found), target, length, like(lead));
      const main = ctx.editableTracks().find((t) => t.role === 'main');
      const look = found.find(({ track }) => track.captionStyle)?.track.captionStyle;
      const captions = look && receiveCaptions(ctx, look);
      const homes = found.map(({ track, originalTrackId }) => ctx.seq.tracks.find((t) => t.id === originalTrackId && ctx.canEdit(t)) ?? (track.role === 'main' ? main : track.role === 'captions' ? captions : undefined));
      const inRow = goesInRow(ctx, homes, input.mode);
      const together = new Set(found.map(({ clip }) => clip.id));
      untie(found.map(({ clip }) => clip));
      found.forEach(({ clip, track, joined }, i) => {
        const home = homes[i];
        clip.start += target - start;
        clip.origin = ctx.actor;
        if (!joined) delete clip.transitionIn;
        if (!inRow) putCopy(ctx, clip, { ...(home ? { track: home } : {}), ...(track.role ? { role: track.role } : {}), mode: input.mode, together });
      });
      if (inRow) putInRow(ctx, found.map(({ clip, track }, i) => ({ clip, track: homes[i], role: track.role })), target);
      bringScenes(ctx, ctx.seq, found.map(({ clip }) => clip), input.from);
      refit(ctx, ctx.seq, found.map(({ clip }) => clip), input.from, true);
      return { newClipIds: found.map(({ clip }) => clip.id).filter((id) => findClip(ctx.seq, id)) };
    },
  }),
];
