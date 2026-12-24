/** Passages of a finished cut: kept alone, or made into a video of their own with the cameras, titles, captions and levels they have there. */
import { z } from 'zod';
import { chapterTitle } from '../chapters';
import { headlineOf } from '../headlines';
import { clockTime, exactFps, framesToSeconds } from '../time';
import { clipEnd, findClip, removeClip, sequenceDuration } from '../timeline';
import { mergeRanges, subtractRanges, timelineWords, type Range } from '../transcripts';
import type { Sequence } from '../types';
import { freeName } from '../versions';
import { command, CommandError, inSteps, invoke, type CommandContext } from './define';
import { cutTime } from './edit';
import { named } from './pile';
import { aspect, copySequence, structureCommands } from './structure';

const setSequence = named(structureCommands, 'set_sequence');

const passages = z.array(z.object({ start: z.number().min(0), end: z.number().min(0) })).min(1).max(200);

/** Seconds over which music comes in that is heard from its middle. */
const SWELL = 0.4;

/** The passages in the order of the timeline, as far as there is a video. */
function heldIn(ctx: CommandContext, seq: Sequence, ranges: readonly Range[]): Range[] {
  const length = framesToSeconds(sequenceDuration(seq), seq.fps);
  const held = mergeRanges(ranges.map(({ start, end }) => ({ start, end: Math.min(end, length) })));
  if (!held.length) throw new CommandError(length ? 'There is nothing of the video at that time.' : 'There is nothing on this timeline yet.', length ? `It is ${ctx.actor === 'ai' ? `${ctx.seconds(sequenceDuration(seq))} s` : clockTime(length)} long.` : 'Put a video on it first.');
  return held;
}

/** Cuts everything else away. Music goes on from what is heard of it at the first passage, and stops with the last one. */
function keepTime(ctx: CommandContext, ranges: readonly Range[]): { removedSeconds: number; seconds: number } {
  const { seq } = ctx;
  const before = sequenceDuration(seq);
  const held = heldIn(ctx, seq, ranges);
  const from = held[0]!.start;
  const at = ctx.frames(from);
  let gone = 0;
  if (at > 0) {
    const playing = ctx.editableTracks().filter((t) => t.role === 'music' && t.clips.some((c) => c.start < at && clipEnd(c) > at));
    gone = ctx.frames(cutTime(ctx, [{ start: 0, end: from }], { includeMusic: true }).removedSeconds);
    for (const { clips: [song] } of playing) if (song) song.audio.fadeIn = Math.max(song.audio.fadeIn, Math.min(ctx.frames(SWELL), song.duration));
  }
  const moved = (seconds: number) => framesToSeconds(Math.max(0, ctx.frames(seconds) - gone), seq.fps);
  const rest = subtractRanges([{ start: 0, end: framesToSeconds(before - gone, seq.fps) }], held.map(({ start, end }) => ({ start: moved(start), end: moved(end) }))).filter((r) => ctx.frames(r.end) > ctx.frames(r.start));
  if (rest.length) cutTime(ctx, rest);
  const after = sequenceDuration(seq);
  return { removedSeconds: ctx.seconds(before - after), seconds: ctx.seconds(after) };
}

/** After a chapter that begins there, or what is said first. */
function nameOf(ctx: CommandContext, seq: Sequence, [first]: readonly Range[]): string {
  const chapter = seq.markers.find((m) => m.kind === 'chapter' && m.name && Math.abs(m.at / exactFps(seq.fps) - first!.start) < 1);
  if (chapter) return chapter.name;
  const said = timelineWords(ctx.project, seq, ctx.transcripts).filter((w) => w.start >= first!.start - 0.1 && w.end <= first!.end + 0.1).slice(0, 24).map((w) => w.text.trim()).join(' ');
  return chapterTitle(said) || `${seq.name} from ${clockTime(first!.start)}`;
}

