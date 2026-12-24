/** Another line that somebody has recorded in the place of one on the timeline: a second hook, or a better take. */
import { z } from 'zod';
import { canReplace } from '../alternates';
import { isBalanced, markBalanced } from '../balance';
import { playedLoudness } from '../levels';
import { piecesOf } from '../paper';
import { showInstead } from '../splitScreen';
import { clipEnd, findClip, insertClip, removeClip, withPartners, type ClipLocation } from '../timeline';
import { audibleClips } from '../transcripts';
import type { Clip, Project, Sequence } from '../types';
import { command, CommandError, invoke, type CommandContext } from './define';
import { lookCommands } from './look';
import { recordAgain } from './repair';

const setAudio = lookCommands.find((c) => c.name === 'set_audio') as Extract<(typeof lookCommands)[number], { name: 'set_audio' }>;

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

/** Turns a clip up or down by as much as its new recording is quieter or louder than the one before. */
function keepLevel(ctx: CommandContext, clip: Clip, was: number | undefined, balanced: boolean): void {
  const { assets } = ctx.project;
  const now = playedLoudness(assets, clip);
  if (was !== undefined && now !== undefined) invoke(ctx, setAudio, { clipIds: [clip.id], volumeBy: Math.round((was - now) * 10) / 10 });
  if (balanced) markBalanced(assets, clip);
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
      const [level, balanced] = [playedLoudness(project.assets, clip), isBalanced(project.assets, clip)];
      const seats = [said[0]!, ...along].map((at) => showInstead(project, seq, at.clip));
      const end = clipEnd(said.at(-1)!.clip);
      const before = end - clip.start;
      const [part] = piecesOf(project, ctx.transcripts, [{ id: assetId, assetId, start: first.start, end: last.end }], { maxPause: null, stumbles: false });
      for (const at of along) removeClip(at.track, at.clip.id);
      recordAgain(ctx, { track, clips: said.map((at) => at.clip) }, asset, part!);
      const partners = along.filter((at, i) => along.findIndex((other) => other.track === at.track) === i);
      for (const at of partners) {
        Object.assign(at.clip, { assetId, name: asset.name, start: clip.start, duration: clip.duration, sourceIn: clip.sourceIn, speed: clip.speed });
        insertClip(at.track, at.clip);
      }
      for (const seat of seats) seat();
      keepLevel(ctx, clip, level, balanced);
      return { ...ctx.describe(clip.id), longerBy: ctx.seconds(clip.duration - before) };
    },
  }),
];
