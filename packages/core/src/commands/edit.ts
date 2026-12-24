/** Cutting: placing, splitting, trimming, moving, removing and retiming clips. */
import { original } from 'immer';
import { z } from 'zod';
import { canReplace, isFootage, isReplaceable, soundsOf, soundWithin, spareTake } from '../alternates';
import { backgroundLevel, UNMEASURED } from '../ambience';
import { heardAs, isMixed, joinVoices, keepLevel, turned } from '../balance';
import { follow, goAlong, holdsBack, isKeptClosed, mainTrack, nearestCut, reorder } from '../closed';
import { makeClip, makeSequence, makeTrack } from '../defaults';
import { sharedEdges } from '../edges';
import { clipAtFrame } from '../evaluate';
import { bringsVoice } from '../filmed';
import { keepOnFilm } from '../follow';
import { withoutGlimpses } from '../glimpses';
import { headlineOf } from '../headlines';
import { heardInStep } from '../inStep';
import { inkNew } from '../legible';
import { alongMove, motionPreset, travels } from '../motion';
import { stopMusic } from '../musicFit';
import { closeRemnants } from '../remnants';
import { settleTimed } from '../repair';
import { moveRow, roomInRow, type End } from '../rows';
import { carryWords, wordsOver } from '../sameSound';
import { copyOf, exchange, ownShot, seenWith, sharers, showInstead } from '../splitScreen';
import {
  allClips, clearRange, clipEnd, closeGap, extractRanges, filledPart, findClip, framesTo, freeTrack, handles, insertClip, isFree,
  momentIn, removeClip, roundOf, secondsIn, sortTrack, sourceSpan, sourceTimeAt, splitClip, trackAccepts, trimEdges, trimHead, trimTail, untie, withPartners, type ClipLocation,
} from '../timeline';
import { soundRole } from '../sounds';
import { exactFps } from '../time';
import type { Asset, Clip, Sequence, Track, TrackRole } from '../types';
import { clone } from '../util';
import { keepSound } from './cameraClips';
import { command, CommandError, inSteps, type CommandContext } from './define';
import { endMusic, storyEnd } from './ending';
import { cutFirst, cutThere, moveIn, type Move } from './moveIn';
import { cutBeside, leadersOf, makeRoom } from './room';
import { alone, at, beat, clipIds, fit, motionLoop, ripple, toEnd, trackRole } from './schemas';

/** A clip of no more frames than this is a leftover of cutting, and would flash by. */
const SCRAP = 2;

const ROLE_FOR_ASSET: Partial<Record<NonNullable<Asset['role']>, TrackRole>> = { voiceover: 'voice', music: 'music', sfx: 'sfx', logo: 'overlay', cutout: 'overlay' };

export const placeMode = z
  .enum(['place', 'append', 'insert', 'overwrite'])
  .describe('place: use free space, moving to another track if occupied (safest). append: after the last clip on the track. insert: push everything later to the right. overwrite: replace what is there.');

/** Puts a finished clip on the timeline according to the mode, creating a track when nothing suitable is free. That the clips put there `together` need a track each is nothing to tell. */
export function putClip(ctx: CommandContext, clip: Clip, opts: { track?: Track; role?: TrackRole; mode: z.infer<typeof placeMode>; together?: ReadonlySet<string> }): void {
  const kind = clip.kind === 'audio' ? 'audio' : 'video';
  const { seq } = ctx;
  if (opts.track && !trackAccepts(opts.track, clip)) throw new CommandError(`"${opts.track.name}" is ${opts.track.kind === 'audio' ? 'an audio' : 'a video'} track and cannot hold a ${clip.kind} clip.`, `Use a ${kind} track: ${seq.tracks.filter((t) => t.kind === kind).map((t) => `${t.id} (${t.name})`).join(', ')}.`);
  if (opts.track) ctx.assertEditable(opts.track);

  const preferred = opts.track ?? seq.tracks.find((t) => t.kind === kind && t.role === opts.role && ctx.canEdit(t)) ?? seq.tracks.find((t) => t.kind === kind && t.role !== 'captions' && ctx.canEdit(t));
  let track = preferred;
  // A new graphic or b-roll goes in front of the others there. A free place behind a full scene would hide it.
  const covered = (t: Track) => (t.role === 'overlay' || t.role === 'broll') && seq.tracks.slice(seq.tracks.indexOf(t) + 1).some((o) => o.role === t.role && !o.hidden && !isFree(o, clip.start, clipEnd(clip)));
  if (track && opts.mode === 'append') clip.start = track.clips.length ? clipEnd(track.clips[track.clips.length - 1]!) : 0;
  else if (track && opts.mode === 'insert') {
    clip.start = cutBeside([track], clip.start);
    makeRoom(ctx, [track], clip.start, clip.duration);
  }
  else if (track && opts.mode === 'overwrite') clearRange(track, clip.start, clipEnd(clip), ctx.fps, ctx.clipId);
  else if (!track || !isFree(track, clip.start, clipEnd(clip)) || (!opts.track && covered(track))) {
    const lane = opts.track ? opts.track.role : opts.role;
    // The main track holds the story. What does not fit in there is shown over it.
    const role = lane === 'main' ? 'broll' : lane === 'captions' ? undefined : lane;
    const free = freeTrack(seq, kind, clip.start, clipEnd(clip), role, ctx.actor === 'ai', (t) => !covered(t));
    const row = (t: Track | undefined) => (t ? seq.tracks.indexOf(t) : -1);
    const titles = seq.tracks.findIndex((t) => t.role === 'overlay');
    // A picture that silently lands underneath the one it was meant to sit beside would be invisible, and one in front of the titles would hide them.
    const seen = kind === 'audio' || (row(free) > row(preferred) && !(role === 'broll' && titles >= 0 && row(free) > titles));
    if (free && seen) track = free;
    else {
      const own = seq.tracks.findLastIndex((t) => t.kind === kind && role !== undefined && t.role === role);
      const highest = seq.tracks.findLastIndex((t) => t.kind === kind && t.role !== 'captions');
      // Titles stand in front of every picture, also where no track for them is left.
      const index = kind === 'audio' ? seq.tracks.length : (own >= 0 || (preferred && role !== 'overlay') ? Math.max(own, row(preferred)) : highest) + 1;
      seq.tracks.splice(index, 0, ctx.newTrack(kind, role ? { role } : {}));
      track = seq.tracks[index]!;
    }
    if (preferred && !isFree(preferred, clip.start, clipEnd(clip), opts.together)) ctx.note(`"${preferred.name}" was occupied there, so it went on ${track.name === preferred.name ? 'another track like it' : `"${track.name}"`}.`);
  }
  insertClip(track!, clip);
}

/** A copy among others. Room was made for the picture, and what is seen or heard over a neighbour of it goes beside that. */
export function putCopy(ctx: CommandContext, clip: Clip, { mode, ...where }: Parameters<typeof putClip>[2]): void {
  // What would be heard or seen before the video begins.
  if (clipEnd(clip) <= 0) return;
  if (clip.start < 0) trimHead(clip, -clip.start, ctx.fps);
  putClip(ctx, clip, { ...where, mode: mode !== 'insert' ? mode : where.track?.role === 'captions' ? 'overwrite' : 'place' });
}

/** Whether copies go into the row of a main track without gaps. Otherwise they lie over it, where there is room. */
export const goesInRow = (ctx: CommandContext, tracks: readonly (Track | undefined)[], mode: string): boolean =>
  mode === 'place' && tracks.some((t) => t && isKeptClosed(ctx.seq, t) && ctx.canEdit(t));

/**
 * Puts copies into the row, at the cut nearest to where they are wanted. Everything behind it makes room first, so that what lay over them finds its
 * place over them again.
 */
export function putInRow(ctx: CommandContext, copies: readonly { clip: Clip; track?: Track | undefined; role?: TrackRole | undefined }[], target: number): void {
  const main = mainTrack(ctx.seq)!;
  const before = original(ctx.seq) as Sequence;
  const row = copies.filter((c) => c.track?.id === main.id).map(({ clip }) => ({ clip, was: clip.start })).sort((a, b) => a.was - b.was);
  let cut = nearestCut(main, target);
  const length = row.reduce((sum, { clip }) => sum + clip.duration, 0);
  for (const clip of main.clips) if (clip.start >= cut) clip.start += length;
  for (const { clip } of row) {
    clip.start = cut;
    cut += clip.duration;
    insertClip(main, clip);
  }
  goAlong(ctx.seq, before, (track) => ctx.canEdit(track), { assets: ctx.project.assets, captions: true });
  for (const { clip, track, role } of copies) {
    if (track?.id === main.id) continue;
    const home = row.findLast(({ was }) => was <= clip.start) ?? row[0]!;
    clip.start = Math.max(0, clip.start + home.clip.start - home.was);
    putClip(ctx, clip, { ...(track ? { track } : {}), ...(role ? { role } : {}), mode: 'place' });
  }
}

/**
 * Where each clip goes when the first one is sent to another track: the rest keep their distance from it. The whole set
 * stops at the outermost track together, because letting clips stop one by one would pile them onto the same track.
 */
function destinations(ctx: CommandContext, clips: readonly { clip: Clip; track: Track }[], lead: { clip: Clip; track: Track }, trackId: string | undefined): (track: Track) => Track {
  const { tracks } = ctx.seq;
  const same = tracks.filter((t) => t.kind === lead.track.kind);
  if (!trackId) return (track) => track;
  const target = ctx.track(trackId);
  if (!trackAccepts(target, lead.clip)) throw new CommandError(`"${target.name}" cannot hold a ${lead.clip.kind} clip.`, `Use one of: ${same.map((t) => `${t.id} (${t.name})`).join(', ')}.`);
  const rows = clips.filter((c) => c.track.kind === lead.track.kind).map((c) => same.indexOf(c.track));
  const offset = Math.min(same.length - 1 - Math.max(...rows), Math.max(-Math.min(...rows), same.indexOf(target) - same.indexOf(lead.track)));
  return (track) => (track.kind === lead.track.kind ? same[same.indexOf(track) + offset]! : track);
}