/** A copy of a timeline for a part of it, opened, without what was said and written about the whole. */
function openCopy(ctx: CommandContext, source: Sequence): Sequence {
  const copy = copySequence(source, ctx.newId, ctx.now);
  for (const key of ['asShot', 'built', 'cover', 'edition', 'episode', 'madeFrom', 'posts', 'put', 'row', 'variant', 'verdicts'] as const) delete copy[key];
  Object.assign(copy, { inPoint: null, outPoint: null });
  // What is locked would stay where it is while everything else moves up.
  for (const track of copy.tracks) Object.assign(track, { locked: false, aiLocked: false });
  ctx.project.sequences[copy.id] = copy;
  ctx.project.activeSequenceId = copy.id;
  return ctx.project.sequences[copy.id]!;
}

function dropHeadline(seq: Sequence, before = Infinity): void {
  const headline = headlineOf(seq);
  if (headline && headline.start < before) removeClip(findClip(seq, headline.id)!.track, headline.id);
}

/**
 * Takes stretches of a timeline out for a clip, one list after the other, such as a teaser and then the whole moment, and opens it. The headline and
 * the chapters stay behind: a clip has its own.
 */
export function takeOut(ctx: CommandContext, source: Sequence, parts: readonly Range[][], name: string, shape: string): Sequence {
  const [first, ...rest] = parts.map((ranges) => {
    const seq = openCopy(ctx, source);
    dropHeadline(seq);
    seq.markers = [];
    keepTime(ctx, ranges);
    return seq;
  });
  for (const seq of rest) {
    const at = sequenceDuration(first!);
    seq.tracks.forEach((track, i) => first!.tracks[i]!.clips.push(...track.clips.map((clip) => ({ ...clip, start: clip.start + at }))));
    delete ctx.project.sequences[seq.id];
  }
  first!.name = name;
  ctx.project.activeSequenceId = first!.id;
  invoke(ctx, setSequence, { aspect: shape });
  return ctx.seq;
}

export const passageCommands = [
  command({
    name: 'keep_ranges', title: 'Keep only this', group: 'edit',
    description: 'Cuts away everything but these stretches of the open timeline and closes up. The opposite of delete_ranges. Music goes on without a jump and stops with the video. To leave this timeline as it is and get the stretches as another video, use copy_passage.',
    input: z.object({ ranges: passages.describe('Current timeline seconds, in one call.') }),
    run: (ctx, { ranges }) => keepTime(ctx, ranges),
  }),

  inSteps({
    name: 'copy_passage', title: 'Make its own video', group: 'sequence',
    description: 'Makes a new sequence of one or more passages of a timeline and opens it: a clip or a trailer out of a finished cut, such as an episode with several cameras. Everything on them goes along: cameras, b-roll, titles, captions, colours, levels, the chapters in them. The original stays as it is. ' +
      'Get the seconds from get_transcript, start where a sentence starts and end where one ends. In another shape, run auto_reframe afterwards so that people stay in the frame.',
    input: z.object({
      ranges: passages.describe('Seconds on that timeline. Several follow one another in the order of the timeline.'),
      sequenceId: z.string().optional().describe('The timeline they are on. Left out: the open one.'),
      name: z.string().min(1).max(200).optional().describe('Left out: what is said first.'),
      aspect: aspect.optional().describe('Left out: the shape it has.'),
      activate: z.boolean().default(true),
    }),
    steps(step, input) {
      const open = step.project.activeSequenceId;
      const { id, name } = step.edit((ctx) => {
        const source = ctx.sequence(input.sequenceId);
        const held = heldIn(ctx, source, input.ranges);
        const name = freeName(ctx.project, input.name ?? nameOf(ctx, source, held));
        const copy = openCopy(ctx, source);
        copy.name = name;
        dropHeadline(copy, Math.round(held[0]!.start * exactFps(copy.fps)));
        return { id: copy.id, name };
      });
      const { seconds } = step.edit((ctx) => keepTime(ctx, input.ranges));
      step.edit((ctx) => {
        if (input.aspect) invoke(ctx, setSequence, { aspect: input.aspect });
        // One alone says no more than the name.
        const chapters = ctx.seq.markers.filter((m) => m.kind === 'chapter');
        if (chapters.length === 1) ctx.seq.markers = ctx.seq.markers.filter((m) => m !== chapters[0]);
        if (!input.activate) ctx.project.activeSequenceId = open;
      });
      // That titles went with the footage around it is what was asked for.
      step.notes.length = 0;
      return { sequenceId: id, name, seconds };
    },
  }),
];
