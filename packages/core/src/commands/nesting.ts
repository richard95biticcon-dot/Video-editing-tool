/** Timelines inside of timelines: one put into another as a single clip, and such a clip taken apart again. */
import { z } from 'zod';
import { busOf, gainOf, isTreated } from '../buses';
import { makeClip } from '../defaults';
import { exactFps } from '../time';
import { allClips, clearRange, clipEnd, heardTracks, holdsSequence, insertClip, isFree, removeClip, sequenceDuration } from '../timeline';
import { SILENCE_DB, type Clip, type Sequence, type Track } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { placeMode, putClip } from './edit';
import { refit } from './reshape';
import { at, trackRole } from './schemas';
import { conformFps, copySequence } from './structure';

/** What a clip can have of its own, in the words of the Inspector. None of it can be handed on to the clips inside. */
const OWN: [keyof Clip, string][] = [
  ['transform', 'place and size'], ['crop', 'crop'], ['mask', 'mask'], ['inside', 'window'], ['surface', 'surface'], ['radius', 'corners'], ['stroke', 'border'], ['shadow', 'shadow'],
  ['opacity', 'opacity'], ['blend', 'blend mode'], ['key', 'removed backdrop'], ['color', 'colour'], ['effects', 'effects'], ['keyframes', 'animation'], ['steady', 'steadying'],
  ['motionIn', 'motion'], ['motionOut', 'motion'], ['motionLoop', 'motion'], ['transitionIn', 'transitions'], ['transitionOut', 'transitions'],
];

function ownThings(clip: Clip): string[] {
  const plain = makeClip('sequence', { id: clip.id, start: 0, duration: 1 });
  return [...new Set(OWN.flatMap(([key, words]) => (JSON.stringify(clip[key]) === JSON.stringify(plain[key]) ? [] : words)))];
}

/** The clips of a nested timeline as they are seen through the clip that shows it, with ids of their own and in its place on the open timeline. */
function seenThrough(ctx: CommandContext, clip: Clip, inner: Sequence): Track[] {
  const copy = copySequence(inner, ctx.newId, ctx.now);
  conformFps(copy, ctx.fps);
  const from = Math.round(clip.sourceIn * exactFps(ctx.fps));
  const to = from + clip.duration;
  const heard = new Set(heardTracks(copy, ctx.project.assets));
  // Its sound groups stay behind, so their levels go into the tracks.
  for (const track of copy.tracks) track.volume = Math.min(12, Math.max(SILENCE_DB, gainOf(copy, track, ctx.project.assets)));
  for (const track of copy.tracks) {
    clearRange(track, 0, from, ctx.fps, ctx.clipId);
    clearRange(track, to, Math.max(to, sequenceDuration(copy)), ctx.fps, ctx.clipId);
    for (const c of track.clips) {
      c.start += clip.start - from;
      if (track.hidden) c.enabled = false;
      if (!heard.has(track) || clip.audio.muted) c.audio.muted = true;
    }
  }
  return copy.tracks.filter((t) => t.clips.length);
}

/** Where a lane of it goes: over everything of it that is placed already, on a track that is free there, else on a new one with the same settings. */
function homeFor(ctx: CommandContext, lane: Track, above: number, start: number, end: number): Track {
  const { tracks } = ctx.seq;
  const role = lane.role === 'main' ? 'broll' : lane.role;
  const fits = (t: Track, i: number): boolean => t.kind === lane.kind && t.role === (lane.kind === 'audio' ? lane.role : role) && ctx.canEdit(t) && isFree(t, start, end) && (lane.kind === 'audio' || i > above);
  const free = tracks.find(fits);
  if (free) return free;
  const { clips: _clips, id: _id, name: _name, role: _role, target: _target, bus: _bus, ...settings } = lane;
  const made = ctx.newTrack(lane.kind, { ...settings, locked: false, aiLocked: false, solo: false, hidden: false, muted: false, ...(role ? { role } : {}) });
  tracks.splice(lane.kind === 'audio' ? tracks.length : above + 1, 0, made);
  // Reading it back gives the draft that is part of the document.
  return tracks.find((t) => t.id === made.id)!;
}

