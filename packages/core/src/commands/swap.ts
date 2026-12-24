/** Two clips change places. */
import { z } from 'zod';
import { beatFrames, offBeat } from '../beats';
import { clipEnd, handles, insertClip, isFree, removeClip, trimHead, trimTail, withPartners, type ClipLocation } from '../timeline';
import { changeParts, seenWith, splitOf } from '../splitScreen';
import type { Clip, Track } from '../types';
import { command, CommandError, invoke, type CommandContext } from './define';
import { putClip } from './edit';
import { named } from './pile';
import { splitScreenCommands } from './splitScreen';

const splitScreen = named(splitScreenCommands, 'split_screen');

/** Frames by which a cut may miss a beat and still lie on it. */
const ON_BEAT = 2;

/** Frames shown more at either end. */
interface More {
  head: number;
  tail: number;
}
interface Move extends More {
  clip: Clip;
  /** Where it goes. */
  track: Track;
  /** Frames by which everything in it is seen later. */
  by: number;
}

export const swapCommands = [
  command({
    name: 'swap_clips', title: 'Swap two clips', group: 'edit',
    description:
      'Two clips change places, for example two shots of a montage. keep "cuts": each takes over the length of the other\'s place, so that every cut stays where it is, on its beat. keep "lengths": both keep their length, and what lies between them moves over. Left out, the cuts stay when they lie on the beat of the music and there is enough footage. Transitions stay at their cuts. Two shots that share the frame change their parts of it.',
    input: z.object({ clipId: z.string(), withId: z.string(), keep: z.enum(['cuts', 'lengths']).optional() }),
    run(ctx, { clipId, withId, keep }) {
      if (clipId === withId) throw new CommandError('A clip cannot change places with itself.', 'Take two different ones.');
      const [one, two] = [ctx.clip(clipId), ctx.clip(withId)].sort((x, y) => x.clip.start - y.clip.start) as [ClipLocation, ClipLocation];
      const [first, second, apart] = [one.clip, two.clip, one.track !== two.track];
      if (one.track.kind !== two.track.kind) throw new CommandError('A picture and a sound cannot change places.', 'Take two of the same kind.');
      if (seenWith(ctx.seq, first).some((at) => at.clip.id === second.id)) {
        inOneFrame(ctx, first, second);
        return { kept: 'cuts', clips: [ctx.describe(clipId), ctx.describe(withId)] };
      }
      for (const at of [one, two]) {
        const [lowest, ...others] = seenWith(ctx.seq, at.clip);
        if (others.length && (apart || lowest!.clip.id !== at.clip.id)) throw new CommandError(`"${at.clip.name}" shares the frame with ${others.length > 1 ? 'others' : `"${[lowest!, ...others].find((o) => o.clip.id !== at.clip.id)!.clip.name}"`}.`, 'Swap the lowest one of them, and the others come along. Or take the split screen apart first.');
      }
      ctx.following([one.track, two.track], 'all');

      const [fits, suits] = [more(ctx, first, second.duration), more(ctx, second, first.duration)];
      const cutsStay = apart || (keep ? keep === 'cuts' : onBeat(ctx, [one, two]));
      const [short, long] = fits ? [second, first] : [first, second];
      if (cutsStay && !(fits && suits)) {
        if (apart) throw new CommandError(`"${short.name}" has not enough footage for the place of "${long.name}".`, 'Make it slower first, or take a longer one.');
        ctx.note(`"${short.name}" has not enough footage for the place of "${long.name}", so both keep their length and what lies between them moves over.`);
      }
      const stay = cutsStay && fits && suits;
      const places = [first, second].map(({ start, transitionIn, transitionOut }) => ({ start, transitionIn, transitionOut }));
      const none = { head: 0, tail: 0 };
      // What belongs to both of them stays, for it cannot go with each.
      const both = withPartners(ctx.seq, [first.id], false).has(second.id) ? withPartners(ctx.seq, [first.id, second.id], false) : new Set<string>();
      const between = apart || stay || first.duration === second.duration ? [] : one.track.clips.filter((c) => c.start > first.start && c.start < second.start);
      const moves = [
        ...along(ctx, first, two.track, stay ? fits : none, stay ? second.start - first.start : clipEnd(second) - clipEnd(first), both),
        ...along(ctx, second, one.track, stay ? suits : none, first.start - second.start, both),
        ...between.flatMap((clip) => along(ctx, clip, one.track, none, second.duration - first.duration, both)),
      ];

      for (const { clip } of moves) for (const track of ctx.seq.tracks) removeClip(track, clip.id);
      for (const { clip, head, tail, by } of moves) {
        trimHead(clip, -head, ctx.fps);
        trimTail(clip, tail, ctx.fps);
        clip.start += by;
        // A sound can be heard long before its picture, but not before the video begins.
        trimHead(clip, Math.min(clip.duration - 1, Math.max(0, -clip.start)), ctx.fps);
        clip.start = Math.max(0, clip.start);
      }
      for (const [clip, place] of [[first, places[1]!], [second, places[0]!]] as const) {
        for (const key of ['transitionIn', 'transitionOut'] as const) {
          if (place[key]) clip[key] = place[key];
          else delete clip[key];
        }
      }
      for (const { clip, track } of moves) {
        if (isFree(track, clip.start, clipEnd(clip))) insertClip(track, clip);
        else putClip(ctx, clip, { track, mode: 'place' });
      }
      return { kept: stay ? 'cuts' : 'lengths', clips: [ctx.describe(clipId), ctx.describe(withId)] };
    },
  }),
];

