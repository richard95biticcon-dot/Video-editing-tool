/** Another line that somebody has recorded in the place of one on the timeline: a second hook, or a better take. */
import { z } from 'zod';
import { canReplace } from '../alternates';
import { heardAs, keepLevel } from '../balance';
import { piecesOf } from '../paper';
import { showInstead } from '../splitScreen';
import { clipEnd, findClip, fitExtras, handles, insertClip, removeClip, trimEdges, withPartners, type ClipLocation } from '../timeline';
import { audibleClips } from '../transcripts';
import type { Asset, Clip, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { recordAgain } from './repair';

/** Those of these clips in which somebody is heard, on one track and in their order. A sound that was taken off its picture speaks for it. */
export function saidBy(project: Pick<Project, 'assets'>, seq: Sequence, clipIds: readonly string[]): ClipLocation[] {
  const ids = withPartners(seq, clipIds, false);
  const heard = audibleClips(project, seq).filter(({ clip }) => ids.has(clip.id));
  return heard.filter(({ track }) => track === heard[0]!.track).map(({ clip }) => findClip(seq, clip.id)!).sort((a, b) => a.index - b.index);
}

/** The clips that say the old line, and the pictures or sounds that belong to them. */
function whoSpeaks(ctx: CommandContext, clipIds: readonly string[]): { said: ClipLocation[]; along: ClipLocation[] } {
  const all = [...withPartners(ctx.seq, clipIds, false)].map((id) => ctx.clip(id));
  const said = saidBy(ctx.project, ctx.seq, clipIds);
  if (!said.length) throw new CommandError(`Nobody is heard in "${all[0]!.clip.name}".`, ctx.actor === 'ai' ? 'replace_media puts another file there and keeps the time it has.' : 'Choose the clip that speaks. "Replace…" puts another file here.');
  const ids = new Set(said.map(({ clip }) => clip.id));
  const [from, to] = [said[0]!.clip.start, clipEnd(said.at(-1)!.clip)];
  if (said[0]!.track.clips.some((c) => !ids.has(c.id) && c.start < to && clipEnd(c) > from)) throw new CommandError('Something else lies between these clips.', 'Choose clips that follow each other.');
  return { said, along: all.filter(({ clip }) => !ids.has(clip.id) && clip.start < to && clipEnd(clip) > from) };
}

/** Pictures of a line that follow each other: the first of them, from and to which frame they were seen, and the shots that touched them. */
interface Seen {
  picture: Clip;
  track: Track;
  start: number;
  end: number;
  before: Clip | undefined;
  after: Clip | undefined;
}

function seenWith(along: readonly ClipLocation[]): Seen[] {
  const runs: ClipLocation[][] = [];
  for (const at of [...along].sort((a, b) => a.index - b.index)) {
    const run = runs.find((r) => r[0]!.track === at.track && clipEnd(r.at(-1)!.clip) === at.clip.start);
    if (run) run.push(at);
    else runs.push([at]);
  }
  return runs.map((run) => {
    const [{ clip: picture, track, index }] = run as [ClipLocation];
    const [start, end] = [picture.start, clipEnd(run.at(-1)!.clip)];
    const [before, after] = [track.clips[index - 1], track.clips[index + run.length]];
    return { picture, track, start, end, before: before && clipEnd(before) === start ? before : undefined, after: after?.start === end ? after : undefined };
  });
}

/** Shows the file of a new line where the old one was seen. Where it has no more, the shots beside it fill in. */
function showWith(ctx: CommandContext, { picture, track, start, end, before, after }: Seen, line: Clip, asset: Asset, now: (frame: number) => number): void {
  const shot = clone(line);
  const room = (clip: Clip, of = ctx.project.assets[clip.assetId ?? '']) => handles(clip, of, ctx.fps);
  const [first, last] = [Math.max(before ? clipEnd(before) : now(start), line.start - room(shot, asset).head), Math.min(after?.start ?? now(end), clipEnd(line) + room(shot, asset).tail)];
  if (last <= first) return;
  trimEdges(shot, first - line.start, last - clipEnd(line), ctx.fps);
  Object.assign(picture, { assetId: asset.id, name: asset.name, start: first, duration: last - first, sourceIn: shot.sourceIn, speed: shot.speed });
  fitExtras(picture);
  insertClip(track, picture);
  if (before) trimEdges(before, 0, Math.min(first - clipEnd(before), room(before).tail), ctx.fps);
  if (after) trimEdges(after, -Math.min(after.start - last, room(after).head), 0, ctx.fps);
}

export const swapLineCommands = [
  command({
    name: 'swap_line', title: 'Put another line here', group: 'edit',
    description: 'Puts another line that was recorded, such as another hook or a better take, in the place of a clip in which somebody speaks. The clip becomes as long as that line and keeps its framing, its effects and how loud it is. Its captions say the new words, and everything behind it moves along, so nothing has to be trimmed or captioned afterwards. replace_media keeps the length instead and begins at a second of the file, which suits pictures.',
    input: z.object({
      clipIds: z.array(z.string()).min(1).max(100).describe('The clip that says the old line, or all the pieces of it, which follow each other.'),
      line: z.object({
        assetId: z.string(),
        from: z.number().int().min(0).describe('Number of its first word in the transcript of the file.'),
        to: z.number().int().min(0).describe('Number of its last word.'),
      }).describe('The new line. get_transcript has the numbers of the words.'),
    }),
    run(ctx, { clipIds, line: { assetId, from, to } }) {
      const { project, seq } = ctx;
      const asset = ctx.asset(assetId);
      const words = ctx.transcripts[assetId]?.words ?? [];
      const [first, last] = [words[from], words[to]];
      if (!first || !last || to < from) throw new CommandError(`There are no such words in "${asset.name}".`, words.length ? `Its words are numbered from 0 to ${words.length - 1}.` : ctx.actor === 'ai' ? 'Call transcribe for it first.' : 'Choose "Get the words" for it first.');
      const { said, along } = whoSpeaks(ctx, clipIds);
      for (const { track } of [said[0]!, ...along]) if (!canReplace(asset, track.kind === 'audio')) throw new CommandError(track.kind === 'audio' ? `"${asset.name}" has no sound.` : `"${asset.name}" is only a sound, and this line is seen as well.`, 'Choose a line that was filmed.');

      const [{ clip, track }] = said as [ClipLocation];
      const was = heardAs(project.assets, { clip, track });
      const seats = [said[0]!, ...along].map((at) => showInstead(project, seq, at.clip));
      const [start, end] = [clip.start, clipEnd(said.at(-1)!.clip)];
      const seen = seenWith(along);
      // A shot that is seen a moment longer than its line, or sooner, is that with the new one as well.
      const beside = new Set(seen.flatMap(({ before, after }) => [...(before && before.start < start ? [before.id] : []), ...(after && clipEnd(after) > end ? [after.id] : [])]));
      const [part] = piecesOf(project, ctx.transcripts, [{ id: assetId, assetId, start: first.start, end: last.end }], { maxPause: null, stumbles: false });
      for (const at of along) removeClip(at.track, at.clip.id);
      const now = recordAgain(ctx, { track, clips: said.map((at) => at.clip) }, asset, part!, beside);
      for (const run of seen) showWith(ctx, run, clip, asset, now);
      for (const seat of seats) seat();
      const { lacks, note } = keepLevel(project, seq, { clip, track }, was);
      if (lacks) ctx.note(note);
      return { ...ctx.describe(clip.id), longerBy: ctx.seconds(clip.duration - (end - start)) };
    },
  }),
];