const MOVE = z.object({
  clipIds,
  to: at.optional(),
  by: z.number().optional().describe('Seconds, negative is earlier.'),
  trackId: z.string().optional().describe('Destination for the first clip; others keep their relative tracks.'),
  mode: z.enum(['overwrite', 'insert', 'place']).default('overwrite'),
  alone: alone.optional(),
});

/** Every clip that a move is about, with the tracks it comes from and goes to, and by how many frames they move. */
function movesOf(ctx: CommandContext, input: z.output<typeof MOVE>): { plan: Move[]; by: number } {
  const { seq } = ctx;
  const moving = [...(input.alone ? new Set(input.clipIds) : withPartners(seq, input.clipIds))].map((id) => ctx.clip(id));
  const row = input.alone && moving.find(({ track }) => isKeptClosed(seq, track))?.track;
  if (row) throw new CommandError(`"${row.name}" is kept without gaps, so a shot there takes its sound along.`, ctx.actor === 'ai' ? 'Leave alone out, or move the sound instead.' : 'Move the sound instead, or switch "Without gaps" off.');
  const lead = ctx.clip(input.clipIds[0]!);
  const earliest = Math.min(...moving.map((m) => m.clip.start));
  const destination = destinations(ctx, moving, lead, input.trackId);
  const plan = moving.map(({ clip, track }) => {
    const dest = destination(track);
    ctx.assertEditable(dest);
    return { from: track, dest, clip: clone(clip) };
  });
  return { plan, by: Math.max(-earliest, input.to !== undefined ? ctx.frames(input.to) - earliest : ctx.frames(input.by ?? 0)) };
}

/** How far a clip can grow at each end before its file runs out. */
const roomIn = (ctx: CommandContext, clip: Clip) => handles(clip, clip.assetId ? ctx.project.assets[clip.assetId] : undefined, ctx.fps);

/** A clip and everything linked to it, in the order of time. */
const linked = (ctx: CommandContext, id: string): ClipLocation[] => [...withPartners(ctx.seq, [id], false)].map((p) => ctx.clip(p)).sort((a, b) => a.clip.start - b.clip.start);

/** What changes its edges together with a clip. Words that are heard in front of a shot, from before something was cut out of it, stay as they are. */
function edgesOf(ctx: CommandContext, id: string): ClipLocation[] {
  const [{ clip }, partners] = [ctx.clip(id), linked(ctx, id)];
  if (clip.kind === 'audio') return partners;
  const own = new Set(heardInStep(clip, partners.flatMap((p) => (p.clip.kind === 'audio' ? [p.clip] : [])), ctx.fps));
  return partners.filter((p) => p.clip.kind !== 'audio' || own.has(p.clip));
}

/** Clips with the edges that move: every picture on its own, and the pieces of a sound that was cut up as one. */
const rowsOf = (clips: ClipLocation[]): ClipLocation[][] => [...new Set(clips.map((c) => c.track))].flatMap((track) => {
  const row = clips.filter((c) => c.track.id === track.id);
  return track.kind === 'audio' ? [row] : row.map((c) => [c]);
});

/**
 * At which ends of a shot the sound of a picture that lies over it has taken the place of its own, such as that of a second camera. The shot's own sound
 * does not reach its edge there. It stays as it is while that edge moves, and gives way only to a shot that gets shorter than that.
 */
function heardFromOver(ctx: CommandContext, { clip: shot, track: lane }: ClipLocation, row: readonly ClipLocation[]): { head: boolean; tail: boolean } {
  const { track, index } = row[0]!;
  if (track.kind !== 'audio' || lane.role !== 'main') return { head: false, tail: false };
  const [from, to] = [row[0]!.clip.start, clipEnd(row.at(-1)!.clip)];
  const isOver = (sound: Clip | undefined): boolean => !!sound?.linkId && !lane.clips.some((c) => c.linkId === sound.linkId)
    && ctx.seq.tracks.some((t) => t.kind === 'video' && t.clips.some((c) => c.linkId === sound.linkId && c.start < clipEnd(shot) && clipEnd(c) > shot.start));
  const [before, behind] = [track.clips[index - 1], track.clips[row.at(-1)!.index + 1]];
  return { head: from > shot.start && !!before && clipEnd(before) === from && isOver(before), tail: to < clipEnd(shot) && behind?.start === to && isOver(behind) };
}

/** Everything whose edges go along when a clip is trimmed, with what is linked to it. `done` are the clips that are trimmed anyway. */
function alongside(ctx: CommandContext, input: { clipId: string; with?: string[] | undefined }, moved: { head: boolean; tail: boolean }, done: readonly ClipLocation[]) {
  for (const id of input.with ?? []) ctx.clip(id);
  const taken = new Set(done.map((d) => d.clip.id));
  return sharedEdges(ctx.seq, input.clipId, moved, input.with, (track) => ctx.canEdit(track)).flatMap(({ id, head, tail }) => {
    const fresh = edgesOf(ctx, id).filter((p) => !taken.has(p.clip.id));
    for (const p of fresh) taken.add(p.clip.id);
    return rowsOf(fresh).map((row) => ({ row, head, tail }));
  });
}

/** Frames from where a clip begins now to a second of its file, which it may not show yet. */
function framesInFile(ctx: CommandContext, clip: Clip, second: number): number {
  const frames = clip.kind === 'video' || clip.kind === 'audio' ? framesTo(clip, second, ctx.fps) : NaN;
  if (!Number.isFinite(frames)) throw new CommandError(`"${clip.name}" has no file that runs along with it.`, 'Give timeline times instead: start or startBy, end or endBy.');
  return Math.round(frames);
}

/**
 * After a cut beside a shot moved by `delta`: a sound of that shot that began or ended there and has nothing to share the cut with, because the
 * neighbour is heard itself, goes along as far as there is room. `done` are the clips whose edges have moved already.
 */
function carryEdge(ctx: CommandContext, shot: Clip, side: 'head' | 'tail', cut: number, delta: number, done: readonly string[]): void {
  for (const id of withPartners(ctx.seq, [shot.id], false)) {
    const { clip, track, index } = ctx.clip(id);
    if (clip.kind !== 'audio' || done.includes(id) || (side === 'tail' ? clipEnd(clip) : clip.start) !== cut) continue;
    const room = roomIn(ctx, clip);
    if (side === 'tail') trimTail(clip, Math.max(1 - clip.duration, Math.min(delta, room.tail, (track.clips[index + 1]?.start ?? Infinity) - cut)), ctx.fps);
    else trimHead(clip, Math.min(clip.duration - 1, Math.max(delta, -room.head, (index ? clipEnd(track.clips[index - 1]!) : 0) - cut)), ctx.fps);
  }
}

/** Puts the sound of a shot onto a track of its own, unless it is there already. */
function detach(ctx: CommandContext, clip: Clip, linked = true): Clip {
  const { assets } = ctx.project;
  if (clip.kind !== 'video' || !assets[clip.assetId ?? '']?.hasAudio) throw new CommandError('This clip has no sound to detach.');
  const [there] = clip.audio.muted ? soundsOf(ctx.seq, assets, clip) : [];
  if (there) throw new CommandError(`The sound of "${clip.name}" is on "${there.track.name}" already.`, `It is the clip ${there.clip.id}.`);
  return keepSound(ctx, clip, linked);
}

/** Takes the sound off the shots that are heard themselves. It can only stay where it is when it is no part of the picture. */
export function leaveSound(ctx: CommandContext, shots: readonly Clip[]): void {
  const within = shots.filter((shot) => soundWithin(shot, ctx.project.assets));
  const [first] = within.map((shot) => detach(ctx, shot));
  if (first) ctx.note(`The sound of ${within.length > 1 ? 'both shots' : `"${within[0]!.name}"`} is on "${ctx.clip(first.id).track.name}" now, where it stays as it is.`, true);
}

/** A moving picture with holes is there to be put on a film. It is none itself. */
const isSticker = (asset: Asset): boolean => Boolean(asset.loops && asset.hasAlpha);
/** What a moving picture is given when nobody says how long: as many whole rounds as fill about the time of a still. */
const rounds = ({ duration }: Asset): number => duration * Math.max(1, Math.ceil(3 / duration - 0.1));

function refuseUnread(asset: Asset): void {
  if (!asset.duration) throw new CommandError(`"${asset.name}" has no known length yet.`, asset.status === 'processing' ? 'It is still importing; try again in a moment.' : 'The file may be damaged. Try importing it again.');
}
function refuseBroken(asset: Asset): void {
  if (asset.status === 'error' || asset.status === 'offline') throw new CommandError(`"${asset.name}" cannot be used: ${(asset.error ?? asset.status).replace(/\.$/, '')}.`, 'Import the file again or pick other media.');
}

/** Words that can hardly be told from what is behind them. */
function isLost(ctx: CommandContext, seq: Sequence, track: Track, title: Clip): boolean {
  if (!title.text || !title.enabled || title.note) return false;
  const ink = inkNew(ctx.project, seq, title, track);
  return ink !== null && (ink.fill !== title.text.style.fill || !!ink.stroke || !!ink.box);
}

/** The AI does not see what a new picture does to the words over it, so the answer names those that are hard to read now. */
function tellLost(ctx: CommandContext, pictures: readonly { seq: Sequence; clip: Clip }[]): void {
  if (ctx.actor !== 'ai') return;
  const lost = new Map<string, string>();
  const on = new Set<string>();
  for (const { seq, clip } of pictures) {
    const level = seq.tracks.findIndex((t) => t.clips.some((c) => c.id === clip.id));
    for (const track of seq.tracks.slice(level + 1)) {
      for (const title of track.clips) {
        if (title.start >= clipEnd(clip) || clipEnd(title) <= clip.start || !isLost(ctx, seq, track, title)) continue;
        lost.set(title.id, `${title.id} "${title.text!.text.replaceAll('*', '')}"`);
        on.add(seq.id);
      }
    }
  }
  if (lost.size) ctx.note(`Hard to read on it: ${[...lost.values()].join(', ')}. make_readable mends that${on.size > 1 ? ', through edit_sequences on all of these timelines at once' : ''}.`);
}

