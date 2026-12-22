/** Mending instead of doing it again: words that are spoken anew, and new footage over a stretch that went wrong. */
import { z } from 'zod';
import { captionPreset } from '../captions';
import { clipAtFrame } from '../evaluate';
import { readProperty } from '../properties';
import { fitWords, holeFor, positionOf, spokenPart } from '../repair';
import { exactFps } from '../time';
import { clampSpeed, clearRange, clipEnd, findClip, fitExtras, freeTrack, handles, insertClip, isFree, removeClip, sourceTimeAt, splitClip, trimTail, withPartners } from '../timeline';
import { knownMatch } from '../together';
import { audibleClips, timelineWords, type TimelineWord } from '../transcripts';
import { makeTransition } from '../transitions';
import type { CaptionWord, Clip, Track } from '../types';
import { clone } from '../util';
import { command, CommandError, invoke, type CommandContext } from './define';
import { clipFromAsset } from './edit';
import { layCaptions } from './graphics';
import { at } from './schemas';
import { wordCommands } from './words';

type Placed = { clip: Clip; track: Track };

/** Footage that plays faster than this looks silly. The rest of it is left out instead. */
const RUSHED = 1.6;

/** Plays the footage of a clip in more or less time, together with everything that moves in it. */
function playIn(clip: Clip, frames: number, fps: number): void {
  const most = Math.ceil(frames * RUSHED);
  if (clip.duration > most) trimTail(clip, most - clip.duration, fps);
  const pace = clip.duration / frames;
  clip.speed = clampSpeed(clip.speed * pace);
  for (const point of clip.ramp ?? []) point.speed = clampSpeed(point.speed * pace);
  for (const [path, keys] of Object.entries(clip.keyframes)) {
    const moved = new Map(keys.map((key) => [Math.round(key.t / pace), key]));
    clip.keyframes[path] = [...moved].map(([t, key]) => ({ ...key, t }));
  }
  clip.duration = frames;
  fitExtras(clip);
}

/** Where a frame lies after a stretch of the timeline was made longer or shorter: spread inside it, moved along behind it. */
const spread = (from: number, to: number, by: number) => (frame: number): number =>
  frame <= from ? frame : frame >= to ? frame + by : from + Math.round(((frame - from) * (to - from + by)) / (to - from));

/**
 * Makes a stretch of the timeline last longer or shorter without a cut and without a gap. `footage` plays slower or faster. Other
 * pictures show more or less of themselves, sounds keep their length, and everything behind the stretch moves along.
 */
function stretchTime(ctx: CommandContext, from: number, to: number, by: number, footage: ReadonlySet<string>): void {
  const { fps, seq } = ctx;
  const now = spread(from, to, by);
  const story = seq.tracks.filter((t) => t.role !== 'music');
  const end = () => Math.max(0, ...story.flatMap((t) => t.clips.map(clipEnd)));
  const before = end();
  const talking = new Set(audibleClips(ctx.project, seq).map((a) => a.clip.id));
  for (const track of story) {
    if (!ctx.canEdit(track) || track.role === 'captions') continue;
    // Somebody else who is speaking just then stays in time with what comes later.
    const others = by > 0 && track.kind === 'audio' ? track.clips.filter((c) => talking.has(c.id) && !footage.has(c.id)) : [];
    const begins = new Set(others.filter((c) => c.start >= from).map((c) => c.id));
    for (const clip of others) if (!begins.has(clip.id)) splitClip(track, clip, to, fps, ctx.clipId);
    for (const clip of [...track.clips]) {
      if (clipEnd(clip) <= from) continue;
      if (begins.has(clip.id)) {
        clip.start += by;
        continue;
      }
      const [start, length] = [now(clip.start), Math.max(1, now(clipEnd(clip)) - now(clip.start))];
      const inside = clip.start < to;
      clip.start = start;
      if (!inside) continue;
      const more = length - clip.duration;
      if (footage.has(clip.id)) playIn(clip, length, fps);
      else if (track.kind === 'video') {
        const lacks = clip.kind === 'sequence' || handles(clip, ctx.project.assets[clip.assetId ?? ''], fps).tail < more;
        if (more > 0 && lacks) playIn(clip, length, fps);
        else trimTail(clip, more, fps);
      }
    }
    // Sounds that were pushed together.
    for (const [i, clip] of [...track.clips].entries()) {
      const over = clipEnd(clip) - (track.clips[i + 1]?.start ?? Infinity);
      if (over >= clip.duration) removeClip(track, clip.id);
      else if (over > 0) trimTail(clip, -over, fps);
    }
  }
  // Music that ended with the video still does.
  for (const track of seq.tracks) {
    const last = track.clips.at(-1);
    if (track.role !== 'music' || !last || !ctx.canEdit(track) || clipEnd(last) < before - 2) continue;
    const more = end() - clipEnd(last);
    if (more < 0) clearRange(track, end(), Number.MAX_SAFE_INTEGER, fps, ctx.clipId);
    else trimTail(last, Math.min(more, handles(last, ctx.project.assets[last.assetId ?? ''], fps).tail), fps);
  }
}

