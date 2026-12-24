/** Keeps ads together: the body of one goes into others that open differently, and another shape is made again from its original. */
import { z } from 'zod';
import { handedOn, holdsWork } from '../built';
import { takeBuses } from '../buses';
import { coveredBy, COVERS_MORE } from '../clearPlace';
import { numbered } from '../defaults';
import { putAgain } from '../putByHand';
import { SEEN } from '../standing';
import { exactFps } from '../time';
import { allClips, clipEnd, frameOfSourceTime, handles, sequenceDuration, sortTrack, splitClip, trimHead, trimTail } from '../timeline';
import type { CaptionWord, Clip, Edition, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { keepsPlaces, openingEnd, sameShape, wayInto, whyNoBody, whyNotAgain } from '../versions';
import { command, CommandError, type CommandContext } from './define';
import { fillSequence } from './fill';
import { refit } from './reshape';
import { dropScenes } from './scenes';
import { makeWay } from './stage';
import { conformFps, copySequence } from './structure';
import { keepWhole, shownWhole } from './whole';

/** Where a clip belongs. Music, a progress bar or a logo in the corner lie over the whole ad. */
type Lot = 'opening' | 'body' | 'whole';

/** A sound that sets in this close before the cut leads into the body, like a whoosh or the first word of the next line. Seconds. */
const LEAD = 0.5;
/** What ends this close to the end of the ad lies over all of it. Seconds. */
const NEAR_END = 0.5;

const isSpeech = (track: Track, clip: Clip): boolean => clip.kind === 'caption' || (track.kind === 'audio' && (track.role === 'voice' || clip.linkId !== undefined));
/** What has to stay in step with the rest of the body, so it is cut where the opening ends and never starts elsewhere. */
const inStep = (track: Track, clip: Clip): boolean => isSpeech(track, clip) || clip.kind === 'video' || clip.kind === 'sequence';

/** Clips that sound like one: a song laid end to end so that it lasts. Every other clip stands for itself. */
function runsOf(track: Track): Clip[][] {
  const runs: Clip[][] = [];
  for (const clip of track.clips) {
    const last = runs.at(-1)?.at(-1);
    if (last?.assetId && track.kind === 'audio' && !isSpeech(track, clip) && last.assetId === clip.assetId && clipEnd(last) === clip.start) runs.at(-1)!.push(clip);
    else runs.push([clip]);
  }
  return runs;
}

/** Whether a clip says this word of a caption at a frame. One recording can speak the opening and the body, so its place in there counts too. */
function saysWord(ctx: CommandContext, voice: Clip, { ref = '' }: CaptionWord, at: number, fps: number): boolean {
  const [assetId, index] = ref.split(':');
  if (!assetId || assetId !== voice.assetId) return false;
  const said = ctx.transcripts[assetId]?.words[Number(index)];
  const frame = said && frameOfSourceTime(voice, (said.start + said.end) / 2, fps);
  return !said || (typeof frame === 'number' && Math.abs(frame - at) < exactFps(fps) / 3);
}

/** Says for every clip where it belongs, and cuts speech, captions and footage that run across the end of the opening. */
function sortOut(ctx: CommandContext, seq: Sequence, cut: number): Map<string, Lot> {
  const lots = new Map<string, Lot>();
  const rate = exactFps(seq.fps);
  const last = sequenceDuration(seq) - Math.round(NEAR_END * rate);
  const hooks = new Set(seq.tracks.flatMap((t) => t.clips.filter((c) => c.beat === 'hook' && c.linkId).map((c) => c.linkId)));
  const crosses = (clip: Clip, at = cut) => clip.start < at && clipEnd(clip) > at;
  const mostlyAfter = (clip: Clip) => clipEnd(clip) - cut > cut - clip.start;
  const setsIn = (clip: Clip) => clip.kind === 'audio' && clip.beat !== 'hook' && crosses(clip) && mostlyAfter(clip) && cut - clip.start <= LEAD * rate;
  // The last word of the hook, heard over the first picture of the body.
  const runsOn = (clip: Clip) => crosses(clip) && (clip.beat === 'hook' || (clip.kind === 'audio' && !mostlyAfter(clip) && (clipEnd(clip) - cut <= LEAD * rate || hooks.has(clip.linkId))));
  // Captions change sides with the voice that says them, not with the picture.
  const voices = seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.filter((c) => isSpeech(t, c)));
  const ofBody = (clip: Clip, word: CaptionWord): boolean => {
    const at = clip.start + Math.max(0, ((word.start + word.end) / 2) * rate);
    const by = voices.filter((v) => v.start <= at && clipEnd(v) > at && saysWord(ctx, v, word, at, seq.fps));
    return by.some(setsIn) || (at >= cut && !(by.length && by.every(runsOn)));
  };
  const turnOf = (clip: Clip): number => {
    const { words } = clip.caption!;
    const first = words.findIndex((w) => ofBody(clip, w));
    return first < 0 ? Infinity : first ? clip.start + Math.max(0, Math.floor(words[first]!.start * rate)) : clip.start;
  };
  for (const track of seq.tracks) {
    for (const run of runsOf(track)) {
      const [start, end] = [run[0]!.start, clipEnd(run.at(-1)!)];
      const over = start < cut && end > cut && run[0]!.beat !== 'hook' && !inStep(track, run[0]!) && (track.role === 'music' || end >= last);
      for (const clip of run) {
        const at = clip.caption ? turnOf(clip) : cut;
        if (over) lots.set(clip.id, 'whole');
        else if (!crosses(clip, at)) lots.set(clip.id, clip.start >= at ? 'body' : 'opening');
        else if (setsIn(clip)) lots.set(clip.id, 'body');
        else {
          lots.set(clip.id, 'opening');
          if (!runsOn(clip) && (inStep(track, clip) || mostlyAfter(clip))) lots.set(splitClip(track, clip, at, seq.fps, ctx.clipId)!.id, 'body');
        }
      }
    }
  }
  return lots;
}

