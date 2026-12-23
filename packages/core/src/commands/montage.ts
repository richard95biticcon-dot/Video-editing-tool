/** A first cut to music in one edit. What it makes are ordinary clips: every cut can be moved, every shot swapped or slipped afterwards. */
import { z } from 'zod';
import { backgroundLevel } from '../ambience';
import { isKeptClosed, mainTrack } from '../closed';
import { scenesOf } from '../floor';
import { MONTAGE_PACES, planMontage, pulsesOn } from '../montage';
import { cutsHard } from '../reframe';
import { exactFps } from '../time';
import { clearRange, clipEnd, handles, insertClip, isFree, removeClip, trimTail, withPartners } from '../timeline';
import type { Asset, Clip, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { clipFromAsset, putClip, sourceRange } from './edit';
import { follow } from './framing';
import { endMusicAt, storyEnd } from './repair';
import { at } from './schemas';

/** Seconds between the end of the picture and the music in which the first shot simply begins earlier. After longer, somebody left that gap on purpose. */
const HOLE = 1;
/** Seconds that a photo needs to be crossed. In less a pan shows hardly more than its middle. */
const CROSS = 1.5;

export const montageCommands = [
  command({
    name: 'cut_to_music', title: 'Cut shots to the music', group: 'edit',
    description:
      'Makes a first cut to music in one go, for a travel reel, a montage or a product film without words: puts shots onto the main track so that every cut lies on a beat. Quiet parts of the song get long shots, full parts short ones, and where the music changes there is a cut. Of each film the best seconds are taken (its marked parts, else what is sharp, calm and moves), films with many pictures a second play in slow motion, photos move slowly, and a frame that shows only a part of a film goes with what moves in it. It uses the music on the timeline or lays songId under the shots. Give the shots in the order in which they tell the story. The beats of the song and the best seconds of the films are found out first when nobody has yet, which is free and takes a while with many films. For cuts that are there already use snap_cuts_to_beat.',
    input: z.object({
      shots: z.array(z.object({ assetId: z.string().describe('A film or a picture.'), from: z.number().min(0).optional().describe('Second of the file from which on it may be seen.'), to: z.number().min(0).optional() })).min(1).max(400).describe('What is seen, in this order.'),
      songId: z.string().optional().describe('A song from the library to lay under it. It takes the place of the music that lies there. Left out: the music on the timeline.'),
      songFrom: z.number().min(0).optional().describe('With songId: the second of the song at which it begins.'),
      at: at.optional().describe('Where the first shot begins, seconds. Left out: where the main track ends.'),
      seconds: z.number().min(1).max(3600).optional().describe('How long it gets. Shots come back with other seconds of them until it is full. Left out: every shot is seen once.'),
      toEnd: z.boolean().default(false).describe('Until the music ends, in place of seconds.'),
      pace: z.enum(MONTAGE_PACES).default('music').describe('music: from about 4 seconds a shot where the song is quiet to 1 where it is full. calm: half as many cuts. fast: twice as many.'),
      beats: z.number().int().min(1).max(32).optional().describe('This many beats for every shot, in place of a pace that follows the music.'),
      slow: z.boolean().default(true).describe('Films with many pictures a second play in slow motion.'),
      sound: z.enum(['off', 'quiet']).default('off').describe('What was recorded with the shots: off, or quietly under the music.'),
      replace: z.boolean().default(false).describe('Takes the place of what is on the main track from "at" on, or of all of it.'),
      endMusic: z.boolean().default(true).describe('The music ends with the last shot when it would go on longer.'),
    }),
    run(ctx, input) {
      const main = mainTrack(ctx.seq);
      if (!main) throw new CommandError('This timeline has no main track.', 'Make a new timeline for it.');
      ctx.assertEditable(main);
      const shots = input.shots.map((shot) => ({ ...shot, asset: seenIn(ctx, shot.assetId) }));

      const full = main.clips.length ? clipEnd(main.clips.at(-1)!) : 0;
      const wanted = input.at !== undefined ? ctx.frames(input.at) : input.replace ? 0 : full;
      const goesOn = !input.songId && goOn(ctx, input.replace ? [full, storyEnd(ctx.seq)] : [wanted]);
      const track = input.songId ? laySong(ctx, ctx.asset(input.songId), wanted, input.songFrom) : songTrack(ctx, wanted);
      const known = track.clips.filter((c) => ctx.project.assets[c.assetId ?? '']?.beats?.length);
      const [begins, ends] = [known[0]!.start, clipEnd(known.at(-1)!)];
      const start = input.at === undefined && !ctx.seq.closedUp && begins - wanted > ctx.frames(HOLE) ? begins : isKeptClosed(ctx.seq, main) && !input.replace ? Math.min(wanted, full) : wanted;
      if (start >= ends) throw new CommandError('The music is over where the pictures end.', ctx.actor === 'ai' ? 'Use replace, or give an earlier "at".' : 'Let the shots take the place of what is there, or make the music longer.');

      // The end lies on a beat as well, unless it is that of the music.
      const limit = input.seconds ? start + ctx.frames(input.seconds) : ends;
      const end = limit >= ends ? ends : (pulsesOn(ctx.project, track, ctx.fps).findLast((p) => p.at > start && p.at <= limit + 1)?.at ?? limit);
      const { cuts, left } = planMontage(ctx.project, track, { shots, start, end, fill: input.toEnd || input.seconds !== undefined, pace: input.pace, beats: input.beats, slow: input.slow }, ctx.fps);
      if (!cuts.length) throw new CommandError('None of these shots lasts for a single beat.', 'Take longer films, or photos.');

      const stop = cuts.at(-1)!.end;
      if (input.replace) empty(ctx, main, start);
      else if (!isFree(main, start, stop)) throw new CommandError(`"${main.name}" is occupied there.`, ctx.actor === 'ai' ? 'Use replace to take the place of what is there, or leave "at" out to go on after it.' : 'Let the shots take the place of what is there, or go on after it.');
      const made = cuts.map((cut, i) => {
        const asset = shots[cut.shot]!.asset;
        const frames = cut.end - cut.start;
        const clip = clipFromAsset(ctx, asset, cut.start, { from: cut.from, seconds: ctx.seconds(frames) });
        Object.assign(clip, { duration: frames, speed: cut.speed });
        frameShot(ctx, clip, asset, i % 2 === 1);
        if (input.sound === 'off') clip.audio.muted = asset.kind === 'video';
        else if (asset.hasAudio) {
          clip.audio.volume = backgroundLevel(ctx.project, ctx.seq, asset, clip);
          // Sounds of two places would click where they meet.
          clip.audio.fadeIn = clip.audio.fadeOut = Math.min(ctx.frames(0.1), Math.floor(frames / 3));
        }
        insertClip(main, clip);
        return { clipId: clip.id, shot: cut.shot, assetId: asset.id, start: ctx.seconds(cut.start), seconds: ctx.seconds(frames), from: cut.from, speed: cut.speed };
      });
      const over = storyEnd(ctx.seq);
      if (input.endMusic && (stop === over || goesOn) && ends > over + 1 && ctx.canEdit(track)) endMusicAt(ctx, track, over);
      if (limit > ends + ctx.frames(HOLE)) ctx.note(`The music is over after ${((ends - start) / exactFps(ctx.fps)).toFixed(1)} s, so the cut gets no longer than that.`);

      if (left.length) {
        const pulses = pulsesOn(ctx.project, track, ctx.fps);
        const beat = pulses.length > 1 ? (pulses.at(-1)!.at - pulses[0]!.at) / (pulses.length - 1) : 0;
        const out = left.map((i) => shots[i]!);
        const short = out.filter((shot) => isShort(shot, ctx.seconds(beat)));
        const late = out.filter((shot) => !short.includes(shot));
        const helps = [...(input.pace === 'fast' || input.beats ? [] : ['a faster pace']), limit >= ends ? 'longer music' : 'a longer cut'].join(' or ');
        ctx.note([
          late.length && `${called(late)} found no place ${limit >= ends ? 'before the music is over' : `in ${ctx.seconds(stop - start).toFixed(1)} s`}. ${helps[0]!.toUpperCase()}${helps.slice(1)} makes room for more.`,
          short.length && `${called(short)} ${short.length > 1 ? 'are' : 'is'} shorter than a beat and stayed out.`,
        ].filter(Boolean).join(' '));
      }
      return { cuts: made, trackId: track.id, start: ctx.seconds(start), end: ctx.seconds(stop), left: left.map((i) => shots[i]!.assetId) };
    },
  }),
];

interface Seen {
  asset: Asset;
  from?: number | undefined;
  to?: number | undefined;
}
const called = (shots: readonly Seen[]): string => (shots.length > 1 ? `${shots.length} shots` : `"${shots[0]!.asset.name}"`);
const isShort = ({ asset, from = 0, to = asset.duration }: Seen, beat: number): boolean => asset.kind === 'video' && !asset.loops && Math.min(to, asset.duration) - from < beat;

/** What a shot shows of a picture that is wider or taller than the frame: people or what moves in a film, and a photo from one side to the other. */
function frameShot(ctx: CommandContext, clip: Clip, asset: Asset, other: boolean): void {
  if (asset.kind === 'video') {
    if (clip.fit === 'cover' && !asset.loops) follow(clip, asset, ctx.seq, scenesOf([clip], asset, ctx.fps), 1);
    return;
  }
  const crosses = clip.fit === 'cover' && clip.duration >= ctx.frames(CROSS) && cutsHard(asset, ctx.seq);
  const [one, two] = !crosses ? ['push-in', 'pull-out'] : asset.width > asset.height ? ['pan-right', 'pan-left'] : ['tilt-up', 'tilt-down'];
  clip.motionLoop = { id: (other ? two : one)!, duration: clip.duration, strength: 1 };
}

function seenIn(ctx: CommandContext, assetId: string): Asset {
  const asset = ctx.asset(assetId);
  if (asset.kind !== 'video' && asset.kind !== 'image') throw new CommandError(`"${asset.name}" cannot be seen.`, 'Give films and pictures as shots, and the song as songId.');
  // It refuses what cannot be used, and says why.
  sourceRange(ctx, asset, {});
  return asset;
}

const unheard = ({ actor }: CommandContext, asset: Pick<Asset, 'id' | 'name' | 'beats'>): CommandError =>
  asset.beats ? new CommandError(`No steady beat was found in "${asset.name}".`, 'Take music with drums.')
    : new CommandError(`The beats of "${asset.name}" are not known yet.`, actor === 'ai' ? `Run analyze_media with "beats" and "repeats" on ${asset.id} first.` : 'Choose "Find the beats" beside it in the Audio panel.');

/** Music that was cut off where the pictures end goes on to the end of its file again. False when there is none. */
function goOn(ctx: CommandContext, cutOffAt: readonly number[]): boolean {
  let any = false;
  for (const track of ctx.editableTracks()) {
    const last = track.role === 'music' ? track.clips.at(-1) : undefined;
    const asset = ctx.project.assets[last?.assetId ?? ''];
    if (!last || !asset || !cutOffAt.some((frame) => Math.abs(clipEnd(last) - frame) <= ctx.frames(HOLE))) continue;
    trimTail(last, Math.min(handles(last, asset, ctx.fps).tail, ctx.frames(asset.duration)), ctx.fps);
    any = true;
  }
  return any;
}

/** The track with the music that goes on after a frame. */
function songTrack(ctx: CommandContext, from: number): Track {
  const file = (id: string | undefined) => ctx.project.assets[id ?? ''];
  const plays = (track: Track) => track.kind === 'audio' && track.clips.some((c) => clipEnd(c) > from && file(c.assetId)?.beats?.length);
  const found = ctx.seq.tracks.find((t) => t.role === 'music' && plays(t)) ?? ctx.seq.tracks.find(plays);
  if (found) return found;
  const silent = ctx.seq.tracks.filter((t) => t.role === 'music').flatMap((t) => t.clips).find((c) => clipEnd(c) > from && !file(c.assetId)?.beats?.length);
  if (silent) throw unheard(ctx, file(silent.assetId) ?? { id: '', name: silent.name });
  const over = ctx.seq.tracks.some((t) => t.role === 'music' && t.clips.length);
  throw new CommandError(over ? 'The music is over where the pictures end.' : 'There is no music on the timeline.', ctx.actor === 'ai' ? (over ? 'Use replace, or give an earlier "at".' : 'Give a song from the library as songId.') : over ? 'Let the shots take the place of what is there, or make the music longer.' : 'Choose a song first.');
}

/** Lays a song down in place of the music that is there from this frame on. */
function laySong(ctx: CommandContext, song: Asset, start: number, from = 0): Track {
  if (song.kind !== 'audio') throw new CommandError(`"${song.name}" is no sound file.`, 'Take a song from the library.');
  if (!song.beats?.length) throw unheard(ctx, song);
  const clip = clipFromAsset(ctx, song, start, sourceRange(ctx, song, { from }));
  const track = ctx.seq.tracks.find((t) => t.role === 'music' && ctx.canEdit(t));
  if (track) clearRange(track, start, Number.MAX_SAFE_INTEGER, ctx.fps, ctx.clipId);
  putClip(ctx, clip, { role: 'music', mode: 'place', ...(track ? { track } : {}) });
  return ctx.seq.tracks.find((t) => t.clips.some((c) => c.id === clip.id))!;
}

/** Clears the main track from a frame on, with the sound that belongs to its shots. */
function empty(ctx: CommandContext, main: Track, start: number): void {
  const gone = withPartners(ctx.seq, main.clips.filter((c) => c.start >= start).map((c) => c.id), false);
  for (const track of ctx.editableTracks()) for (const clip of [...track.clips]) if (gone.has(clip.id)) removeClip(track, clip.id);
  clearRange(main, start, Number.MAX_SAFE_INTEGER, ctx.fps, ctx.clipId);
}