/** What is said in a file after a clip of it has ended. */
const unheardAfter = (ctx: CommandContext, seq: Sequence, clip: Clip): string =>
  (ctx.transcripts[clip.assetId ?? '']?.words ?? []).filter((w) => w.start >= clip.sourceIn + sourceSpan(clip, seq.fps) - 0.05).map((w) => w.text).join(' ');

/** Another recording says a line in its own time: its end may not be heard, and captions run with the one before. */
function tellVoice(ctx: CommandContext, seq: Sequence, clip: Clip, asset: Asset, before: Asset | undefined): void {
  const end = unheardAfter(ctx, seq, clip);
  const stale = Boolean(ctx.transcripts[asset.id]?.words.length) && wordsOver(seq, clip, seq.fps).some((w) => before && w.ref?.startsWith(`${before.id}:`));
  if (!end && !stale) return;
  const wrong = [end ? `"${asset.name}" is longer than its place, so its end is not heard: "${end.replace(/\p{P}+$/u, '')}".` : '', stale ? 'The captions there still run with the recording before.' : ''];
  const way = ctx.actor === 'ai' ? 'swap_line does this better for a line that was recorded, respeak for one that is spoken anew, and renew_ads with only "voices" for an ad.' : '"Another line…" in the menu of the clip gives a line the time it needs, and its captions.';
  ctx.note([...wrong, way].filter(Boolean).join(' '));
}

/** A shot that shares the frame can go from the main track by itself: one of the others comes down to its place. Gives the clip that is removed. */
function inItsPlace(ctx: CommandContext, id: string, gone: ReadonlySet<string>): string {
  const { clip, track } = ctx.clip(id);
  const other = track.id === mainTrack(ctx.seq)?.id ? seenWith(ctx.seq, clip).find((at) => !gone.has(at.clip.id) && ctx.canEdit(at.track)) : undefined;
  if (!other) return id;
  exchange(clip, other.clip);
  ctx.exchanged.add(clip.id);
  if (ctx.actor === 'ai') ctx.note(`${id} shows "${clip.name}" now, and ${other.clip.id} is gone.`);
  return other.clip.id;
}

/** Another file in a clip. Its timing, position, effects and animation stay, and in a finished mix how loud it is. Gives what is to be said about that. */
function replaceIn(ctx: CommandContext, seq: Sequence, { clip, track }: ClipLocation, asset: Asset, from: number): string {
  const { assets } = ctx.project;
  const before = assets[clip.assetId ?? ''];
  const was = isMixed(assets, seq) && heardAs(assets, { clip, track });
  const seat = showInstead(ctx.project, seq, clip);
  const speaks = track.role === 'voice' || (!clip.audio.muted && wordsOver(seq, clip, seq.fps).some((w) => w.ref?.startsWith(`${clip.assetId}:`)));
  const whole = speaks && !unheardAfter(ctx, seq, clip);
  const sound = track.kind === 'audio';
  if (!canReplace(asset, sound)) throw new CommandError(sound ? `"${asset.name}" has no sound.` : `"${asset.name}" cannot be seen, and "${track.name}" is a track for pictures.`);
  const kind = sound ? 'audio' : asset.kind === 'image' ? 'image' : 'video';
  const shown = clip.takes?.some((t) => t.assetId === asset.id) ? undefined : clip.takes?.find((t) => t.assetId === clip.assetId);
  const late = clip.sourceIn - (shown?.at ?? 0);
  clip.kind = kind;
  clip.assetId = asset.id;
  clip.name = asset.name;
  delete clip.sequenceId;
  delete clip.pendingJobId;
  // It was timed for something else that never came.
  if (clip.timed) clip.speed = 1;
  delete clip.timed;
  if (kind === 'image') Object.assign(clip, { sourceIn: 0, speed: 1, reversed: false, ramp: undefined });
  else {
    const span = sourceSpan(clip, seq.fps);
    const latest = secondsIn(asset, clip) - span;
    // What a service sends back is often a picture short. The last one stays that long, which nobody sees, while everybody would see a hole.
    const hair = sound ? 0 : 0.07;
    clip.sourceIn = Math.max(0, from <= latest + hair ? from : latest);
    if (latest < -hair) {
      clip.duration = Math.max(1, Math.floor(clip.duration * (asset.duration / span)));
      ctx.note(`"${asset.name}" is only ${asset.duration.toFixed(2)}s, so the clip got shorter.`);
    }
  }
  seat();
  // Of the versions that stay with the clip, it takes the place of the one that was there.
  if (shown) Object.assign(shown, { assetId: asset.id, at: clip.sourceIn - late });
  const inOther = before && carryWords(ctx.project, ctx.transcripts, before, asset);
  if (inOther) for (const word of wordsOver(seq, clip, seq.fps)) if (word.ref) word.ref = inOther(word.ref) ?? word.ref;
  // Who shows only a part of a recording wants no more of it.
  if (whole && !inOther) tellVoice(ctx, seq, clip, asset, before);
  return was ? keepLevel(ctx.project, seq, { clip, track }, was).note : '';
}

/** The same in every clip that shows one file, on all timelines or on some. */
function replaceFile(ctx: CommandContext, old: Asset, asset: Asset, only: readonly string[] | undefined, from: number | undefined): string[] {
  const { sequences, ad } = ctx.project;
  const unknown = only?.find((id) => !sequences[id]);
  if (unknown) throw new CommandError(`There is no sequence "${unknown}".`, `Sequences: ${Object.values(sequences).map((s) => `${s.id} (${s.name})`).join(', ')}.`);
  const among = Object.values(sequences).filter((s) => !only || only.includes(s.id));
  const all = among.flatMap((seq) => allClips(seq).filter(({ clip }) => clip.assetId === old.id).map((place) => ({ seq, place })));
  if (!all.length) throw new CommandError(`"${old.name}" is not on ${only ? 'these timelines' : 'any timeline'}.`, 'get_timeline says which clip shows which file.');
  const able = all.filter(({ place: { track } }) => ctx.canEdit(track) && canReplace(asset, track.kind === 'audio'));
  const left = all.length - able.length;
  const why = 'on tracks that are locked or protected, or play a sound that the new file does not have';
  if (!able.length) throw new CommandError(`"${asset.name}" cannot take the place of "${old.name}": its clips are ${why}.`);
  for (const { seq, place } of able) replaceIn(ctx, seq, place, asset, from ?? place.clip.sourceIn);
  const on = new Set(able.map(({ seq }) => seq.id)).size;
  ctx.note(`${able.length === 1 ? 'One clip has' : `${able.length} clips have`} "${asset.name}" now, on ${on === 1 ? 'one timeline' : `${on} timelines`}.${left ? ` ${left} still have "${old.name}": they are ${why}.` : ''}`);
  const planned = [...ad.hooks, ...ad.scripts.flatMap((s) => s.beats)].filter((idea) => idea.assetId === old.id).map((idea) => idea.id);
  if (planned.length && ctx.actor === 'ai') ctx.note(`Ads that are built later still get the old one, because the plan names it for ${planned.join(', ')}. set_beat and set_hook change that.`);
  tellLost(ctx, able.map(({ seq, place }) => ({ seq, clip: place.clip })));
  return able.map(({ place }) => place.clip.id);
}

const NOT_FOOTAGE: Partial<Record<Asset['kind'], string>> = { lut: 'a colour table', font: 'a font', document: 'a document' };
const notFootage = ({ name, kind }: Asset): CommandError => new CommandError(`"${name}" is ${NOT_FOOTAGE[kind]}, not footage.`, kind === 'lut' ? 'Apply it with set_color { lut: assetId }.' : '');

/** Seconds of source for a new clip, held inside the media that exists. */
export function sourceRange(ctx: CommandContext, asset: Asset, input: { from?: number | undefined; to?: number | undefined; duration?: number | undefined }): { from: number; seconds: number } {
  if (asset.kind === 'image') return { from: 0, seconds: input.duration ?? 3 };
  if (!isFootage(asset)) throw notFootage(asset);
  refuseUnread(asset);
  const part = filledPart(asset);
  const from = Math.min(input.from ?? part.start, Math.max(0, asset.duration - 1 / exactFps(ctx.fps)));
  const wanted = input.to !== undefined ? input.to - from : (input.duration ?? (asset.loops ? rounds(asset) : (from < part.end ? part.end : asset.duration) - from));
  if (wanted <= 0) throw new CommandError('The clip would have no length.', `"${asset.name}" is ${asset.duration.toFixed(2)}s long; "to" must be after "from".`);
  const seconds = Math.min(wanted, secondsIn(asset) - from);
  if (seconds < wanted - 0.05) ctx.note(`Shortened to ${seconds.toFixed(2)}s, all that "${asset.name}" has after ${from.toFixed(2)}s.`);
  return { from, seconds };
}

export function clipFromAsset(ctx: CommandContext, asset: Asset, start: number, range: { from: number; seconds: number }, part: 'both' | 'picture' | 'sound' = 'both'): Clip {
  if (!isFootage(asset)) throw notFootage(asset);
  refuseBroken(asset);
  if (part === 'sound' && !asset.hasAudio) throw new CommandError(`"${asset.name}" has no sound.`);
  const kind = part === 'sound' ? 'audio' : asset.kind;
  const clip = makeClip(kind, {
    id: ctx.clipId(), name: asset.name, assetId: asset.id, start,
    duration: Math.max(1, ctx.frames(range.seconds)),
    sourceIn: range.from,
    origin: ctx.actor,
    // A product cut-out, a logo or a moving sticker should sit in the frame, footage should fill it.
    ...(kind === 'image' || asset.loops ? { fit: asset.hasAlpha || asset.role === 'logo' || asset.role === 'cutout' ? ('contain' as const) : ('cover' as const) } : {}),
  });
  if (part === 'picture') clip.audio.muted = true;
  if (isSticker(asset)) clip.transform.scale = 0.5;
  return clip;
}