/** Lets a run of clips end later or earlier. Music that is over begins again, the way a person would loop it. */
function moveEnd(ctx: CommandContext, run: Clip[], by: number, fps: number): Clip[] {
  const { fadeOut } = run.at(-1)!.audio;
  let left = by;
  while (left < 0 && run.length > 1 && run.at(-1)!.duration <= -left) left += run.pop()!.duration;
  const last = run.at(-1)!;
  const asset = last.assetId ? ctx.project.assets[last.assetId] : undefined;
  const step = left < 0 ? Math.max(left, 1 - last.duration) : Math.min(left, handles(last, asset, fps).tail);
  trimTail(last, step, fps);
  left -= step;
  while (left > 0 && asset?.kind === 'audio' && last.speed > 0) {
    const from = run.at(-1)!;
    from.audio.fadeOut = 0;
    const whole = Math.max(1, Math.floor((asset.duration / last.speed) * exactFps(fps)));
    const again: Clip = { ...clone(last), id: ctx.clipId(), start: clipEnd(from), duration: Math.min(left, whole), sourceIn: 0, keyframes: {} };
    again.audio.fadeIn = 0;
    run.push(again);
    left -= again.duration;
  }
  const { audio, duration } = run.at(-1)!;
  audio.fadeOut = Math.max(0, Math.min(fadeOut, duration - audio.fadeIn));
  return run;
}

/** What the opening of an ad keeps on a track, and until where it may stay there. */
interface Kept {
  cut: number;
  /** A headline of the opening that stands until the end of the ad. */
  stays: (clip: Clip) => boolean;
}

/** The track of `target` these clips go on, made when it has none where they fit. What covers what stays as it is, so pictures only look above `below`. */
function homeFor(ctx: CommandContext, { tracks }: Sequence, track: Track, taken: ReadonlySet<string>, below: Track | undefined, { cut, stays }: Kept): Track {
  const above = below ? tracks.indexOf(below) + 1 : tracks.filter((t) => track.kind === 'audio' || t.kind === 'video').length;
  const lowest = below && track.kind === 'video' && track.role !== 'captions' ? above : 0;
  // Something that runs on into the body ends where the next clip starts. A headline that stays is not cut short.
  const goes = (own: Clip, clip: Clip) => clip.start >= clipEnd(own) || clipEnd(clip) <= own.start || own.kind === 'caption' || (clip.start >= cut && clip.start > own.start && !stays(own));
  const home = tracks.slice(lowest).find((t) => t.kind === track.kind && t.role === track.role && !taken.has(t.id) && ctx.canEdit(t) && t.clips.every((own) => track.clips.every((clip) => goes(own, clip))));
  if (home) return home;
  const made: Track = { ...clone({ ...track, clips: [] }), id: ctx.newId('trk'), name: numbered(track.name.replace(/ \d+$/, ''), tracks), locked: false, aiLocked: false, solo: false };
  tracks.splice(above, 0, made);
  return made;
}