export const nestingCommands = [
  command({
    name: 'add_sequence', title: 'Put in a timeline', group: 'edit',
    description: 'Puts another timeline of the project on the open one, as one clip: a finished intro, a hook, an end card that several videos share. What is changed on that timeline later changes here as well. It can be moved, trimmed, sped up, cropped and given effects like footage. unnest_clip takes it apart.',
    input: z.object({
      sequenceId: z.string(), at: at.optional().describe('Seconds. Left out: after the last clip of the track.'), mode: placeMode.default('place'),
      role: trackRole.default('main').describe('Which lane it goes to when trackId is not given.'), trackId: z.string().optional(),
    }),
    run(ctx, input) {
      const inner = ctx.sequence(input.sequenceId);
      if (inner.id === ctx.seq.id) throw new CommandError('A timeline cannot lie in itself.', 'Choose another one, or make a copy with duplicate_sequence.');
      if (holdsSequence(ctx.project, inner, ctx.seq.id)) throw new CommandError(`"${inner.name}" shows "${ctx.seq.name}", so it cannot lie in it as well.`, 'Choose another one, or make a copy with duplicate_sequence.');
      const duration = Math.floor((sequenceDuration(inner) / exactFps(inner.fps)) * exactFps(ctx.fps) + 1e-6);
      if (duration < 1) throw new CommandError(`"${inner.name}" is empty.`, 'Put something on it first.');
      const clip = makeClip('sequence', { id: ctx.clipId(), name: inner.name, sequenceId: inner.id, start: ctx.frames(input.at ?? 0), duration, origin: ctx.actor });
      putClip(ctx, clip, { role: input.role, mode: input.at === undefined && input.mode === 'place' ? 'append' : input.mode, ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'unnest_clip', title: 'Take apart', group: 'edit',
    description: 'Takes a clip that is a timeline of its own apart: the clips in it lie on the open timeline again, at the same moments and in the same order. What the clip as a whole had of its own (size, effects, colour) is gone then; its volume is handed on.',
    input: z.object({ clipId: z.string() }),
    run(ctx, { clipId }) {
      const { clip, track } = ctx.clip(clipId);
      const inner = ctx.project.sequences[clip.sequenceId ?? ''];
      if (!inner) throw new CommandError(`${clipId} is a ${clip.kind} clip, not a timeline of its own.`, 'Those are the clips of kind "sequence".');
      if (clip.speed !== 1 || clip.ramp || clip.reversed) throw new CommandError(`"${inner.name}" plays at another speed here, and the clips in it cannot take that over.`, 'Set it back to normal with set_speed first, or leave it in one piece.');
      const lanes = seenThrough(ctx, clip, inner);
      if (!lanes.length) throw new CommandError('Nothing of that timeline can be seen or heard in this clip.', 'Delete the clip instead.');
      const lost = ownThings(clip);
      const end = clipEnd(clip);
      removeClip(track, clip.id);
      let above = ctx.seq.tracks.indexOf(track) - 1;
      const placed: Clip[] = [];
      for (const lane of lanes) {
        // The lowest picture lies where the clip lay. That may be under titles, which stay in front of it.
        const home = lane.kind === 'video' && !placed.some((c) => c.kind !== 'audio') && lane.role !== 'captions' ? track : homeFor(ctx, lane, above, clip.start, end);
        if (home.kind === 'video') above = Math.max(above, ctx.seq.tracks.indexOf(home));
        const group = busOf(ctx.seq, { ...home, clips: [...home.clips, ...lane.clips] }, ctx.project.assets);
        for (const c of lane.clips) {
          c.audio.volume += clip.audio.volume + lane.volume - home.volume - group.volume;
          insertClip(home, c);
        }
        placed.push(...home.clips.filter((c) => lane.clips.some((l) => l.id === c.id)));
      }
      refit(ctx, ctx.seq, placed, inner);
      if (lost.length) ctx.note(`What the clip had as a whole went with it: ${lost.join(', ')}.`);
      if (inner.buses?.some((bus) => bus.pan || isTreated(bus))) ctx.note(`The sound groups of "${inner.name}" stay behind. Their levels were handed on, their tone, repairs and balance were not.`);
      // What was folded together only for this clip is not a timeline that anybody would look for.
      const { sequences } = ctx.project;
      if ((inner.scene || inner.background === '#00000000') && !Object.values(sequences).some((s) => allClips(s).some((c) => c.clip.sequenceId === inner.id))) delete sequences[inner.id];
      return { newClipIds: placed.map((c) => c.id) };
    },
  }),
];
