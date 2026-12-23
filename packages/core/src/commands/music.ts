/** Music that ends with the video: cut to length where nobody hears it, so that its own ending comes last. */
import { z } from 'zod';
import { sampleKeyframes } from '../ease';
import { fitMusic, GIVE, LEAD, musicRun, noticed, pictureEnd, type MusicFit } from '../musicFit';
import { clockTime, exactFps } from '../time';
import { clipEnd, splitClip } from '../timeline';
import { makeTransition } from '../transitions';
import type { Asset, Clip, Marker, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';

/** Seconds. Shorter than this it is a jingle, and there is nothing to choose from. */
const SHORTEST = 4;
/** What a cut has to be worse than before the music gives up its beginning instead: one that everybody hears is. */
const FIRST_NOTES = 0.95;
/** Ways to cut a piece that somebody can choose from. */
const WAYS = 6;
/** Seconds the ending may be off. Beyond it the music does not fit. */
const OFF = 1.5;
/** Seconds of the blend, which ends just before the beat. */
const BLEND = 0.1;

export const musicCommands = [
  command({
    name: 'fit_music', title: 'Cut music to fit', group: 'edit',
    description:
      'Makes a piece of music end with the video, with its own ending instead of a fade. Leaves out, or plays again, what lies between two places of it that sound alike, on the beat. The result is ordinary clips with short blends. Use it when the length of the video is settled, and again after it changed: the pieces are replaced. The music has to be listened to once before: analyze_media with "repeats".',
    input: z.object({
      clipId: z.string().optional().describe('Any piece of the music. Defaults to the last music on the timeline.'),
      end: z.number().min(0).optional().describe('Second of the timeline at which the music is over. Defaults to the end of the picture.'),
      marker: z.string().optional().describe('Id or name of a marker to end on, instead of end.'),
      begin: z.enum(['keep', 'top', 'free']).default('keep').describe('keep: it goes on beginning as it does now, unless that takes a cut everybody hears. top: from the first note of the song. free: wherever in the song it fits best, often without any cut.'),
      way: z.number().int().min(1).max(WAYS).default(1).describe('2 and higher cut in other places, for when a change can be heard. 1 is the best guess.'),
    }),
    run(ctx, input) {
      const { track, clip } = input.clipId ? ctx.clip(input.clipId) : lastMusic(ctx);
      const asset = clip.kind === 'audio' && clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
      if (!asset) throw new CommandError('Only a sound clip can be cut to fit.', 'For music inside a video, take its sound off first (detach_audio).');
      if (!asset.repeats) throw new CommandError(`Nobody has listened to "${asset.name}" for places that sound alike.`, `Run analyze_media with "repeats" on ${asset.id} first.`);
      const run = musicRun(track, clip);
      if (run.some((c) => c.reversed || c.ramp?.length || c.speed <= 0)) throw new CommandError('This music plays backwards or changes its speed, so its beats are not where they were.', 'Give it one speed with set_speed first.');
      const { start, sourceIn } = run[0]!;
      const end = endOf(ctx, track, run, input);
      const tempo = tempoOf(run[0]!);
      const from = input.begin === 'keep' ? sourceIn : 0;
      const ask = { from, seconds: ((end - start) / exactFps(ctx.fps)) * tempo, later: input.begin === 'free' ? 0 : FIRST_NOTES };
      const [best, ...others] = fitMusic(asset.beats ?? [], asset.repeats, { ...ask, ways: WAYS }) as [MusicFit, ...MusicFit[]];
      if (Math.abs(best.over) > OFF) throw new CommandError(`"${asset.name}" is ${Math.abs(best.over).toFixed(0)} seconds too ${best.over > 0 ? 'short' : 'long'}, and no two places in it sound alike enough to ${best.over > 0 ? 'play a part again' : 'leave a part out'}.`, 'Take another piece of music, or fade it out.');
      const fits = [best, ...others.filter((fit) => Math.abs(fit.over) <= OFF)];
      const fit = fits[input.way - 1];
      if (!fit) throw new CommandError('There is no other way to cut this music to that length.', fits.length > 1 ? `Take one of the first ${fits.length}.` : 'Let the music begin later, or end elsewhere.');
      const pieces = lay(ctx, track, run, asset, fit, end, tempo);
      const joins = pieces.slice(1).map((piece, i) => ({ at: ctx.seconds(piece.start), likeness: fit.jumps[i]!.likeness, wholeBars: fit.jumps[i]!.even }));
      ctx.note(says(ctx, fit, joins, from, end));
      return { clipIds: pieces.map((c) => c.id), joins, endsAt: ctx.seconds(clipEnd(pieces.at(-1)!)), beginsAt: Math.round(fit.from * 100) / 100, pace: Math.round(fit.pace * 1000) / 1000, way: input.way, ways: fits.length };
    },
  }),
];

const isMusic = (ctx: CommandContext, track: Track, clip: Clip): boolean => clip.kind === 'audio' && !!clip.assetId && (track.role === 'music' || ctx.project.assets[clip.assetId]?.role === 'music');

function lastMusic(ctx: CommandContext): { track: Track; clip: Clip } {
  const all = ctx.editableTracks().flatMap((track) => track.clips.filter((clip) => isMusic(ctx, track, clip)).map((clip) => ({ track, clip })));
  const last = all.reduce<(typeof all)[number] | null>((a, b) => (!a || clipEnd(b.clip) > clipEnd(a.clip) ? b : a), null);
  if (!last) throw new CommandError('There is no music on the timeline.', 'Add some with add_clip first.');
  return last;
}

/** Music that was cut to fit runs a little faster or slower than it was played. That is no tempo somebody chose. */
const tempoOf = ({ speed, preservePitch }: Clip): number => (!preservePitch && Math.abs(speed - 1) <= GIVE + 1e-6 ? 1 : speed);

function endOf(ctx: CommandContext, track: Track, run: Clip[], input: { end?: number | undefined; marker?: string | undefined }): number {
  const { start } = run[0]!;
  const next = track.clips[track.clips.indexOf(run.at(-1)!) + 1];
  const end = input.marker !== undefined ? markerOf(ctx, input.marker).at : input.end !== undefined ? ctx.frames(input.end) : Math.min(pictureEnd(ctx.seq, track), next?.start ?? Infinity);
  if (next && end > next.start) throw new CommandError(`"${next.name}" begins on the same track at ${clockTime(ctx.seconds(next.start))}, before the music would be over.`, 'Let the music end there, or move that clip first.');
  if (end - start < ctx.frames(SHORTEST)) throw new CommandError(end <= start ? 'The music begins after it should be over.' : `Only ${ctx.seconds(end - start).toFixed(1)} seconds are left for the music, too few to cut it to fit.`, 'Let it begin earlier or end later.');
  return end;
}

function markerOf(ctx: CommandContext, name: string): Marker {
  const { markers } = ctx.seq;
  const found = markers.find((m) => m.id === name) ?? markers.find((m) => m.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (!found) throw new CommandError(`There is no marker "${name}".`, markers.length ? `Markers: ${markers.map((m) => `${m.id} (${m.name})`).join(', ')}.` : 'Set one with add_marker first.');
  return found;
}

/** One clip in place of all pieces, with every change of level where it was on the timeline. */
function asOne(track: Track, run: Clip[]): Clip {
  const [first, ...rest] = run as [Clip, ...Clip[]];
  for (const [path, plain] of [['audio.volume', 'volume'], ['audio.pan', 'pan']] as const) {
    const keys = run.map((c) => (c.keyframes[path] ?? []).map((k) => ({ ...k, t: k.t + c.start - first.start })));
    // Pieces of one clip still carry the whole curve, each seen from its own start.
    if (run.every((c, i) => c.audio[plain] === first.audio[plain] && JSON.stringify(keys[i]) === JSON.stringify(keys[0]))) continue;
    first.keyframes[path] = run.flatMap((c, i) => {
      const [from, to] = [c.start - first.start, clipEnd(c) - 1 - first.start];
      const value = (t: number) => sampleKeyframes(keys[i], t, c.audio[plain]);
      return [{ t: from, v: value(from), ease: keys[i]!.findLast((k) => k.t <= from)?.ease ?? 'linear' }, ...keys[i]!.filter((k) => k.t > from && k.t < to), { t: to, v: value(to), ease: 'linear' }];
    });
  }
  track.clips = track.clips.filter((c) => !rest.includes(c));
  return first;
}

function lay(ctx: CommandContext, track: Track, run: Clip[], asset: Asset, fit: MusicFit, end: number, tempo: number): Clip[] {
  const rate = exactFps(ctx.fps);
  const speed = tempo * fit.pace;
  const clip = asOne(track, run);
  const { start } = clip;
  if (tempo === 1) clip.preservePitch = fit.pace === 1;
  if (!asset.beats?.length && Math.abs(fit.from - clip.sourceIn) > 0.1) clip.audio.fadeIn = Math.max(clip.audio.fadeIn, ctx.frames(0.15));
  Object.assign(clip, { sourceIn: Math.max(0, fit.from), speed, duration: end - start });
  delete clip.loop;
  clip.audio.fadeOut = 0;
  const pieces = [clip];
  /** Seconds of the timeline at which the piece now playing was at the top of the file, if it had begun there. */
  let origin = start / rate - clip.sourceIn / speed;
  for (const jump of fit.jumps) {
    const beat = origin + jump.from / speed;
    origin = beat - jump.to / speed;
    // The cut comes just before the beat, so the hit is all from the new place and covers the change.
    const frame = Math.floor((beat - LEAD) * rate + 1e-6);
    const piece = splitClip(track, pieces.at(-1)!, frame, ctx.fps, ctx.clipId)!;
    piece.sourceIn = Math.max(0, (frame / rate - origin) * speed);
    piece.transitionIn = makeTransition('dissolve', Math.max(1, ctx.frames(BLEND)), { align: 'end', ease: 'linear', same: jump.same });
    pieces.push(piece);
  }
  const last = pieces.at(-1)!;
  last.duration = Math.max(1, Math.min(last.duration, Math.floor(((asset.duration - last.sourceIn) / speed) * rate + 1e-3)));
  const rings = origin + asset.repeats!.end / speed - clipEnd(last) / rate;
  if (rings > 0.02) last.audio.fadeOut = Math.min(last.duration, ctx.frames(Math.min(0.8, Math.max(0.25, rings + 0.1))));
  return pieces;
}

function says(ctx: CommandContext, fit: MusicFit, joins: { at: number; likeness: number; wholeBars: boolean }[], from: number, end: number): string {
  const said: string[] = [];
  if (fit.from - from > 0.1) said.push(`The music now begins at ${clockTime(fit.from, 0)} of the song.`);
  if (joins.length) {
    const heard = joins.map((j) => ({ ...j, by: noticed(j.likeness, j.wholeBars) }));
    const loud = heard.filter((j) => j.by === 'maybe');
    const places = joins.length > 4 ? `${joins.length} places` : joins.map((j) => clockTime(j.at)).join(' and ');
    said.push(`The music is cut at ${places}. ${loud.length ? `Listen to ${loud.slice(0, 3).map((j) => clockTime(j.at)).join(' and ')}: the change may be heard there.` : heard.every((j) => j.by === 'no') ? 'That should not be heard.' : 'It is hard to hear.'}`);
  }
  const over = Math.abs(fit.over);
  if (over > 0.1) said.push(fit.over > 0 ? `Its ending comes ${over.toFixed(1)} seconds before ${clockTime(ctx.seconds(end))}.` : `The last ${over.toFixed(1)} seconds of its ending are faded out.`);
  else said.push(`Its ending falls on ${clockTime(ctx.seconds(end))}.`);
  return said.join(' ');
}