/** Throws when something behind this frame may not be replaced. */
export function assertOpen(ctx: CommandContext, seq: Sequence, from: number): void {
  const shut = seq.tracks.find((t) => !ctx.canEdit(t) && (t.role === 'main' || t.clips.some((c) => clipEnd(c) > from)));
  if (shut) throw new CommandError(`The track "${shut.name}" in "${seq.name}" is ${shut.locked ? 'locked' : 'protected from AI edits'}.`, ctx.actor === 'ai' ? 'The user did that on purpose. Leave this one out, or ask them.' : 'Unlock it there, or leave this one out.');
}

/** Whether `wanted` is somewhere inside of these clips. A timeline that contains itself would never end. */
function holds(project: Project, clips: readonly Clip[], wanted: string, depth = 0): boolean {
  return clips.some(({ sequenceId }) => sequenceId !== undefined && (sequenceId === wanted || (depth < 20 && holds(project, project.sequences[sequenceId]?.tracks.flatMap((t) => t.clips) ?? [], wanted, depth + 1))));
}

/** The clips of a copy that go into another ad, moved to where they go there. */
function bodyOf(ctx: CommandContext, part: Sequence, cut: number): { lying: { track: Track; clip: Clip }[] } {
  const from = openingEnd(part);
  const shift = cut - from;
  const lots = sortOut(ctx, part, from);
  const lying = part.tracks.flatMap((track) => track.clips.filter((c) => lots.get(c.id) === 'whole').map((clip) => ({ track, clip })));
  for (const track of part.tracks) {
    track.clips = runsOf(track).flatMap((run) => {
      if (lots.get(run[0]!.id) === 'whole') {
        const move = Math.min(0, cut - run[0]!.start);
        for (const clip of run) clip.start += move;
        return moveEnd(ctx, run, shift - move, part.fps);
      }
      const body = run.filter((c) => lots.get(c.id) === 'body');
      for (const clip of body) {
        // A line can set in earlier than a very short opening is long.
        if (clip.start + shift < 0) trimHead(clip, -shift - clip.start, part.fps);
        clip.start += shift;
      }
      return body;
    });
  }
  part.markers = part.markers.filter((m) => m.at >= from);
  for (const marker of part.markers) marker.at += shift;
  return { lying };
}

/** With an opening of its own. What is not known of the one the rest comes from is left out. */
const edition = (opening: number | undefined, { body, card }: Edition = {}): Edition => ({ ...(opening === undefined ? {} : { opening }), ...(body === undefined ? {} : { body }), ...(card === undefined ? {} : { card }) });

interface Taken {
  /** Seconds of its own opening that stay, and of what is new. */
  opening: number;
  replaced: number;
  /** How many things stand where somebody has put them before. */
  placed: number;
}