/**
 * Takes the headline out of the way while the beginning of a clip is cut. What it gives back puts it there again, in one piece and for as long as
 * before, because it says what all of the clip is about. The title over the opening of an ad belongs to its shot and is cut with it.
 */
function holdHeadline(ctx: CommandContext, cuts: readonly (readonly [start: number, end: number])[]): () => void {
  const { seq } = ctx;
  const title = seq.variant ? undefined : headlineOf(seq);
  const track = title && findClip(seq, title.id)!.track;
  if (!track || !ctx.canEdit(track) || title.start > ctx.frames(0.5) || !cuts.some(([start]) => start < clipEnd(title))) return () => {};
  removeClip(track, title.id);
  return () => {
    const rest = allClips(seq).filter((c) => c.track.role !== 'music').map(({ clip }) => clip);
    title.start -= cuts.reduce((sum, [start, end]) => sum + Math.max(0, Math.min(end, title.start) - start), 0);
    // It makes way for the words at the end.
    const end = Math.min(Math.max(0, ...rest.map(clipEnd)), ...rest.filter((c) => c.beat === 'cta' && (c.text || c.card)).map((c) => c.start));
    if (end <= title.start) return;
    if (end < clipEnd(title)) trimTail(title, end - clipEnd(title), ctx.fps);
    if (isFree(track, title.start, clipEnd(title))) insertClip(track, title);
    else putClip(ctx, title, { role: 'overlay', mode: 'place' });
  };
}

/** Cuts stretches of time out of every track. Shared by the plain command and the transcript-based ones. */
export function cutTime(ctx: CommandContext, ranges: { start: number; end: number }[], opts: { includeMusic?: boolean; close?: boolean } = {}): { cuts: number; removedSeconds: number } {
  const { includeMusic = false } = opts;
  // A main track that is kept without gaps closes up in any case, and everything else has to stay with it.
  const close = opts.close !== false || !!ctx.seq.closedUp;
  const merged: [number, number][] = [];
  const frames = ranges.map((r) => [ctx.frames(r.start), ctx.frames(r.end)] as [number, number]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  for (const r of frames) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  if (!merged.length) throw new CommandError('None of the ranges has any length.', 'Each range needs end greater than start by at least one frame.');
  const moves = (t: Track) => includeMusic || t.role !== 'music';
  const tracks = ctx.editableTracks().filter(moves);
  const from = merged[0]![0];
  const held = close && holdsBack(ctx.project, ctx.seq, from, ctx.transcripts, (t) => ctx.canEdit(t));
  if (held) ctx.assertEditable(held);
  const isConcerned = (c: Clip) => (close ? clipEnd(c) > from : merged.some(([start, end]) => c.start < end && clipEnd(c) > start));
  const stays = ctx.seq.tracks.filter((t) => moves(t) && !ctx.canEdit(t) && t.clips.some(isConcerned)).map((t) => `"${t.name}"`);
  if (stays.length) ctx.note(`${stays.join(' and ')} ${stays.length > 1 ? 'are' : 'is'} locked${ctx.actor === 'ai' ? ' or protected from AI edits' : ''}, so everything there stays as it was.`);
  if (close) {
    const putBack = holdHeadline(ctx, merged);
    const pictures = tracks.filter((t) => t.kind === 'video' && t.role !== 'captions');
    const lasted = new Map(pictures.flatMap((t) => t.clips.map((c) => [c.id, c.duration])));
    extractRanges(tracks, merged, ctx.fps, ctx.clipId);
    let gone = 0;
    const seams = merged.map(([start, end]) => {
      gone += end - start;
      return end - gone;
    });
    closeRemnants(ctx.project, ctx.seq, pictures, seams, lasted, ctx.transcripts);
    putBack();
  } else for (const t of tracks) for (const [start, end] of merged) clearRange(t, start, end, ctx.fps, ctx.clipId);
  const removed = merged.reduce((sum, [start, end]) => sum + end - start, 0);
  const end = Math.max(0, ...tracks.flatMap((t) => t.clips.map(clipEnd)));
  // Music was cut to the length of the edit; keep it that way instead of letting it run on over black.
  if (close && !includeMusic && end > 0) for (const t of ctx.editableTracks()) if (t.role === 'music') stopMusic(ctx.project, t, end, ctx.fps, ctx.clipId);
  return { cuts: merged.length, removedSeconds: ctx.seconds(removed) };
}

export const laneFor = (asset: Asset): TrackRole | undefined => {
  const role = asset.role ?? soundRole(asset);
  return role ? ROLE_FOR_ASSET[role] : isSticker(asset) ? 'overlay' : undefined;
};

/** The track that was chosen to receive new clips, unless the caller names a place itself. */
export function receiver(ctx: CommandContext, clip: Clip, named: { trackId?: string | undefined; role?: TrackRole | undefined }): { track?: Track } {
  const track = named.trackId ? ctx.track(named.trackId) : named.role ? undefined : ctx.seq.tracks.find((t) => t.target && trackAccepts(t, clip) && ctx.canEdit(t));
  return track ? { track } : {};
}

/** Music laid under a finished cut stops with it. */
function endWithPicture(ctx: CommandContext, clip: Clip): void {
  const end = Math.max(0, ...ctx.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.map(clipEnd)));
  if (clip.start >= end || clipEnd(clip) <= end) return;
  clip.duration = end - clip.start;
  clip.audio.fadeOut = Math.min(ctx.frames(1.5), clip.duration);
  ctx.note('It was shortened to end with the video. Drag its end to make it longer, or cut it to fit so that its own ending comes last.');
}

/** Where the last shot of the main track is over. */
const filmEnd = (seq: Sequence): number => Math.max(0, ...(mainTrack(seq)?.clips.slice(-1) ?? []).map(clipEnd));