/** Everything that was recorded with these clips and runs at that moment: linked sound or picture, other cameras, other microphones. */
function recordedWith(ctx: CommandContext, clipIds: Iterable<string>, start: number, end: number): Placed[] {
  const { project, seq, fps } = ctx;
  const named = [...clipIds].map((id) => findClip(seq, id)!.clip);
  const partners = withPartners(seq, named.map((c) => c.id), false);
  const runsWith = (clip: Clip): boolean => named.some((own) => {
    const match = own.assetId === clip.assetId ? { offset: 0, pace: 1 } : own.assetId && clip.assetId ? knownMatch(project, own.assetId, clip.assetId) : null;
    const frame = Math.max(own.start, clip.start, start);
    if (!match || frame >= Math.min(clipEnd(own), clipEnd(clip), end)) return false;
    const [theirs, mine] = [sourceTimeAt(clip, frame - clip.start, fps), sourceTimeAt(own, frame - own.start, fps)];
    return Math.abs(match.offset + theirs * match.pace - mine) < 0.2;
  });
  return seq.tracks.filter((t) => ctx.canEdit(t)).flatMap((track) => track.clips.filter((c) => c.start < end && clipEnd(c) > start && (partners.has(c.id) || runsWith(c))).map((clip) => ({ clip, track })));
}

/** Cuts clips at both ends of a stretch and returns the parts inside it. */
function piecesBetween(ctx: CommandContext, clips: readonly Placed[], start: number, end: number): Placed[] {
  return clips.map(({ clip, track }) => {
    const piece = splitClip(track, clip, start, ctx.fps, ctx.clipId) ?? clip;
    splitClip(track, piece, end, ctx.fps, ctx.clipId);
    return { clip: piece, track };
  });
}

/** Puts a sound beside others of its kind, on a track of its own when all of them are taken at that moment. */
function addSound(ctx: CommandContext, clip: Clip, role: 'voice' | 'sfx'): void {
  const { tracks } = ctx.seq;
  if (!freeTrack(ctx.seq, 'audio', clip.start, clipEnd(clip), role, ctx.actor === 'ai')) tracks.push(ctx.newTrack('audio', { role }));
  insertClip(freeTrack(ctx.seq, 'audio', clip.start, clipEnd(clip), role, ctx.actor === 'ai')!, clip);
}

/** The sound of the room under words that were recorded elsewhere. Every other piece runs backwards, so that no seam is heard. */
function layRoom(ctx: CommandContext, like: Clip, quiet: { from: number; to: number }, start: number, end: number): void {
  const asset = ctx.asset(like.assetId!);
  const length = Math.max(1, ctx.frames(quiet.to - quiet.from));
  for (let frame = start, back = false; frame < end; frame += length, back = !back) {
    const piece = clipFromAsset(ctx, asset, frame, { from: quiet.from, seconds: quiet.to - quiet.from }, 'sound');
    Object.assign(piece, { name: `Room of ${asset.name}`, reversed: back, audio: { ...clone(like.audio), muted: false, fadeIn: 0, fadeOut: 0 } });
    if (clipEnd(piece) > end) trimTail(piece, end - clipEnd(piece), ctx.fps);
    addSound(ctx, piece, 'sfx');
  }
}