/** Everything after the opening of `source` takes the place of everything after the opening of `target`. */
function giveBody(ctx: CommandContext, source: Sequence, target: Sequence, keeps: boolean): Taken {
  const cut = openingEnd(target);
  assertOpen(ctx, target, cut);
  ctx.copied.add(target.id);
  const { fps } = target;
  const rate = exactFps(fps);
  const before = sequenceDuration(target);
  const whole = shownWhole(ctx.project, target);
  const was = clone(target);
  const own = sortOut(ctx, target, cut);
  const old = target.tracks.flatMap((track) => track.clips.filter((c) => own.get(c.id) === 'whole').map((clip) => ({ track, clip })));
  for (const track of target.tracks) track.clips = track.clips.filter((c) => own.get(c.id) === 'opening');
  const reaches = (clip: Clip, end: number) => !['audio', 'video', 'sequence'].includes(clip.kind) && clipEnd(clip) > cut && clipEnd(clip) >= end - NEAR_END * rate;
  const stays = (clip: Clip) => reaches(clip, before);

  const other = !sameShape(source, target);
  const part = copySequence(source, ctx.newId, ctx.now);
  const theirs = { ...part.put };
  conformFps(part, fps);
  const { lying } = bodyOf(ctx, part, cut);
  const end = sequenceDuration(part);
  const taken = new Set<string>();
  const below: Partial<Record<Track['kind'], Track>> = {};
  const fresh = new Set<Clip>();
  const captionsThere = target.tracks.some((t) => t.captionStyle);
  for (const track of part.tracks) {
    if (!track.clips.length) continue;
    const home = homeFor(ctx, target, track, taken, below[track.kind], { cut, stays });
    const last = below[track.kind];
    if (!last || target.tracks.indexOf(home) > target.tracks.indexOf(last)) below[track.kind] = home;
    taken.add(home.id);
    Object.assign(home, clone({ volume: track.volume, pan: track.pan, duck: track.duck, muted: track.muted, hidden: track.hidden }));
    if (track.bus) home.bus = track.bus;
    else delete home.bus;
    // In another shape the captions keep the height they have there.
    if (track.captionStyle) {
      home.captionStyle = { ...clone(track.captionStyle), ...(home.captionStyle && other ? { y: home.captionStyle.y } : {}) };
      if (theirs[track.id]) theirs[home.id] = theirs[track.id]!;
      else if (!keeps) delete was.put?.[home.id];
    }
    const first = Math.min(...track.clips.map((c) => c.start));
    home.clips = home.clips.filter((c) => c.kind !== 'caption' || c.start < first);
    for (const clip of home.clips) {
      const next = Math.min(...track.clips.filter((c) => c.start > clip.start && c.start < clipEnd(clip)).map((c) => c.start));
      if (next < Infinity) trimTail(clip, next - clipEnd(clip), fps);
    }
    for (const clip of track.clips) fresh.add(clip);
    home.clips.push(...track.clips);
    sortTrack(home);
  }
  if (holds(ctx.project, [...fresh], target.id)) throw new CommandError(`"${target.name}" is used inside "${source.name}", so it cannot hold the same body.`, 'Leave it out.');
  for (const track of target.tracks) {
    track.clips.forEach((clip, i) => {
      if (fresh.has(clip) || clipEnd(clip) <= cut) return;
      const until = stays(clip) || reaches(clip, end) ? end : Math.min(end, clipEnd(clip));
      trimTail(clip, Math.min(until, track.clips[i + 1]?.start ?? until) - clipEnd(clip), fps);
    });
  }
  const spoken = target.tracks.flatMap((t) => t.clips.filter((c) => t.kind === 'audio' && isSpeech(t, c) && c.enabled));
  if (spoken.some((a) => fresh.has(a) && a.start < cut && spoken.some((b) => !fresh.has(b) && clipEnd(b) > a.start && b.start < clipEnd(a)))) {
    ctx.note(`In "${target.name}" the body starts to speak before the opening has finished. Move one of the two.`);
  }
  for (const { track, clip } of old) {
    if (lying.some((l) => l.track.kind === track.kind && l.clip.kind === clip.kind && l.clip.shape?.shape === clip.shape?.shape)) continue;
    ctx.note(`"${clip.name}" lay over all of "${target.name}" and is gone, because "${source.name}" has nothing like it.`);
  }

  // What people said about this one stays with it.
  target.markers = [...target.markers.filter((m) => m.at < cut || m.feedback), ...part.markers].sort((a, b) => a.at - b.at);
  if (target.inPoint !== null && target.inPoint >= end) target.inPoint = null;
  if (target.outPoint !== null && target.outPoint > end) target.outPoint = null;
  Object.assign(target, {
    background: source.background, loudness: source.loudness, masterVolume: source.masterVolume,
    built: { ...handedOn(source, target, true), took: edition(target.built?.took?.opening, other ? source.edition : source.built?.took) },
  });
  takeBuses(target, source);
  refit(ctx, target, [...fresh], source, captionsThere);
  if (other) keepWhole(ctx.project, target, [...fresh], whole);
  const placed = putAgain(ctx.project, was, target, { fresh: keeps ? [...fresh] : [], theirs, sameFrame: !other });
  makeWay(ctx.project, target, placed);
  // With things in places of its own it is another one than that.
  target.edition = edition(target.edition?.opening, { ...source.edition, ...(placed.size ? { body: ctx.now } : {}) });
  const script = source.variant?.scriptId;
  if (script && target.variant) {
    target.variant.scriptId = script;
    for (const v of ctx.project.ad.variants) if (v.sequenceId === target.id) v.scriptId = script;
  }
  return { opening: cut / rate, replaced: (before - cut) / rate, placed: placed.size };
}

