/** A picture that changes more often, without any new footage: one long shot becomes several, by turns a little closer. */
import { z } from 'zod';
import { beatFrames } from '../beats';
import { paceOf, sameShot, seenAt, shotCuts, type Seen } from '../pace';
import { seenWith } from '../splitScreen';
import { exactFps } from '../time';
import { clipEnd, sequenceDuration, splitClip, withPartners } from '../timeline';
import { sentences, timelineWords } from '../transcripts';
import type { Clip, Sequence } from '../types';
import { command, CommandError, type CommandContext } from './define';

/** Seconds in which nobody can see any more what a piece shows. */
const SHORTEST = 0.5;

interface Piece {
  start: number;
  end: number;
}

interface Shot extends Piece {
  seen: Seen | null;
  /** How many pieces it becomes. */
  pieces: number;
}

const isCloser = (clip: Clip): boolean => clip.motionLoop?.id === 'punch-in';
/** A zoom of its own would jump at every cut. */
const zooms = (clip: Clip): boolean => (!!clip.motionLoop && !isCloser(clip)) || Object.keys(clip.keyframes).some((path) => /^(transform\.scale|crop)/.test(path));
const clipsIn = ({ start, end }: Piece, { track }: Seen): Clip[] => track.clips.filter((c) => c.start < end && clipEnd(c) > start);

/** The timeline as it looks when nothing is punched in. */
const withoutPunches = (seq: Sequence): Sequence => ({
  ...seq,
  tracks: seq.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => {
    if (!isCloser(c)) return c;
    const { motionLoop: _, ...rest } = c;
    return rest;
  }) })),
});

/** Cuts a clip, and the sound that is linked to it, so that they stay together. */
function cutAt(ctx: CommandContext, { track }: Seen, frame: number): void {
  const clip = track.clips.find((c) => c.start < frame && clipEnd(c) > frame);
  if (!clip) return;
  const together = withPartners(ctx.seq, [clip.id], false);
  for (const t of ctx.editableTracks()) for (const c of t.clips.filter((c) => together.has(c.id))) splitClip(t, c, frame, ctx.fps, ctx.clipId);
}

export const paceCommands = [
  command({
    name: 'quicken_shots', title: 'More cuts', group: 'edit',
    description:
      'Makes the picture change as often as wanted without new footage: the longest shots are cut where a jump cut is already, where a sentence or a word begins or on a beat, and by turns they are a little closer. The sound runs on underneath and the length stays. Use it to reach the pace of another video or to wake up a slow one; where there is other footage that fits, cutting to that is better. Only adds cuts, never takes any away.',
    input: z.object({
      perMinute: z.number().min(2).max(120).describe('Shots per minute the video should have.'),
      onBeat: z.boolean().default(false).describe('Beats of the music come before sentences and words. Needs music with detected beats.'),
      strength: z.number().min(0.4).max(2).default(1).describe('How much closer: 1 is a sixth larger.'),
    }),
    run(ctx, input) {
      const { seq, project, fps } = ctx;
      const total = sequenceDuration(seq);
      const rate = exactFps(fps);
      const cuts = shotCuts(project, seq);
      const wanted = Math.round((total / rate / 60) * input.perMinute);
      const pace = (count: number) => Math.round(paceOf(Array.from({ length: count }, () => 0), total / rate).perMinute);
      if (cuts.length + 1 >= wanted) {
        ctx.note(`The picture changes that often already: ${cuts.length + 1} shots, ${pace(cuts.length)} a minute.`);
        return { cuts: 0, shots: cuts.length + 1, perMinute: pace(cuts.length) };
      }

      const edges = [0, ...cuts, total];
      const shots = edges.slice(1).map((end, i): Shot => ({ start: edges[i]!, end, seen: seenAt(project, seq, edges[i]!), pieces: 1 }));
      const free = (shot: Piece & { seen: Seen | null }): shot is Shot & { seen: Seen } =>
        !!shot.seen && shot.seen.clip.kind !== 'solid' && ctx.canEdit(shot.seen.track) && clipsIn(shot, shot.seen).every((c) => !zooms(c) && !c.surface && seenWith(seq, c).length < 2);
      const least = Math.round(Math.max(SHORTEST, 24 / input.perMinute) * rate);
      const lengthOf = ({ start, end, pieces }: Shot, more = 0): number => (end - start) / (pieces + more);
      for (let count = shots.length; count < wanted; count++) {
        const longest = shots.filter((s) => free(s) && lengthOf(s, 1) >= least).sort((a, b) => lengthOf(b) - lengthOf(a))[0];
        if (!longest) break;
        longest.pieces++;
      }

      const words = timelineWords(project, seq, ctx.transcripts);
      const begins = (all: readonly { start: number }[]): number[] => all.map(({ start }) => Math.max(0, ctx.frames(start) - 1));
      const [beats, spoken] = [beatFrames(project, seq), [begins(sentences(words)), begins(words)]];
      const planned = shots.flatMap((shot): (Piece & { seen: Seen | null })[] => {
        if (!free(shot)) return [shot];
        const jumps = clipsIn(shot, shot.seen).map((c) => c.start);
        const places = [jumps, ...(input.onBeat ? [beats, ...spoken] : [...spoken, beats])];
        const starts = [shot.start];
        for (let i = 1; i < shot.pieces; i++) {
          const ideal = shot.start + i * lengthOf(shot);
          const [from, to] = [starts.at(-1)! + least, shot.end - (shot.pieces - i) * least];
          const near = places.map((all) => all.filter((at) => at >= from && at <= to && Math.abs(at - ideal) <= 0.35 * lengthOf(shot))).find((all) => all.length) ?? [Math.round(ideal)];
          starts.push(near.reduce((best, at) => (Math.abs(at - ideal) < Math.abs(best - ideal) ? at : best)));
        }
        return starts.map((start, i) => ({ start, end: starts[i + 1] ?? shot.end, seen: seenAt(project, seq, start) }));
      });

      const bare = withoutPunches(seq);
      let last: boolean | null = null;
      const turned = planned.flatMap((piece) => {
        if (!free(piece)) {
          last = null;
          return [];
        }
        const now = isCloser(piece.seen.clip);
        const [before, after] = [piece.start ? seenAt(project, bare, piece.start - 1) : null, seenAt(project, bare, piece.start)];
        const closer: boolean = last !== null && before && after && sameShot(before, after, seq) ? !last : now;
        last = closer;
        return closer === now ? [] : [{ ...piece, closer }];
      });
      for (const { seen, closer, ...piece } of turned) {
        cutAt(ctx, seen, piece.start);
        cutAt(ctx, seen, piece.end);
        for (const clip of clipsIn(piece, seen)) {
          if (closer) clip.motionLoop = { id: 'punch-in', duration: clip.duration, strength: input.strength };
          else delete clip.motionLoop;
        }
      }

      const reached = shotCuts(project, seq).length;
      const whole = shots.filter((s) => s.seen && !free(s) && lengthOf(s) >= 2 * least).length;
      if (reached === cuts.length) throw new CommandError('None of the shots can be cut into more.', 'They are short already, have a zoom of their own, or lie on a locked track. Put other footage over the long ones instead.');
      if (whole) ctx.note(`${whole === 1 ? 'One shot stays' : `${whole} shots stay`} whole: a zoom of its own, plain colour or a locked track.`);
      if (reached + 1 < 0.9 * wanted) ctx.note(`That makes ${pace(reached)} shots a minute. For more, other footage is needed.`);
      return { cuts: reached - cuts.length, shots: reached + 1, perMinute: pace(reached) };
    },
  }),
];