export const editCommands = [
  command({
    name: 'add_clip', title: 'Add clip', group: 'edit',
    description: 'Places media from the library on the timeline. Video and audio use a range of the source (from/to, seconds in the source file); images use duration. Omit "at" with mode "append" to build a sequence shot by shot.',
    input: z.object({
      assetId: z.string(),
      at: at.optional(),
      mode: placeMode.default('place'),
      trackId: z.string().optional(),
      role: trackRole.optional().describe('Which lane to prefer when trackId is not given. Without either it goes to the track marked "receives", if there is one.'),
      from: z.number().min(0).optional(),
      to: z.number().min(0).optional(),
      duration: z.number().min(0.03).optional(),
      toEnd,
      part: z.enum(['both', 'picture', 'sound']).default('both').describe('For a video with sound: both, only the picture (its sound is muted), or only the sound, on a sound track.'),
      fit: fit.optional(),
      motion: motionLoop.optional().describe('Camera move or loop, e.g. push-in for a still.'),
      volume: z.number().min(-60).max(12).optional().describe('dB.'),
      beat: beat.optional(),
      name: z.string().optional(),
    }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      const role = input.role ?? laneFor(asset) ?? (asset.kind === 'audio' || input.part === 'sound' ? 'voice' : 'main');
      // Music ends with the picture without being asked, and fades out there.
      const range = input.toEnd ? { from: input.from, to: undefined, duration: role === 'music' ? undefined : ctx.seconds(ctx.lasting(input)) } : input;
      const clip = clipFromAsset(ctx, asset, ctx.frames(input.at ?? 0), sourceRange(ctx, asset, range), input.part);
      if (input.fit) clip.fit = input.fit;
      if (input.beat) clip.beat = input.beat;
      if (input.name) clip.name = input.name;
      if (input.volume !== undefined) clip.audio.volume = input.volume;
      if (input.motion) clip.motionLoop = { id: input.motion.id, duration: ctx.frames(input.motion.seconds ?? motionPreset(input.motion.id)!.seconds) || clip.duration, strength: input.motion.strength ?? 1 };
      if (role === 'music' && range.to === undefined && range.duration === undefined) endWithPicture(ctx, clip);
      putClip(ctx, clip, { role, mode: input.at === undefined && !input.toEnd && input.mode === 'place' ? 'append' : input.mode, ...receiver(ctx, clip, input) });
      const by = input.volume === undefined ? joinVoices(ctx.project, ctx.seq, ctx.clip(clip.id)) : 0;
      if (Math.abs(by) >= 0.5) ctx.note(turned(by, 'so that it is as loud as the other voices'), true);
      if (clip.kind !== 'audio') tellLost(ctx, [{ seq: ctx.seq, clip }]);
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'add_placeholder', title: 'Reserve space', group: 'edit', ai: false,
    description: 'Reserves space for media that is still being generated.',
    input: z.object({ kind: z.enum(['video', 'image', 'audio']), at, duration: z.number().min(0.03), jobId: z.string(), name: z.string(), role: trackRole.optional(), trackId: z.string().optional(), mode: placeMode.default('place'), beat: beat.optional() }),
    run(ctx, input) {
      const clip = makeClip(input.kind, { id: ctx.clipId(), name: input.name, start: ctx.frames(input.at), duration: Math.max(1, ctx.frames(input.duration)), pendingJobId: input.jobId, fill: '#1c1830', fit: 'cover', origin: ctx.actor, ...(input.beat ? { beat: input.beat } : {}) });
      putClip(ctx, clip, { mode: input.mode, role: input.role ?? (input.kind === 'audio' ? 'voice' : 'main'), ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'resolve_job', title: 'Generated media ready', group: 'edit', ai: false, undoable: false,
    description: 'Fills every placeholder waiting on a job, on every sequence, and the hooks and script beats it was made for.',
    input: z.object({ jobId: z.string(), assetId: z.string().nullable() }),
    run(ctx, { jobId, assetId }) {
      let filled = 0;
      for (const seq of Object.values(ctx.project.sequences)) {
        for (const track of seq.tracks) {
          for (const clip of [...track.clips]) {
            if (clip.pendingJobId !== jobId) continue;
            const spare = assetId ? undefined : spareTake(clip, ctx.project.assets, jobId);
            if (spare) clip.name = spare.name;
            // Several versions were ordered at once, and another one is still being made.
            if (spare?.status === 'processing') {
              clip.pendingJobId = spare.ai!.jobId!;
              continue;
            }
            const asset = assetId ? ctx.project.assets[assetId] : spare;
            delete clip.pendingJobId;
            if (!asset) {
              clip.name = `Failed: ${clip.name}`;
              continue;
            }
            clip.assetId = asset.id;
            clip.kind = asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'image' : 'video';
            filled++;
            if (clip.timed) {
              settleTimed(clip, asset, seq.fps);
              continue;
            }
            clip.sourceIn = 0;
            // Nobody could know how loud it would be. Who asked for a certain level gets that.
            if (clip.loop !== undefined && clip.audio.volume === UNMEASURED) clip.audio.volume = backgroundLevel(ctx.project, seq, asset, clip);
            if (asset.kind !== 'image' && asset.duration && clip.loop === undefined) {
              const whole = Math.max(1, Math.round(asset.duration * exactFps(seq.fps)));
              const next = track.clips.find((c) => c.start > clip.start);
              // Keep the reserved slot, because the edit around it was timed to it. Only a spoken line may outgrow it: how long it takes to say was a guess, and cutting off its end is worse.
              clip.duration = track.role === 'voice' ? Math.min(whole, next ? next.start - clip.start : whole) : Math.min(clip.duration, whole);
            }
          }
        }
      }
      const made = assetId ? ctx.project.assets[assetId] : undefined;
      // A failed job stays on its hook or beat, so that the card can say what went wrong and offer another try.
      if (made) for (const idea of [...ctx.project.ad.hooks, ...ctx.project.ad.scripts.flatMap((s) => s.beats)]) {
        if (idea.jobId !== jobId) continue;
        const { rewritten } = idea;
        idea.jobId = null;
        delete idea.rewritten;
        const speaks = bringsVoice(made);
        if (rewritten && (made.kind === 'audio' || speaks)) continue;
        if (made.kind === 'audio') idea.voAssetId = made.id;
        else Object.assign(idea, { assetId: made.id, sourceIn: 0, ...(speaks ? { voAssetId: made.id, voPart: null, sourceOut: null, sourceNext: null } : {}) });
        filled++;
      }
      return { filled };
    },
  }),

  command({
    name: 'split_clip', title: 'Split', group: 'edit',
    description: 'Cuts clips in two at a time. Pass clipIds to cut only those with what is linked to them, or omit them to cut every unlocked track at that point.',
    input: z.object({
      at,
      clipIds: z.array(z.string()).optional(),
      alone: z.boolean().optional().describe('With clipIds: a sound is cut without its picture, so that a cough or a click can be taken out of it. A picture always takes its sound along.'),
    }),
    run(ctx, input) {
      const frame = ctx.frames(input.at);
      const lone = new Set(input.alone ? (input.clipIds ?? []).filter((id) => ctx.clip(id).track.kind === 'audio') : []);
      const ids = input.clipIds ? new Set(input.clipIds.flatMap((id) => (lone.has(ctx.clip(id).clip.id) ? [id] : [...withPartners(ctx.seq, [id], false)]))) : null;
      const created: string[] = [];
      for (const track of ctx.editableTracks()) {
        const clip = track.clips.find((c) => frame > c.start && frame < clipEnd(c));
        if (!clip || (ids && !ids.has(clip.id))) continue;
        const { linkId } = clip;
        const right = splitClip(track, clip, frame, ctx.fps, ctx.clipId)!;
        // Both parts still belong to the picture that was not cut.
        if (linkId && lone.has(clip.id)) right.linkId = linkId;
        created.push(right.id);
      }
      if (!created.length) throw new CommandError(`There is nothing to cut at ${ctx.at(frame)}.`, ctx.actor === 'ai' ? 'The time must fall inside a clip, not on its edge.' : 'Put the playhead inside a clip, not on its edge.');
      return { newClipIds: created };
    },
  }),

  command({
    name: 'trim_clip', title: 'Trim', group: 'edit',
    description: 'Moves a clip\'s edges: to timeline times (start, end), by an amount of seconds (startBy, endBy; negative is earlier), to a length (lasts) or to seconds of its file (from, to), such as the end of a word in get_transcript. With ripple, later clips close up or make room, and trimming the left edge keeps the clip where it starts. What stands on a card goes along with it.',
    input: z.object({
      clipId: z.string(), start: at.optional(), end: at.optional(), startBy: z.number().optional(), endBy: z.number().optional(), lasts: z.number().min(0.01).max(36_000).optional(),
      from: z.number().min(0).optional().describe('Second of the file it begins on.'), to: z.number().min(0).optional().describe('Second of the file it ends on.'), ripple: ripple.default('none'), alone: alone.optional(),
      with: z.array(z.string()).max(500).optional().describe('Others that end or begin with it and go along.'),
    }),
    run(ctx, input) {
      const main = ctx.clip(input.clipId);
      const { start, end, startBy = 0, endBy = 0, lasts } = input;
      if ([start, end, input.startBy, input.endBy, lasts, input.from, input.to].every((v) => v === undefined)) throw new CommandError('Nothing to trim.', 'Give start, startBy or from, end, endBy, lasts or to, or one of each.');
      const headWanted = input.from !== undefined ? framesInFile(ctx, main.clip, input.from) : start === undefined ? ctx.frames(startBy) : ctx.frames(start) - main.clip.start;
      const tailWanted = input.to !== undefined ? framesInFile(ctx, main.clip, input.to) - main.clip.duration
        : lasts !== undefined ? Math.max(1, ctx.frames(lasts)) - main.clip.duration + headWanted : end === undefined ? ctx.frames(endBy) : ctx.frames(end) - clipEnd(main.clip);
      if (input.alone) {
        // The hole would close at once, and everything behind it would be out of step with what is heard.
        if (isKeptClosed(ctx.seq, main.track) && (headWanted || main.index < main.track.clips.length - 1)) {
          throw new CommandError(`"${main.track.name}" is kept without gaps, so one end of a shot cannot move on its own.`, ctx.actor === 'ai' ? 'Move the cut between two shots with roll_edit and alone.' : 'Move the cut between two shots instead.');
        }
        if (main.track.kind === 'video') leaveSound(ctx, [main.clip]);
      }
      const partners = input.alone ? [main] : edgesOf(ctx, input.clipId);
      // Of a sound that was cut into pieces only the outer edges go with the edges of its picture.
      const pieces = main.track.kind === 'audio' ? partners.filter((p) => p.track.id === main.track.id) : [main];
      const alone = input.alone || (headWanted !== 0 && pieces[0]!.clip !== main.clip) || (tailWanted !== 0 && pieces.at(-1)!.clip !== main.clip);
      const own = alone ? [[main]] : rowsOf(partners);
      const covered = alone ? [] : own.map((row) => ({ row, ...heardFromOver(ctx, main, row) })).filter((o) => o.head || o.tail);
      const rows = own.filter((row) => !covered.some((o) => o.row === row));
      const others = alone ? [] : alongside(ctx, input, { head: headWanted !== 0, tail: tailWanted !== 0 }, partners);
      const mode = alone ? 'none' : ctx.following([...rows, ...others.map((o) => o.row)].flat().map((p) => p.track), input.ripple);
      // Over the main track a clip belongs to its moment. Only in a row of clips does it keep its place when its head goes.
      const stands = mode === 'none' || (mode === 'row' && !main.track.clips.some((c) => clipEnd(c) === main.clip.start));
      const roomOf = (row: ClipLocation[]) => {
        const [first, last] = [row[0]!, row.at(-1)!];
        const [previous, next] = [first.track.clips[first.index - 1], last.track.clips[last.index + 1]];
        return {
          head: Math.max(-roomIn(ctx, first.clip).head, stands ? (previous ? clipEnd(previous) : 0) - first.clip.start : -Infinity),
          tail: Math.min(roomIn(ctx, last.clip).tail, mode === 'none' && next ? next.start - clipEnd(last.clip) : Infinity),
        };
      };
      const canEdit = (track: Track) => ctx.canEdit(track);
      const endOf = (row: ClipLocation[], head: number, tail: number): End => ({ track: row[0]!.track, at: clipEnd(row.at(-1)!.clip), by: tail - (stands ? 0 : head) });
      /** As far as these can go together: as there is more of their files, and until something is in the way. */
      const fitted = (rows: ClipLocation[][], headWanted: number, tailWanted: number): { head: number; tail: number } => {
        const rooms = rows.map(roomOf);
        const [head, tail] = [Math.max(headWanted, ...rooms.map((room) => room.head)), Math.min(tailWanted, ...rooms.map((room) => room.tail))];
        const ends = rows.map((row) => endOf(row, head, tail));
        const lacks = mode === 'row' && ends[0]!.by > 0 ? ends[0]!.by - roomInRow(ctx.seq, ends, canEdit) : 0;
        const right = Math.min(lacks, Math.max(0, tail));
        return { head: head + lacks - right, tail: tail - right };
      };
      // Where everything behind it moves with a left edge, all of them have to move alike. Otherwise each of the others goes as far as it can.
      const { head, tail } = fitted(headWanted !== 0 && !stands ? [...rows, ...others.filter((o) => o.head).map((o) => o.row)] : rows, headWanted, tailWanted);
      if (main.clip.duration - head + tail < 1) throw new CommandError('That would leave nothing of the clip.', `It runs from ${ctx.at(main.clip.start)} to ${ctx.at(clipEnd(main.clip))}. Use delete_clips to remove it.`);
      const goes = ({ row, ...edge }: (typeof others)[number]) => {
        const wanted = { head: edge.head ? head : 0, tail: edge.tail ? tail : 0 };
        const own = fitted([row], wanted.head, wanted.tail);
        return { row, ...own, short: own.head > wanted.head || own.tail < wanted.tail };
      };
      const givesWay = (o: (typeof covered)[number]) => ({
        row: o.row, short: false, covered: true,
        head: o.head ? Math.max(0, main.clip.start + head - o.row[0]!.clip.start) : head,
        tail: o.tail ? Math.min(0, clipEnd(main.clip) + tail - clipEnd(o.row.at(-1)!.clip)) : tail,
      });
      const moves = [...rows.map((row) => ({ row, head, tail, short: false, covered: false })), ...others.map((o) => ({ ...goes(o), covered: false })), ...covered.map(givesWay)];
      const nothingIsLeft = ({ row, head, tail }: (typeof moves)[number]) => clipEnd(row.at(-1)!.clip) + tail - row[0]!.clip.start - head < 1;
      const swallowed = moves.find((move) => !move.covered && nothingIsLeft(move));
      if (swallowed) {
        const own = rows.includes(swallowed.row);
        throw new CommandError(`That would leave nothing of "${swallowed.row[0]!.clip.name}", which ${own ? 'is linked to' : 'goes along with'} this clip.`, own ? 'Unlink them first (link_clips with "unlink"), or trim less.' : 'Trim less, or delete it first.');
      }
      if (head !== headWanted || tail !== tailWanted) ctx.note('Stopped at the end of the available media or at the neighbouring clip.');
      const short = moves.filter((move) => move.short).map(({ row }) => `"${row[0]!.clip.name}"`);
      if (short.length) ctx.note(`${[...new Set(short)].join(', ')} could not go along that far: there is no more of it, or another clip is in the way.`);

      const [oldEnd, videoWas] = [clipEnd(main.clip), storyEnd(ctx.seq)];
      const [growth, shift] = [tail - (stands ? 0 : head), head];
      const following = mode === 'all' ? ctx.editableTracks() : mode === 'along' ? ctx.musicTracks() : [];
      const ends = mode === 'row' ? moves.map(({ row, head, tail }) => endOf(row, head, tail)) : [];
      if (ends.some((e) => e.by > 0)) moveRow(ctx.seq, ends.filter((e) => e.by > 0), canEdit);
      for (const track of ctx.editableTracks()) {
        // Right to left, and measured from each one's own end: linked sound often ends earlier or later than its picture.
        const own = moves.filter(({ row }) => row[0]!.track.id === track.id).sort((a, b) => b.row[0]!.clip.start - a.row[0]!.clip.start);
        for (const move of own) {
          const { row, head, tail } = move;
          const [first, last] = [row[0]!, row.at(-1)!];
          const [from, end] = [first.clip.start + head, clipEnd(last.clip)];
          // Behind a sound that does not reach the edge of its shot, every other one finds its place with its own picture.
          const closes = mode !== 'none' && mode !== 'row' && !move.covered;
          if (move.covered && nothingIsLeft(move)) {
            for (const { clip } of row) removeClip(track, clip.id);
            continue;
          }
          if (closes && growth > 0) follow(track, end, growth);
          for (const { clip } of row) {
            if (row.length > 1 && (clipEnd(clip) <= from || clip.start >= end + tail)) {
              track.clips.splice(track.clips.indexOf(clip), 1);
              continue;
            }
            const later = clip === last.clip ? tail : Math.min(0, end + tail - clipEnd(clip));
            trimEdges(clip, clip === first.clip ? head : Math.max(0, from - clip.start), later, ctx.fps);
            if (!stands) clip.start -= move.covered ? shift : head;
          }
          if (closes && growth < 0) follow(track, end, growth);
        }
        if (!own.length && following.includes(track)) follow(track, oldEnd, growth);
        sortTrack(track);
      }
      if (ends.some((e) => e.by < 0)) moveRow(ctx.seq, ends.filter((e) => e.by < 0), canEdit);
      // Where a shot of the main track changed, more can happen to the end of the video after this, and the music is seen to then.
      if (main.track.kind === 'video' && storyEnd(ctx.seq) !== videoWas && !moves.some(({ row }) => row[0]!.track.id === mainTrack(ctx.seq)?.id)) endMusic(ctx, videoWas);
      return { ...ctx.describe(input.clipId), ...(others.length ? { wentAlong: others.flatMap(({ row }) => row.map((c) => c.clip.id)) } : {}) };
    },
  }),

  inSteps({
    name: 'move_clips', title: 'Move', group: 'edit',
    description: 'Moves clips in time and/or to another track. "to" sets where the earliest one starts; "by" shifts them. mode "insert" reorders: it closes the hole they leave and pushes later clips on the target track.',
    input: MOVE,
    steps(step, input) {
      const cut = input.mode === 'insert' ? step.read((ctx) => {
        const { plan, by } = movesOf(ctx, input);
        return plan.some((m) => isKeptClosed(ctx.seq, m.dest)) ? null : cutFirst(ctx, plan, by);
      }) : null;
      if (cut) step.edit((ctx) => cutThere(ctx, cut));
      return step.edit((ctx) => {
        const { seq } = ctx;
        const { plan, by } = movesOf(ctx, input);
        const home = plan.find((m) => isKeptClosed(seq, m.dest))?.dest;
        // Linked sound and titles stay out of it: they go along with the clip they lie over.
        if (home) reorder(home, plan.filter((m) => m.dest === home), by);
        else if (input.mode === 'insert') moveIn(ctx, plan, by);
        else {
          const ids = new Set(plan.map((m) => m.clip.id));
          for (const { from, clip } of plan) removeClip(from, clip.id);
          for (const { dest, clip } of plan) {
            clip.start += by;
            if (input.mode === 'place' && !isFree(dest, clip.start, clipEnd(clip))) throw new CommandError(`"${dest.name}" is occupied there.`, 'Use mode "insert" to push clips along, "overwrite" to replace them, or another track.');
          }
          const there = [...new Set(plan.map((m) => m.dest))].filter((t) => t.role !== 'captions').map((track) => ({ track, clips: [...track.clips] }));
          for (const { dest, clip } of plan) {
            clearRange(dest, clip.start, clipEnd(clip), ctx.fps, ctx.clipId, ids);
            insertClip(dest, clip);
          }
          const gone = there.flatMap(({ track, clips }) => clips.filter((c) => !track.clips.some((now) => now.id === c.id)));
          if (gone.length) ctx.note(`${gone.length > 1 ? `${gone.length} clips are` : `"${gone[0]!.name}" is`} gone, because ${gone.length > 1 ? 'they were' : 'it was'} covered completely. ${ctx.actor === 'ai' ? 'Mode "insert" makes room instead.' : `Undo brings ${gone.length > 1 ? 'them' : 'it'} back.`}`);
        }
        return ctx.describe(input.clipIds[0]!);
      });
    },
  }),

  command({
    name: 'slip_clip', title: 'Slip', group: 'edit',
    description: 'Shows a different part of the source without moving the clip or changing its length.',
    input: z.object({ clipId: z.string(), by: z.number().describe('Seconds of source; positive shows later material.') }),
    run(ctx, input) {
      for (const id of ownShot(ctx.project, ctx.seq, ctx.clip(input.clipId).clip)) {
        const { clip } = ctx.clip(id);
        const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        if (!asset || asset.kind === 'image') throw new CommandError('Only video and audio clips can be slipped.');
        const limit = roundOf(asset, clip)?.round ?? Math.max(0, asset.duration - sourceSpan(clip, ctx.fps));
        const wanted = momentIn(asset, clip.sourceIn, clip) + input.by;
        const before = clone(clip);
        clip.sourceIn = Math.min(limit, Math.max(0, wanted));
        // Only this take is lined up anew. The others that stay with the clip begin where they did.
        const take = clip.takes?.find((t) => t.assetId === clip.assetId);
        if (take) take.at += clip.sourceIn - before.sourceIn;
        keepOnFilm(ctx, clip, before);
        if (Math.abs(clip.sourceIn - wanted) > 0.02) ctx.note('Reached the end of the source media.');
      }
      return { ...ctx.describe(input.clipId), sourceIn: ctx.clip(input.clipId).clip.sourceIn };
    },
  }),

  command({
    name: 'roll_edit', title: 'Roll edit', group: 'edit',
    description: 'Moves the cut between this clip and the one before it. One gets longer, the other shorter; nothing else moves. Linked sound that is cut at the same place goes along. With alone only this cut moves, which makes a split edit: move the cut of the picture and every word stays where it is. Later: the next shot is heard before it is seen (J cut). Earlier: the last one is still heard under the next picture (L cut). 0.3 to 0.8 seconds is usual.',
    input: z.object({ clipId: z.string(), by: z.number().describe('Seconds, positive is later.'), alone: alone.optional() }),
    run(ctx, input) {
      const { clip, track, index } = ctx.clip(input.clipId);
      const previous = track.clips[index - 1];
      if (!previous || clipEnd(previous) !== clip.start) throw new CommandError('No clip touches the start of this one.', 'Rolling needs two clips that meet at a cut. Use trim_clip instead.');
      if (input.alone && track.kind === 'video') leaveSound(ctx, [previous, clip]);
      const linked = (id: string) => (input.alone ? new Set([id]) : withPartners(ctx.seq, [id], false));
      const before = linked(previous.id);
      const cuts = [...linked(clip.id)].flatMap((id) => {
        const found = ctx.clip(id);
        const left = found.track.clips[found.index - 1];
        return left && before.has(left.id) && clipEnd(left) === clip.start && found.clip.start === clip.start ? [{ left, right: found.clip }] : [];
      });
      const wanted = ctx.frames(input.by);
      const later = Math.min(...cuts.map(({ left, right }) => Math.min(right.duration - 1, roomIn(ctx, left).tail)));
      const earlier = Math.max(...cuts.map(({ left, right }) => Math.max(1 - left.duration, -roomIn(ctx, right).head)));
      const delta = Math.min(later, Math.max(earlier, wanted));
      if (delta !== wanted) ctx.note('Stopped at the end of the available media.');
      const at = clip.start;
      for (const { left, right } of cuts) {
        trimEdges(left, 0, delta, ctx.fps);
        trimEdges(right, delta, 0, ctx.fps);
      }
      if (!input.alone) {
        const done = cuts.flatMap(({ left, right }) => [left.id, right.id]);
        carryEdge(ctx, previous, 'tail', at, delta, done);
        carryEdge(ctx, clip, 'head', at, delta, done);
      }
      return { cut: ctx.seconds(clip.start) };
    },
  }),

  command({
    name: 'slide_clip', title: 'Slide', group: 'edit',
    description: 'Moves a clip between its neighbours: the one before and the one after stretch or shrink to fill, total length unchanged. Linked sound goes along.',
    input: z.object({ clipId: z.string(), by: z.number().describe('Seconds, positive is later.') }),
    run(ctx, input) {
      const moving = [...withPartners(ctx.seq, [input.clipId], false)].map((id) => {
        const { clip, track, index } = ctx.clip(id);
        const [previous, next] = [track.clips[index - 1], track.clips[index + 1]];
        const [before, after] = [previous && clipEnd(previous) === clip.start ? previous : undefined, next?.start === clipEnd(clip) ? next : undefined];
        return {
          clip, before, after,
          earlier: Math.max(before ? 1 - before.duration : (previous ? clipEnd(previous) : 0) - clip.start, after ? -roomIn(ctx, after).head : -Infinity),
          later: Math.min(before ? roomIn(ctx, before).tail : Infinity, after ? after.duration - 1 : next ? next.start - clipEnd(clip) : Infinity),
        };
      });
      const main = moving.find(({ clip }) => clip.id === input.clipId)!;
      if (!main.before || !main.after) throw new CommandError('Sliding needs a clip touching on both sides.', 'Use move_clips instead.');
      const delta = Math.min(...moving.map((m) => m.later), Math.max(...moving.map((m) => m.earlier), ctx.frames(input.by)));
      const [from, to] = [main.clip.start, clipEnd(main.clip)];
      for (const { clip, before, after } of moving) {
        if (before) trimTail(before, delta, ctx.fps);
        if (after) trimHead(after, delta, ctx.fps);
        clip.start += delta;
      }
      const done = moving.flatMap(({ clip, before, after }) => [clip.id, before?.id ?? '', after?.id ?? '']);
      carryEdge(ctx, main.before, 'tail', from, delta, done);
      carryEdge(ctx, main.after, 'head', to, delta, done);
      return ctx.describe(input.clipId);
    },
  }),

  command({
    name: 'delete_clips', title: 'Delete', group: 'edit',
    description: 'Removes clips and what is linked to them. ripple "track" or "all" also closes the hole they leave. Of shots that share the frame only those go that are named, and the others fill it.',
    input: z.object({ clipIds, ripple: ripple.default('none'), alone: alone.optional() }),
    run(ctx, input) {
      const named = new Set(input.clipIds);
      const isLeft = ({ clip }: ClipLocation): boolean => !named.has(clip.id);
      const parting = new Set(input.clipIds.filter((id) => !ctx.clip(id).clip.groupId && sharers(ctx.project, ctx.seq, ctx.clip(id).clip).some(isLeft)));
      const single = input.alone ? input.clipIds : [...new Set([...parting].flatMap((id) => [...ownShot(ctx.project, ctx.seq, ctx.clip(id).clip)]))];
      const together = input.alone ? [] : withPartners(ctx.seq, input.clipIds.filter((id) => !parting.has(id)));
      // Where one of them was, the others are seen.
      const gone = new Set([...named, ...single]);
      const filled = new Set(single.map((id) => inItsPlace(ctx, id, gone)));
      const ids = new Set([...filled, ...together]);
      const doomed = [...ids].map((id) => ctx.clip(id)).map(({ clip, track }) => ({ id: clip.id, ties: [clip.linkId, clip.groupId], start: clip.start, end: clipEnd(clip), track }));
      const kept = [...withPartners(ctx.seq, [...ids], false)].filter((id) => !ids.has(id)).map((id) => findClip(ctx.seq, id)!.clip);
      const row = input.alone && doomed.find((d) => isKeptClosed(ctx.seq, d.track) && kept.some((c) => c.linkId === d.ties[0]) && d.track.clips.some((c) => c.start >= d.end && !ids.has(c.id)))?.track;
      if (row) {
        const instead = ctx.actor === 'ai' ? 'Leave alone out, lay another picture over it, or hide it with set_clip and enabled false.' : 'Lay another picture over it, or turn it off.';
        throw new CommandError(`"${row.name}" is kept without gaps, so a shot there can only go together with its sound.`, instead);
      }
      // What is kept of a shot would otherwise go with its picture.
      for (const clip of kept) ctx.places.set(clip.id, clip.start);
      const [ended, film] = [storyEnd(ctx.seq), filmEnd(ctx.seq)];
      for (const d of doomed) removeClip(d.track, d.id);
      untie(ctx.editableTracks().flatMap((t) => t.clips), doomed.flatMap((d) => d.ties));
      // The sound of a shot, or the picture over a sound, still needs that time.
      const open = input.alone && kept.length > 0;
      if (open && input.ripple !== 'none' && !parting.size) ctx.note('The place stays open, because the rest of the shot is still there.');
      const holes = open ? [] : input.alone ? doomed : doomed.filter((d) => !filled.has(d.id));
      const mode = holes.length ? ctx.following(holes.map((d) => d.track), input.ripple) : 'none';
      const main = mainTrack(ctx.seq);
      if (mode === 'track') for (const d of holes.sort((a, b) => b.start - a.start)) follow(d.track, d.end, d.start - d.end);
      else if (mode === 'row') moveRow(ctx.seq, holes.map((d) => ({ track: d.track, at: d.end, by: d.start - d.end })), (track) => ctx.canEdit(track));
      else if (mode === 'along') {
        for (const d of holes.filter((d) => d.track.id === main!.id).sort((a, b) => b.start - a.start)) for (const track of [main!, ...ctx.musicTracks()]) follow(track, d.end, d.start - d.end);
      } else if (mode === 'all') {
        // Merge what was removed into time ranges first, so a picture and its sound close one gap, not two.
        const ranges: [number, number][] = [];
        for (const d of holes.sort((a, b) => a.start - b.start)) {
          const last = ranges[ranges.length - 1];
          if (last && d.start <= last[1]) last[1] = Math.max(last[1], d.end);
          else ranges.push([d.start, d.end]);
        }
        const blocked = new Set<string>();
        for (const [start, end] of ranges.reverse()) for (const t of closeGap(ctx.editableTracks(), end, end - start)) blocked.add(t.name);
        if (blocked.size) ctx.note(`Clips on ${[...blocked].join(', ')} still cover part of the removed time, so those tracks moved less.`);
      }
      // Music goes on under a logo that arrives behind the last shot. Without that the video ends with the film again.
      if (film && film === filmEnd(ctx.seq) && ended > film && storyEnd(ctx.seq) <= film) endMusic(ctx, ended, ended);
      return { deleted: doomed.map((d) => d.id) };
    },
  }),

  command({
    name: 'delete_ranges', title: 'Cut out time', group: 'edit',
    description: 'Cuts stretches of time out of the edit and closes up. The way to remove pauses, filler words or sentences: give every range in current timeline seconds in one call. Music tracks keep playing underneath unless includeMusic is true.',
    input: z.object({
      ranges: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) })).min(1).max(2000),
      includeMusic: z.boolean().default(false),
      close: z.boolean().default(true).describe('false leaves gaps instead of closing up, unless the main track is kept without gaps.'),
    }),
    // A person marks the very frame. The AI reads times in a list, and between two of them a few frames of the next picture would be left to flash up.
    run: (ctx, input) => cutTime(ctx, ctx.actor === 'ai' ? withoutGlimpses(ctx.project, ctx.seq, ctx.transcripts, input.ranges, false, 0.2) : input.ranges, input),
  }),

  command({
    name: 'close_gaps', title: 'Close gaps', group: 'edit',
    description: 'Removes empty space between clips on a track.',
    input: z.object({ trackId: z.string().optional().describe('Defaults to the main track.') }),
    run(ctx, input) {
      const track = input.trackId ? ctx.track(input.trackId) : (ctx.seq.tracks.find((t) => t.role === 'main') ?? ctx.seq.tracks[0]!);
      ctx.assertEditable(track);
      let cursor = 0;
      let closed = 0;
      for (const clip of track.clips) {
        if (clip.start > cursor) { closed++; clip.start = cursor; }
        cursor = clipEnd(clip);
      }
      return { closed, end: ctx.seconds(cursor) };
    },
  }),

  command({
    name: 'duplicate_clips', title: 'Duplicate', group: 'edit',
    description: 'Copies clips, by default straight after the originals.',
    input: z.object({ clipIds, at: at.optional(), trackId: z.string().optional().describe('Destination for the first clip; others keep their relative tracks.'), mode: z.enum(['place', 'insert', 'overwrite']).default('place'), alone: alone.optional() }),
    run(ctx, input) {
      const sources = [...(input.alone ? new Set(input.clipIds) : withPartners(ctx.seq, input.clipIds))].map((id) => ctx.clip(id));
      const destination = destinations(ctx, sources, ctx.clip(input.clipIds[0]!), input.trackId);
      const taken = new Set(sources.map((s) => s.clip.id));
      const copies = sources.map(({ clip, track }) => ({ track: destination(track), clip: copyOf(ctx.project, ctx.seq, clip, taken) }));
      const lead = input.mode === 'insert' ? leadersOf(copies) : copies;
      const start = Math.min(...lead.map((c) => c.clip.start));
      const end = Math.max(...lead.map((c) => clipEnd(c.clip)));
      const wanted = input.at !== undefined ? ctx.frames(input.at) : end;
      const target = input.mode === 'insert' ? cutBeside(lead.map((c) => c.track), wanted) : wanted;
      if (input.mode === 'insert') makeRoom(ctx, copies.map((c) => c.track), target, end - start, lead.map((c) => c.track));
      const links = new Map<string, string>();
      const inRow = goesInRow(ctx, copies.map((c) => c.track), input.mode);
      untie(copies.map((c) => c.clip));
      for (const { clip, track } of copies) {
        clip.id = ctx.clipId();
        clip.start = target + (clip.start - start);
        clip.origin = ctx.actor;
        delete clip.transitionIn;
        for (const key of ['linkId', 'groupId'] as const) {
          const old = clip[key];
          if (!old) continue;
          if (!links.has(old)) links.set(old, ctx.newId(key === 'linkId' ? 'lnk' : 'grp'));
          clip[key] = links.get(old)!;
        }
        if (!inRow) putCopy(ctx, clip, { track, mode: input.mode, ...(track.role ? { role: track.role } : {}) });
      }
      if (inRow) putInRow(ctx, copies.map(({ clip, track }) => ({ clip, track, role: track.role })), target);
      return { newClipIds: copies.map((c) => c.clip.id).filter((id) => findClip(ctx.seq, id)) };
    },
  }),

  command({
    name: 'replace_media', title: 'Replace media', group: 'edit',
    description: 'Puts another file into clips, to swap a shot, a picture, b-roll or a voiceover take. Timing, effects, animation and position stay. With insteadOf in place of clipIds: wherever a file is shown, in all ads, clips and versions at once.',
    input: z.object({
      clipIds: clipIds.optional(), insteadOf: z.string().optional().describe('Media id: every clip that shows it, on all timelines.'), sequenceIds: z.array(z.string()).min(1).optional().describe('With insteadOf: only on these.'),
      assetId: z.string().describe('The file to show.'), from: z.number().min(0).optional().describe('Where to start in it, seconds. Left out: at its start; with insteadOf where each clip was.'),
    }),
    run(ctx, { clipIds = [], insteadOf, sequenceIds, assetId, from }) {
      const asset = ctx.asset(assetId);
      refuseBroken(asset);
      if (asset.kind !== 'image') refuseUnread(asset);
      if (insteadOf) return { replaced: replaceFile(ctx, ctx.asset(insteadOf), asset, sequenceIds, from) };
      if (!clipIds.length) throw new CommandError('Nothing was named in whose place it goes.', 'Give clipIds, or in insteadOf the file whose place it takes.');
      const drawn = clipIds.map((id) => ctx.clip(id).clip).find((c) => !isReplaceable(c));
      if (drawn) throw new CommandError(`"${drawn.name}" shows no file that another one could stand in for.`, 'add_clip puts a picture or a film there, delete_clips takes this away.');
      const level = clipIds.map((id) => replaceIn(ctx, ctx.seq, ctx.clip(id), asset, from ?? 0)).find(Boolean);
      if (level) ctx.note(level);
      tellLost(ctx, clipIds.map((id) => ({ seq: ctx.seq, clip: ctx.clip(id).clip })));
      return { replaced: clipIds };
    },
  }),

  command({
    name: 'freeze_frame', title: 'Freeze frame', group: 'edit',
    description: 'Holds one frame of a video clip, pushing the rest later. Good for a label, a reaction or a price reveal.',
    input: z.object({ clipId: z.string(), at, seconds: z.number().min(0.1).max(30).default(1) }),
    run(ctx, input) {
      const { clip, track } = ctx.clip(input.clipId);
      const frame = ctx.frames(input.at);
      if (clip.kind !== 'video') throw new CommandError('Only video clips can be frozen.');
      // Shots that share the frame are held together.
      const beside = seenWith(ctx.seq, clip).filter((at) => at.clip.id !== clip.id);
      const inner = beside.find((at) => at.clip.kind === 'sequence')?.clip;
      if (inner) throw new CommandError(`"${inner.name}" shares the frame with it, and is a timeline of its own.`, 'Hold a picture in there, or take the split screen apart first.');
      if (frame < clip.start || frame >= clipEnd(clip)) throw new CommandError(`${ctx.at(frame)} is not inside that clip.`, `It runs from ${ctx.at(clip.start)} to ${ctx.at(clipEnd(clip))}.`);
      // A frame or two left over beside it would flash by, so close to an end it holds the very first or the very last picture.
      const end = frame - clip.start <= SCRAP ? 'In' : clipEnd(clip) - frame <= SCRAP ? 'Out' : null;
      const shown = end ? (end === 'In' ? 0 : clip.duration - 1) : frame - clip.start;
      const from = end ? (end === 'In' ? clip.start : clipEnd(clip)) : frame;
      const length = Math.max(1, ctx.frames(input.seconds));
      const link = beside.length ? ctx.newId('lnk') : undefined;
      const stills = [{ clip, track }, ...beside].map(({ clip: shot, track: home }) => {
        const time = shot.kind === 'image' ? shot.sourceIn : sourceTimeAt(shot, shown, ctx.fps);
        // Everything that was moving stops where it is.
        const still = clone(clipAtFrame(shot, shown));
        if (travels(still.motionLoop) && !shot.front) {
          const [along, seconds] = [alongMove(shot, shown), still.motionLoop.part?.seconds ?? shot.duration / ctx.fps];
          still.motionLoop.part = { from: along, to: along, seconds };
        }
        Object.assign(still, { id: ctx.clipId(), name: `${shot.name} (freeze)`, start: from, duration: length, sourceIn: time, speed: shot.kind === 'image' ? shot.speed : 0, reversed: false, keyframes: {}, origin: ctx.actor });
        for (const key of ['ramp', 'linkId', 'transitionIn', 'transitionOut', 'motionIn', 'motionOut'] as const) delete still[key];
        // The way the clip came or went is the way the held picture comes or goes now.
        if (end) for (const key of [`transition${end}`, `motion${end}`] as const) {
          if (shot[key]) Object.assign(still, { [key]: shot[key] });
          delete shot[key];
        }
        still.audio.muted = true;
        if (link) still.linkId = link;
        return { still, home };
      });
      makeRoom(ctx, stills.map((s) => s.home), from, length);
      for (const { still, home } of stills) insertClip(home, still);
      return ctx.describe(stills[0]!.still.id);
    },
  }),

  command({
    name: 'detach_audio', title: 'Detach audio', group: 'edit',
    description: 'Splits a video clip\'s sound onto its own audio track so it can be cut separately (J and L cuts). They stay linked until unlinked.',
    input: z.object({ clipId: z.string(), linked: z.boolean().default(true) }),
    run(ctx, input) {
      const { clip, track } = ctx.clip(input.clipId);
      const sound = detach(ctx, clip, input.linked);
      if (sound.audio.muted) ctx.note(`The sound of "${clip.name}" is silent, as it was on "${track.name}".`);
      return ctx.describe(sound.id);
    },
  }),

  command({
    name: 'link_clips', title: 'Link or group', group: 'edit',
    description: 'Ties clips together so they move as one, or releases them. "link" is for picture with its own sound; "group" for a set such as a lower third.',
    input: z.object({ clipIds, action: z.enum(['link', 'unlink', 'group', 'ungroup']) }),
    run(ctx, input) {
      const id = input.action === 'link' ? ctx.newId('lnk') : ctx.newId('grp');
      const key = input.action.endsWith('link') ? 'linkId' : 'groupId';
      const removing = input.action.startsWith('un');
      for (const clipId of removing ? withPartners(ctx.seq, input.clipIds, key === 'groupId') : input.clipIds) {
        const { clip } = ctx.clip(clipId);
        if (removing) delete clip[key];
        else clip[key] = id;
      }
      return { ok: true };
    },
  }),

  command({
    name: 'nest_clips', title: 'Nest', group: 'edit',
    description: 'Folds clips into their own sequence that behaves as one clip, so effects and motion apply to the whole.',
    input: z.object({ clipIds, name: z.string().default('Nested') }),
    run(ctx, input) {
      const { seq } = ctx;
      const chosen = [...withPartners(seq, input.clipIds)].map((id) => ctx.clip(id));
      const start = Math.min(...chosen.map((c) => c.clip.start));
      const end = Math.max(...chosen.map((c) => clipEnd(c.clip)));
      const nested = makeSequence({ id: ctx.newId('seq'), name: input.name, width: seq.width, height: seq.height, fps: seq.fps, background: '#00000000', tracks: [], createdAt: ctx.now });
      for (const track of seq.tracks) {
        const own = chosen.filter((c) => c.track.id === track.id).map((c) => clone(c.clip));
        if (!own.length) continue;
        const copy = makeTrack(track.kind, { ...clone({ ...track, clips: [] }), id: ctx.newId('trk') });
        copy.clips = own.map((c) => ({ ...c, start: c.start - start })).sort((a, b) => a.start - b.start);
        nested.tracks.push(copy);
      }
      const hasPicture = nested.tracks.some((t) => t.kind === 'video');
      if (!hasPicture) throw new CommandError('Nesting needs at least one picture clip.');
      // In a row of shots the nest takes the place of the ones that are folded into it, as long as it does not need more room than they had.
      const row = chosen.filter((c) => c.track.id === mainTrack(seq)?.id).map((c) => c.clip).sort((a, b) => a.start - b.start);
      const inRow = row[0]?.start === start && clipEnd(row.at(-1)!) === end;
      const home = inRow ? mainTrack(seq)! : chosen.find((c) => c.track.kind === 'video')!.track;
      for (const { track, clip } of chosen) removeClip(track, clip.id);
      ctx.project.sequences[nested.id] = nested;
      const clip = makeClip('sequence', { id: ctx.clipId(), name: input.name, sequenceId: nested.id, start, duration: end - start, origin: ctx.actor });
      clearRange(home, start, end, ctx.fps, ctx.clipId);
      insertClip(home, clip);
      return { ...ctx.describe(clip.id), sequenceId: nested.id };
    },
  }),
];
