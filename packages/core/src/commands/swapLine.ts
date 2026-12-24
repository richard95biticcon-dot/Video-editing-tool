/** Another line that somebody has recorded in the place of one on the timeline: a second hook, or a better take. */
import { z } from 'zod';
import { canReplace, isPictured } from '../alternates';
import { heardAs, keepLevel } from '../balance';
import { camerasBeside, shotsBeside } from '../besides';
import { piecesOf } from '../paper';
import { showInstead } from '../splitScreen';
import { clipEnd, findClip, fitExtras, handles, insertClip, positionOfSourceTime, removeClip, trimEdges, withPartners, type ClipLocation } from '../timeline';
import { alongside, knownMatch } from '../together';
import { audibleClips, type Range } from '../transcripts';
import type { Shot } from '../cameras';
import type { Asset, Clip, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { lookFor } from './atOnce';
import { keepSound, onPicture } from './cameraClips';
import { showOther } from './cameras';
import { command, CommandError, type CommandContext } from './define';
import { frameOthers } from './framing';
import { recordAgain } from './repair';
import { neverTwice } from './voiceFirst';

/** Those of these clips in which somebody is heard, on one track and in their order. A sound that was taken off its picture speaks for it. */
export function saidBy(project: Pick<Project, 'assets'>, seq: Sequence, clipIds: readonly string[]): ClipLocation[] {
  const ids = withPartners(seq, clipIds, false);
  const heard = audibleClips(project, seq).filter(({ clip }) => ids.has(clip.id));
  return heard.filter(({ track }) => track === heard[0]!.track).map(({ clip }) => findClip(seq, clip.id)!).sort((a, b) => a.index - b.index);
}

/** The clips that say the old line, and the pictures and sounds that were recorded with it. A title that is linked to them says something of its own. */
function whoSpeaks(ctx: CommandContext, clipIds: readonly string[]): { said: ClipLocation[]; along: ClipLocation[] } {
  const all = [...withPartners(ctx.seq, clipIds, false)].map((id) => ctx.clip(id));
  const said = saidBy(ctx.project, ctx.seq, clipIds);
  if (!said.length) throw new CommandError(`Nobody is heard in "${all[0]!.clip.name}".`, ctx.actor === 'ai' ? 'replace_media puts another file there and keeps the time it has.' : 'Choose the clip that speaks. "Replace…" puts another file here.');
  const ids = new Set(said.map(({ clip }) => clip.id));
  const [from, to] = [said[0]!.clip.start, clipEnd(said.at(-1)!.clip)];
  if (said[0]!.track.clips.some((c) => !ids.has(c.id) && c.start < to && clipEnd(c) > from)) throw new CommandError('Something else lies between these clips.', 'Choose clips that follow each other.');
  return { said, along: all.filter(({ clip }) => (clip.kind === 'video' || clip.kind === 'audio') && !ids.has(clip.id) && clip.start < to && clipEnd(clip) > from) };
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

/** Shows a file where the old line was seen, as `shot` has it for the new one. Where it has no more, the shots beside it fill in. */
function showWith(ctx: CommandContext, { picture, track, start, end, before, after }: Seen, shot: Clip, asset: Asset, now: (frame: number) => number): void {
  const room = (clip: Clip, of = ctx.project.assets[clip.assetId ?? '']) => handles(clip, of, ctx.fps);
  const [first, last] = [Math.max(before ? clipEnd(before) : now(start), shot.start - room(shot, asset).head), Math.min(after?.start ?? now(end), clipEnd(shot) + room(shot, asset).tail)];
  if (last <= first) return;
  trimEdges(shot, first - shot.start, last - clipEnd(shot), ctx.fps);
  Object.assign(picture, { assetId: asset.id, name: asset.name, start: first, duration: last - first, sourceIn: shot.sourceIn, speed: shot.speed });
  fitExtras(picture);
  insertClip(track, picture);
  if (before) trimEdges(before, 0, Math.min(first - clipEnd(before), room(before).tail), ctx.fps);
  if (after) trimEdges(after, -Math.min(after.start - last, room(after).head), 0, ctx.fps);
}

/** What a recording that ran at the same time has of a line. Null when it did not. */
function besideLine({ project, fps }: CommandContext, line: Clip, { id, duration }: Asset): Clip | null {
  const match = knownMatch(project, line.assetId!, id);
  return match && alongside(line, line, match, duration, fps);
}

/** Which cameras show a line that a recorder beside them took down, in seconds of the recorder. */
function filmedBeside({ project, transcripts, actor }: CommandContext, { id, name }: Asset, { start, end }: Range): Shot[] {
  const cameras = camerasBeside(project, id);
  if (!cameras.length) throw new CommandError(`"${name}" is only a sound, and this line is seen as well.`, 'Choose a line that was filmed.');
  // A view of everybody belongs to the beginning of a video, not to that of a line in the middle of it.
  const shots = shotsBeside(project, transcripts, [{ assetId: id, from: start, start, end }], { wideEvery: 0 });
  if (!shots.length) throw new CommandError(`No camera ran while this was said in "${name}".`, actor === 'ai' ? 'Choose a line that was filmed.' : 'Choose a line that was filmed, or show other pictures over it.');
  return shots;
}

/**
 * Shows what the cameras beside a recorder filmed while a new line was said. The camera that was seen before keeps its framing and its colours, and gives
 * way where another one shows who speaks. Those that share the frame all stay. Gives the shots that show their middle until somebody has looked for faces.
 */
function showCameras(ctx: CommandContext, runs: readonly Seen[], line: Clip, shots: readonly Shot[], now: (frame: number) => number): string[] {
  const at = (seconds: number): number => Math.round(positionOfSourceTime(line, seconds, ctx.fps));
  const parts = shots.map(({ assetId, start, end }, i) => ({ camera: ctx.asset(assetId), from: i ? at(start) : 0, to: i < shots.length - 1 ? at(end) : Infinity }));
  const whole = clone(line);
  return runs.flatMap((run) => {
    const was = ctx.project.assets[run.picture.assetId ?? ''];
    const own = was?.kind === 'video' ? besideLine(ctx, whole, was) : null;
    const camera = own?.duration === whole.duration ? was! : parts[0]!.camera;
    showWith(ctx, run, camera === was ? own! : besideLine(ctx, whole, camera)!, camera, now);
    onPicture(run.picture, camera);
    if (runs.some((other) => other !== run && other.start < run.end && other.end > run.start)) return [];
    const [from, to] = [run.picture.start, clipEnd(run.picture)];
    if (camera !== was) return frameOthers(ctx, [run.picture], new Set(run.picture.fit === 'cover' ? [run.picture.id] : [])).map((c) => c.id);
    return parts.flatMap((part) => showOther(ctx, part.camera, run.track.clips.filter((c) => c.start >= from && clipEnd(c) <= to).map((c) => c.id), part.from, part.to).middle);
  });
}

export const swapLineCommands = [
  command({
    name: 'swap_line', title: 'Put another line here', group: 'edit',
    description: 'Puts another line that was recorded, such as another hook or a better take, in the place of a clip in which somebody speaks. The clip becomes as long as that line and keeps its framing, its effects and how loud it is. Its captions say the new words, and everything behind it moves along, so nothing has to be trimmed or captioned afterwards. A line of a sound recorder is shown by the camera that ran beside it and shows who speaks. replace_media keeps the length instead and begins at a second of the file, which suits pictures.',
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
      if (!canReplace(asset, true)) throw new CommandError(`"${asset.name}" has no sound.`, 'Choose a line that was filmed.');
      let { said, along } = whoSpeaks(ctx, clipIds);
      if (said[0]!.track.kind === 'video' && !isPictured(asset)) {
        for (const at of said) keepSound(ctx, at.clip);
        ({ said, along } = whoSpeaks(ctx, clipIds));
      }

      const [{ clip, track }] = said as [ClipLocation];
      const old = clip.assetId;
      const was = heardAs(project.assets, { clip, track });
      const seats = [said[0]!, ...along].map((at) => showInstead(project, seq, at.clip));
      const [start, end] = [clip.start, clipEnd(said.at(-1)!.clip)];
      const seen = seenWith(along);
      // A shot that is seen a moment longer than its line, or sooner, is that with the new one as well.
      const beside = new Set(seen.flatMap(({ before, after }) => [...(before && before.start < start ? [before.id] : []), ...(after && clipEnd(after) > end ? [after.id] : [])]));
      const [part] = piecesOf(project, ctx.transcripts, [{ id: assetId, assetId, start: first.start, end: last.end }], { maxPause: null, stumbles: false });
      const [pictures, sounds] = [seen.filter((run) => run.track.kind === 'video'), seen.filter((run) => run.track.kind === 'audio')];
      const shots = pictures.length && !isPictured(asset) ? filmedBeside(ctx, asset, part!) : [];
      for (const at of along) removeClip(at.track, at.clip.id);
      const now = recordAgain(ctx, { track, clips: said.map((at) => at.clip) }, asset, part!, beside);
      const longerBy = ctx.seconds(clip.duration - (end - start));
      // The other side of the same recording plays the new one as well. Another microphone goes on beside the line when it ran then, and nothing else is heard with it.
      for (const run of sounds) {
        const microphone = run.picture.assetId === old ? asset : ctx.asset(run.picture.assetId!);
        const beside = microphone === asset ? run.picture.assetId === old && clone(clip) : besideLine(ctx, clip, microphone);
        if (beside) showWith(ctx, run, beside, microphone, now);
      }
      const { lacks, note } = keepLevel(project, seq, { clip, track }, was);
      if (lacks) ctx.note(note);
      if (!shots.length) for (const run of pictures) showWith(ctx, run, clone(clip), asset, now);
      const middle = shots.length ? showCameras(ctx, pictures, clip, shots, now) : [];
      for (const seat of seats) seat();
      if (pictures.length === 1) neverTwice(ctx, pictures.flatMap(({ picture, after }) => [picture.id, ...(after ? [after.id] : [])]));
      lookFor(ctx, middle);
      return { ...ctx.describe(clip.id), longerBy, ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),
];