type Place = Pick<Clip['transform'], 'x' | 'y'>;

/**
 * Titles that would lie on a face or the product in this shape where the original has them, as it has its own frame. Where somebody has put one here goes
 * before the place that was found for it. `wished` are the places in the original.
 */
function keepClear(ctx: CommandContext, old: Sequence, next: Sequence, wished: ReadonlyMap<string, Place>): void {
  const titles = (seq: Sequence) => allClips(seq).flatMap(({ clip }) => (clip.text && !clip.seat && !clip.keyframes['transform.x'] && !clip.keyframes['transform.y'] ? [clip] : []));
  const placed = titles(old);
  const covers = (clip: Clip, { x, y }: Place) => coveredBy(ctx.project, next, { ...clip, transform: { ...clip.transform, x, y } }, SEEN).share;
  for (const clip of titles(next)) {
    const was = placed.filter((c) => c.text!.text === clip.text!.text).sort((a, b) => Math.abs(a.start - clip.start) - Math.abs(b.start - clip.start))[0];
    if (!was || (was.transform.x === clip.transform.x && was.transform.y === clip.transform.y)) continue;
    const { x, y } = was.transform;
    const [there, wish] = [covers(clip, { x, y }), covers(clip, wished.get(clip.id)!)];
    if (wish > COVERS_MORE && there < wish - COVERS_MORE && there <= covers(clip, clip.transform)) Object.assign(clip.transform, { x, y });
  }
}

/** Makes `target` again from `source`. Its name, its shape, its tag and its texts for the post stay. */
export function makeAgain(ctx: CommandContext, source: Sequence, target: Sequence): Taken {
  assertOpen(ctx, target, 0);
  if (holds(ctx.project, source.tracks.flatMap((t) => t.clips), target.id)) throw new CommandError(`"${target.name}" is used inside "${source.name}", so it cannot be made from it.`, 'Leave it out.');
  const replaced = sequenceDuration(target) / exactFps(target.fps);
  const old = clone(target);
  const { id, name, width, height, createdAt, madeFrom, variant, placement, posts, episode, row, markers, verdicts, cover } = old;
  const { madeFrom: _made, variant: _tag, placement: _place, posts: _posts, row: _row, ...copy } = copySequence(source, ctx.newId, ctx.now);
  const next: Sequence = {
    ...copy, id, name, width, height, createdAt, built: { ...handedOn(source, old), took: { ...source.edition } }, inPoint: null, outPoint: null, markers: [...copy.markers, ...markers.filter((m) => m.feedback)].sort((a, b) => a.at - b.at), ...(verdicts ? { verdicts } : {}),
    ...(madeFrom ? { madeFrom } : {}), ...(variant ? { variant } : {}), ...(placement ? { placement } : {}), ...(posts ? { posts } : {}), ...(episode ? { episode } : {}), ...(cover ? { cover } : {}),
  };
  ctx.project.sequences[id] = next;
  ctx.copied.add(id);
  if (row && source.row) next.row = row;
  // Its texts for the post are filled in already, and may have been changed since.
  else if (row) {
    delete next.posts;
    for (const gap of fillSequence(ctx, next, row)) ctx.note(`"${name}": ${gap}.`);
    if (posts) next.posts = posts;
  }
  const all = next.tracks.flatMap((t) => t.clips);
  const wished = new Map(all.map(({ id: clipId, transform: { x, y } }) => [clipId, { x, y }]));
  refit(ctx, next, all, source);
  if (!sameShape(source, next)) keepWhole(ctx.project, next, all, shownWhole(ctx.project, old));
  keepClear(ctx, old, next, wished);
  const placed = putAgain(ctx.project, old, next, { fresh: all, theirs: { ...next.put }, sameFrame: sameShape(source, next) });
  makeWay(ctx.project, next, placed);
  if (placed.size) next.edition = { ...next.edition, opening: ctx.now, body: ctx.now };
  return { opening: 0, replaced, placed: placed.size };
}