type Spelled = Parameters<typeof layCaptions>[2][number];

/**
 * Captions of words that are said differently: the new words stand where the old ones stood, and what else is on those pages stays as
 * somebody left it. `old` names the words that are gone, as captions refer to them, and `voiceId` is the clip that says the new ones.
 */
function recaption(ctx: CommandContext, old: ReadonlySet<string>, voiceId: string, [from, to]: [number, number], by: number): void {
  const rate = exactFps(ctx.fps);
  const now = spread(from, to, by);
  const heard = timelineWords(ctx.project, ctx.seq, ctx.transcripts);
  const speakers = new Map(heard.map((w) => [`${w.assetId}:${w.index}`, w.speaker]));
  const fresh = heard.filter((w) => w.clipId === voiceId);
  let typed = false;
  for (const track of ctx.seq.tracks) {
    if (track.role !== 'captions' || !ctx.canEdit(track)) continue;
    const pages = track.clips.filter((c) => c.caption?.words.some((w) => w.ref && old.has(w.ref)));
    const kept = pages.flatMap((page) => page.caption!.words.filter((w) => w.text.trim() && !(w.ref && old.has(w.ref))).map((word) => {
      const [start, end] = [word.start, word.end].map((s) => page.start + s * rate) as [number, number];
      return { word, start, end };
    }));
    const looks = new Set(pages.map((p) => JSON.stringify(p.caption!.style)));
    for (const clip of [...track.clips]) {
      if (pages.includes(clip)) removeClip(track, clip.id);
      else if (clipEnd(clip) > from) {
        typed ||= clip.start < to && !clip.caption?.words.some((w) => w.ref);
        const length = Math.max(1, now(clipEnd(clip)) - now(clip.start));
        for (const word of clip.start < to ? (clip.caption?.words ?? []) : []) for (const key of ['start', 'end'] as const) word[key] *= length / clip.duration;
        clip.start = now(clip.start);
        clip.duration = length;
      }
    }
    if (!pages.length) continue;
    const words: (Spelled & { was?: CaptionWord })[] = [
      ...fresh,
      ...kept.map(({ word, start, end }) => {
        // Words that were typed beside others belong to whoever says the new ones.
        const speaker = word.ref ? speakers.get(word.ref) : fresh[0]?.speaker;
        const cut = word.ref?.lastIndexOf(':') ?? -1;
        return { text: word.text, start: now(start) / rate, end: now(end) / rate, was: word, ...(speaker ? { speaker } : {}), ...(cut > 0 ? { assetId: word.ref!.slice(0, cut), index: Number(word.ref!.slice(cut + 1)) } : {}) };
      }),
    ].sort((a, b) => a.start - b.start);
    const style = (track.captionStyle ??= captionPreset(ctx.project.brand.captionPreset));
    const next = track.clips.find((c) => c.start / rate > words.at(-1)!.start);
    const made = layCaptions(ctx, track, words, style.maxWords, next?.start).map((id) => findClip(ctx.seq, id)!.clip);
    made.flatMap((clip) => clip.caption!.words).forEach((word, i) => {
      const was = words[i]?.was;
      if (was) Object.assign(word, clone(was), { start: word.start, end: word.end });
    });
    for (const clip of made) {
      clip.transform = clone(pages[0]!.transform);
      if (looks.size === 1) clip.caption!.style = clone(pages[0]!.caption!.style);
    }
  }
  if (typed) ctx.note('The captions there were typed or imported, so they still have the old wording.');
}

const wordRef = z.object({ clipId: z.string(), assetId: z.string(), word: z.number().int().min(0).describe('Number of the word in the transcript of its file.') });

const setSpeaker = wordCommands.find((c) => c.name === 'set_speaker')!;