/** Two shots that are there at the same time change their parts of the frame. */
function inOneFrame(ctx: CommandContext, one: Clip, two: Clip): void {
  const { project, seq } = ctx;
  const split = splitOf(project, seq, one.id);
  if (!split?.look) {
    ctx.exchanged.add(one.id).add(two.id);
    return changeParts(project, seq, one, two);
  }
  const ids = split.parts.map((p) => p.clip.id);
  invoke(ctx, splitScreen, { clipIds: ids.map((id) => (id === one.id ? two.id : id === two.id ? one.id : id)) });
}

/** What has to be shown more of a clip for it to last so long: what comes after it, then what comes before. Null when its file does not hold that much. */
function more(ctx: CommandContext, clip: Clip, frames: number): More | null {
  const { head, tail } = handles(clip, ctx.project.assets[clip.assetId ?? ''], ctx.fps);
  const missing = frames - clip.duration;
  const end = Math.min(missing, tail);
  return missing > head + tail ? null : { head: missing - end, tail: end };
}

/** Whether the cuts around these clips lie on beats. Where the last one ends there is no cut. */
function onBeat(ctx: CommandContext, clips: readonly ClipLocation[]): boolean {
  const cuts = clips.flatMap(({ clip, track }) => [clip.start, ...track.clips.filter((c) => c.start === clipEnd(clip)).map((c) => c.start)]);
  return offBeat(cuts, beatFrames(ctx.project, ctx.seq)).every((frames) => frames !== null && frames <= ON_BEAT);
}

/** A clip on its way, and the sound that was taken off it, which stays in step with it. */
const along = (ctx: CommandContext, clip: Clip, track: Track, shown: More, by: number, stay: ReadonlySet<string>): Move[] =>
  [...withPartners(ctx.seq, [clip.id], false)].filter((id) => id === clip.id || !stay.has(id)).map((id) => {
    const own = ctx.clip(id);
    if (own.clip.id === clip.id) return { ...shown, clip: own.clip, track, by: by + shown.head };
    const has = handles(own.clip, ctx.project.assets[own.clip.assetId ?? ''], ctx.fps);
    return { clip: own.clip, track: own.track, by: by + shown.head, head: Math.min(shown.head, has.head), tail: Math.max(1 - own.clip.duration, Math.min(shown.tail, has.tail)) };
  });