/** Only the AI is told so: who works at a timeline is noted, but not whether that was for the person or for what it is doing right now. */
export const OWN_WORK = 'If that was only you, for what you are doing now, call this again for it with anyway. Otherwise ask the person first.';

export const versionCommands = [
  command({
    name: 'update_versions', title: 'Update versions', group: 'sequence',
    description: 'Applies every change made in one ad to its other versions, instead of repeating each edit there. "body": everything after the opening of `from` replaces everything after the opening of each ad in `to`, and each keeps its own opening, so a test of hooks stays a test of hooks. The opening is what clips with the beat "hook" cover on the main track from the start. "all": versions in another shape, and copies filled from a table, are made again from `from`; they keep their name, their shape, their row, the texts for the post and where somebody has put things there, and lose what else was changed only there. A timeline in which somebody has worked on what would be replaced is only touched with "anyway".',
    input: z.object({
      from: z.string().optional().describe('The one that is right. Left out: the open sequence.'),
      to: z.array(z.string()).min(1).max(200).describe('Sequences to bring up to date. Those that have to stay as they are come back in `left`, with the reason.'),
      part: z.enum(['body', 'all']),
      anyway: z.boolean().default(false).describe('Also those that somebody has worked on. Every change made only there is lost, except what was moved, resized or hidden in another shape, so ask the person first.'),
    }),
    run(ctx, input) {
      const from = ctx.sequence(input.from);
      const targets = [...new Set(input.to)].map((id) => ctx.sequence(id)).filter((target) => target.id !== from.id);
      if (!targets.length) throw new CommandError(`"${from.name}" is the one the others are updated from.`, 'Name the others in `to`.');
      const updated: { sequenceId: string; name: string; keptOpening?: number; replacedSeconds: number; seconds: number; keptPlaces?: number }[] = [];
      const left: { sequenceId: string; name: string; reason: string }[] = [];
      const tenth = (n: number) => Math.round(n * 10) / 10;
      for (const target of targets) {
        const { id, name } = target;
        const why = whyLeft(ctx, from, target, input);
        if (why) {
          // The window has shown the person beforehand which ones cannot be. To the AI it is news, and no reason to leave the others as they are.
          if (ctx.actor !== 'ai') throw why;
          left.push({ sequenceId: id, name, reason: [why.message, why.hint].join(' ') });
          continue;
        }
        const nested = allClips(target).map(({ clip }) => clip.sequenceId);
        const { opening, replaced, placed } = input.part === 'body' ? giveBody(ctx, wayInto(ctx.project, from, target) ?? from, target, keepsPlaces(from, target)) : makeAgain(ctx, from, target);
        dropScenes(ctx, nested);
        const seq = ctx.project.sequences[id]!;
        updated.push({ sequenceId: id, name, ...(opening ? { keptOpening: tenth(opening) } : {}), replacedSeconds: tenth(replaced), seconds: tenth(sequenceDuration(seq) / exactFps(seq.fps)), ...(placed ? { keptPlaces: placed } : {}) });
      }
      if (!updated.length) throw new CommandError(`Nothing was updated. ${left.map((l) => l.reason).join(' ')}`);
      return { from: from.id, updated, ...(left.length ? { left } : {}) };
    },
  }),
];

const HOW_TO_MARK = 'Select the clips at its start and give them the part "Hook" (Part of the story in the menu of the Inspector, or set_clip with beat "hook").';

/** Why a timeline is better left as it is, or null. */
function whyLeft(ctx: CommandContext, from: Sequence, target: Sequence, { part, anyway }: { part: 'body' | 'all'; anyway: boolean }): CommandError | null {
  const why = part === 'body' ? whyNoBody(from, target) : whyNotAgain(ctx.project, from, target);
  if (why) return new CommandError(why, part === 'body' ? HOW_TO_MARK : openingEnd(target) ? 'Take over only the body, so that it keeps its own opening.' : 'Leave it out.');
  if (ctx.actor !== 'ai' || anyway || holdsWork(target, part, keepsPlaces(from, target) ? 'kept' : 'lost') === false) return null;
  return new CommandError(`${target.built ? 'Somebody has' : 'Nobody knows whether somebody has'} worked on "${target.name}" itself, and an update would replace that.`, OWN_WORK);
}