export const repairCommands = [
  command({
    name: 'say_differently', title: 'Say it differently', group: 'edit',
    // The copilot has respeak, which has the words spoken and measures both voices first.
    ai: false,
    description: 'Lays a new recording over words on the timeline in place of the old ones, a little faster when it is longer, and makes room when that is not enough. Captions, speakers and everything behind it follow.',
    input: z.object({
      from: wordRef, to: wordRef.describe('Last word that is replaced.'),
      assetId: z.string().describe('The file in which the new words are spoken.'),
      volume: z.number().min(-60).max(60).default(0).describe('dB that the new recording has to be turned up to be as loud as the old one, as both were recorded.'),
      room: z.object({ from: z.number().min(0), to: z.number().min(0) }).optional().describe('Seconds of the old recording in which nobody speaks. Laid under the new words.'),
    }),
    run(ctx, input) {
      const { seq, fps } = ctx;
      const rate = exactFps(fps);
      const words = timelineWords(ctx.project, seq, ctx.transcripts);
      const span = { from: positionOf(words, input.from), to: positionOf(words, input.to) };
      if (span.from < 0 || span.to < span.from) throw new CommandError('The words that should be replaced are not on this timeline any more.', 'Choose them again in the script.');
      const old = words.slice(span.from, span.to + 1);
      const [first, last] = [ctx.clip(old[0]!.clipId), ctx.clip(old.at(-1)!.clipId)];
      const heard = new Set(old.map((w) => w.clipId));
      for (const id of heard) ctx.clip(id);
      const hole = holeFor(words, span, { start: first.clip.start / rate, end: clipEnd(last.clip) / rate });

      const asset = ctx.asset(input.assetId);
      const loud = first.track.volume + readProperty(clipAtFrame(first.clip, ctx.frames(hole.at) - first.clip.start), 'audio.volume')! + input.volume;
      const part = spokenPart(asset, ctx.transcripts[asset.id]?.words);
      const alone = first.track.kind === 'audio';
      const fit = fitWords(part.end - part.start, hole, !alone);
      const covered = words.some((w, i) => (i < span.from || i > span.to) && w.start < hole.until && w.end > hole.at);
      const from = Math.max(first.clip.start, ctx.frames(hole.start));
      const start = Math.max(from, ctx.frames(hole.at));
      const length = Math.max(1, Math.ceil(((part.end - part.start) / fit.speed) * rate - 1e-6));
      const inShot = (frame: number): number => Math.min(clipEnd(last.clip), Math.max(start + 1, frame));
      const to = inShot(fit.by > 0 ? ctx.frames(hole.latest) : fit.by < 0 ? ctx.frames(hole.end) : Math.max(ctx.frames(hole.end), start + length));
      // Time in which somebody else is talking is not taken away.
      const by = fit.by > 0 ? start + length - to : fit.by < 0 && !covered ? start + length - ctx.frames(hole.until) : 0;

      const pieces = piecesBetween(ctx, recordedWith(ctx, heard, from, to), from, to);
      const pictures = pieces.filter(({ track }) => track.kind === 'video').map(({ clip }) => clip);
      for (const { clip, track } of pieces) {
        if (track.kind === 'audio') removeClip(track, clip.id);
        else clip.audio.muted = true;
      }
      if (by) stretchTime(ctx, from, to, by, new Set(pictures.map((c) => c.id)));

      const voice = clipFromAsset(ctx, asset, start, { from: part.start, seconds: part.end - part.start }, 'sound');
      Object.assign(voice, { speed: fit.speed, duration: length });
      voice.audio.pan = first.clip.audio.pan;
      if (alone && isFree(first.track, start, start + length)) insertClip(first.track, voice);
      else addSound(ctx, voice, 'voice');
      voice.audio.volume = Math.round(Math.min(12, Math.max(-60, loud - findClip(seq, voice.id)!.track.volume)) * 10) / 10;
      // One picture and its new voice belong together like any other. Several pictures would all be trimmed at once.
      if (pictures.length === 1) voice.linkId = pictures[0]!.linkId = ctx.newId('lnk');
      if (input.room) layRoom(ctx, first.clip, input.room, from, to + by);

      const speaker = old[0]!.speaker;
      if (speaker) invoke(ctx, setSpeaker as never, { words: [{ assetId: asset.id }], name: speaker } as never);
      recaption(ctx, new Set(old.map((w) => `${w.assetId}:${w.index}`)), voice.id, [from, to], by);
      return { ...ctx.describe(voice.id), speed: Math.round(fit.speed * 1000) / 1000, by: ctx.seconds(by), pictureIds: pictures.map((c) => c.id) };
    },
  }),

  command({
    name: 'lay_over', title: 'Mend a stretch', group: 'edit',
    // The copilot has remake_stretch and match_mouth, which make the footage first.
    ai: false,
    description: 'Puts new footage exactly over a stretch of a clip, with the place, crop, colour and effects of that clip and without its own sound. Footage that is still being made takes its place there when it is ready, and until then the clip under it is seen.',
    input: z.object({
      clipId: z.string(), at, duration: z.number().min(0.03),
      assetId: z.string().optional(),
      making: z.object({
        jobId: z.string(), name: z.string(),
        seconds: z.number().positive().optional().describe('The length it was ordered in, when all of it has to play here, however long it turns out.'),
      }).optional().describe('Instead of assetId: footage that does not exist yet.'),
      from: z.number().min(0).default(0).describe('Where to begin in the new footage, seconds.'),
      speed: z.number().min(0.05).max(20).default(1),
      blend: z.number().min(0).max(1).default(0.1).describe('Seconds over which it comes and goes within the clip, so that small differences do not jump.'),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const { clip, track } = ctx.clip(input.clipId);
      const asset = input.making ? null : ctx.asset(input.assetId ?? '');
      if (asset && asset.kind !== 'video') throw new CommandError(`"${asset.name}" is ${asset.kind === 'image' ? 'a picture' : `an ${asset.kind} file`}, not footage.`, 'Pick a video.');
      const start = ctx.frames(input.at);
      const over = clone(clip);
      for (const key of ['assetId', 'ramp', 'steady', 'fill', 'note', 'beat', 'column', 'front', 'linkId', 'groupId', 'motionIn', 'motionOut', 'transitionIn', 'transitionOut'] as const) delete over[key];
      Object.assign(over, { id: ctx.clipId(), kind: 'video', start, duration: Math.max(1, ctx.frames(input.duration)), sourceIn: input.from, speed: input.speed, reversed: false, origin: ctx.actor });
      if (asset) Object.assign(over, { assetId: asset.id, name: asset.name });
      else if (input.making) {
        const { jobId, name, seconds } = input.making;
        Object.assign(over, { name, pendingJobId: jobId, timed: seconds ? { seconds } : {} });
      }
      for (const keys of Object.values(over.keyframes)) for (const key of keys) key.t -= start - clip.start;
      over.audio.muted = true;
      const most = asset ? Math.floor(((asset.duration - input.from) / input.speed) * exactFps(ctx.fps) + 1e-3) : over.duration;
      if (asset && most < Math.min(over.duration, 3)) throw new CommandError(`"${asset.name}" is over before it reaches this stretch.`, `It lasts ${asset.duration.toFixed(1)} s and would have to begin at ${input.from.toFixed(1)} s.`);
      if (asset && most < over.duration - 3) ctx.note(`"${asset.name}" is too short for all of it. The original comes back after ${ctx.seconds(most).toFixed(1)} s.`);
      over.duration = Math.min(over.duration, most);
      const blend = Math.min(ctx.frames(input.blend), Math.floor(over.duration / 3));
      // At a cut the old picture would shine through for a moment.
      if (blend > 0 && over.start > clip.start) over.transitionIn = makeTransition('dissolve', blend);
      if (blend > 0 && clipEnd(over) < clipEnd(clip)) over.transitionOut = makeTransition('dissolve', blend);
      fitExtras(over);
      // Right above the picture it mends, so that b-roll and titles stay in front of it.
      const row = seq.tracks.indexOf(track);
      const above = seq.tracks[row + 1];
      const home = above?.role === 'broll' && ctx.canEdit(above) && isFree(above, start, clipEnd(over)) ? above : ctx.newTrack('video', { role: 'broll' });
      if (home !== above) seq.tracks.splice(row + 1, 0, home);
      insertClip(seq.tracks[row + 1]!, over);
      return ctx.describe(over.id);
    },
  }),
];
