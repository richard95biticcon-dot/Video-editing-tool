/** Lets whoever begins to speak be heard a moment before they are seen (J cuts), at all cuts of a conversation at once. */
import { current, isDraft } from 'immer';
import { z } from 'zod';
import { recordingOf } from '../alternates';
import { Lips } from '../lips';
import { clipEnd, handles, trimEdges } from '../timeline';
import { heardWith } from '../together';
import type { Clip, Track } from '../types';
import { entrances, FOLLOWS } from '../voiceFirst';
import { command, CommandError, type CommandContext } from './define';
import { leaveSound } from './edit';

/** Frames at which the picture of shots begins from now on. Their sounds stay where they are. */
function show(ctx: CommandContext, moves: readonly { before: Clip; after: Clip; to: number }[]): void {
  const places = moves.map(({ before, after, to }) => {
    const { head } = handles(after, ctx.project.assets[after.assetId ?? ''], ctx.fps);
    return { before: ctx.clip(before.id).clip, after: ctx.clip(after.id).clip, by: Math.max(-head, to - after.start) };
  });
  leaveSound(ctx, [...new Set(places.flatMap(({ before, after }) => [before, after]))]);
  for (const { before, by } of places) if (by > 0) trimEdges(before, 0, by, ctx.fps);
  for (const { after, by } of places) trimEdges(after, by, 0, ctx.fps);
  for (const { before, by } of places) if (by < 0) trimEdges(before, 0, by, ctx.fps);
}

/** Of the shortest shot, by its sound, so much has to be left of every shot. */
const LEFT = 0.8;

/** Lets every picture come so many seconds after the voice that begins with it. Returns how many cuts that are, and how many of them could not wait that long. */
export function letVoicesLead(ctx: CommandContext, seconds: number, only?: readonly string[]): { cuts: number; sooner: number } {
  const project = isDraft(ctx.project) ? current(ctx.project) : ctx.project;
  const { assets, sequences } = project;
  const found = entrances(project, sequences[ctx.seq.id]!, ctx.transcripts).filter(({ track, after }) => ctx.canEdit(track) && (!only || only.includes(after.id)));
  const cuts = new Map(found.map((cut) => [cut.after.id, cut]));
  const lips = new Lips(project, sequences[ctx.seq.id]!, ctx.transcripts);
  const moves: { before: Clip; after: Clip; to: number }[] = [];
  let sooner = 0;
  for (const { clips } of new Set<Track>(found.map((cut) => cut.track))) {
    const begins = (clip: Clip): number => cuts.get(clip.id)?.sound ?? clip.start;
    const least = Math.max(1, LEFT * Math.min(...clips.flatMap((c, i) => (c.kind === 'video' ? [(clips[i + 1]?.start === clipEnd(c) ? begins(clips[i + 1]!) : clipEnd(c)) - begins(c)] : []))));
    let end = Infinity;
    for (const [i, after] of [...clips.entries()].reverse()) {
      const [cut, before] = [cuts.get(after.id), clips[i - 1]];
      const own = clips[i + 1]?.start === clipEnd(after) ? end : clipEnd(after);
      end = after.start;
      if (!cut || !before) continue;
      const wanted = cut.voice + ctx.frames(seconds);
      // Whoever says only a word is seen while they say it, and not after it.
      const latest = Math.min(wanted, Math.floor(own - least), Math.floor((cut.voice + cut.over) / 2), after.start + handles(before, assets[before.assetId ?? ''], ctx.fps).tail);
      // Whatever somebody has done to these clips before, both shots stay there. Nobody is seen sooner than their sound, unless they are already.
      const to = Math.min(own - 1, Math.max(before.start + 1, Math.min(cut.fits, after.start), lips.silentUntil(before, latest)));
      if (to < wanted) sooner++;
      if (to !== after.start) moves.push({ before, after, to });
      end = to;
    }
  }
  if (moves.length) show(ctx, moves);
  return { cuts: found.length, sooner };
}

/** Lets every picture that comes after its sound come together with it again, at cuts between two cameras or at those where `sameCamera` goes on. */
function backTogether(ctx: CommandContext, only?: readonly string[], sameCamera = false): number {
  const project = isDraft(ctx.project) ? current(ctx.project) : ctx.project;
  const seq = project.sequences[ctx.seq.id]!;
  const moves = seq.tracks.filter((t) => t.kind === 'video' && ctx.canEdit(t)).flatMap(({ clips }) => clips.flatMap((after, i) => {
    const before = clips[i - 1];
    if (!before || clipEnd(before) !== after.start || (only && !only.includes(after.id)) || (recordingOf(project.assets, before) === recordingOf(project.assets, after)) !== sameCamera) return [];
    // What is heard before a word was cut out in front of the picture was never seen with it.
    const own = Math.min(...heardWith(project, seq, after).flatMap(({ clip }) => (clip.start < clipEnd(after) && clipEnd(clip) > after.start ? [clip.start] : [])));
    return own < after.start && own > before.start ? [{ before, after, to: own }] : [];
  }));
  show(ctx, moves);
  return moves.length;
}

/** Where these shots go on with the camera before them, whoever it shows cannot be heard before their picture comes: they would say two things at once. */
export function neverTwice(ctx: CommandContext, shots: readonly string[]): void {
  backTogether(ctx, shots, true);
}

export const voiceFirstCommands = [
  command({
    name: 'voice_first', title: 'Heard first, then seen', group: 'edit',
    description:
      'Where somebody else begins to speak at a cut, shows them `seconds` after their first word instead of with the cut of the sound (J cuts), which looks less mechanical in a conversation. Finds those cuts by itself; sound, words and timing stay. 0 brings pictures and sounds together again. Only between different recordings: where one camera goes on, the lips would say something else.',
    input: z.object({
      seconds: z.number().min(0).max(1).default(FOLLOWS),
      clipIds: z.array(z.string()).min(1).optional().describe('Only the cuts at which these shots begin. Omit for the whole timeline.'),
    }),
    run(ctx, { seconds, clipIds }) {
      if (!seconds) {
        const cuts = backTogether(ctx, clipIds);
        if (!cuts) throw new CommandError('Every picture comes with its sound already.');
        return { cuts };
      }
      const { cuts, sooner } = letVoicesLead(ctx, seconds, clipIds);
      if (!cuts) throw new CommandError('Nobody else begins to speak at a cut here.', 'It works at cuts between different recordings that are heard, such as the cameras of a conversation.');
      if (sooner) ctx.note(`At ${sooner} of ${cuts} cuts the picture comes sooner than that: there is no more of the shot before, its lips would say what was cut out, or the new one would be over too fast.`);
      return { cuts };
    },
  }),
];
