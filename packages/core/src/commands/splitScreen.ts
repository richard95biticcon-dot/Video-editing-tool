/** Shots that share the frame: brought to the same moment, cut to the time in which they are there together, and laid out. */
import { original } from 'immer';
import { z } from 'zod';
import { soundsOf, soundWithin } from '../alternates';
import { seatCaptions } from '../captionSeat';
import { belongsTo, mainTrack } from '../closed';
import { clipSource } from '../faces';
import { bothParts, partOf } from '../pieces';
import { aimOf, canShare, changedSplit, fillFrame, MOST_AT_ONCE, partName, pictureSize, seenWith, SPLIT_CORNERS, SPLIT_LAYOUTS, splitOf, standsAlone, type SplitLook } from '../splitScreen';
import { clipEnd, findClip, freeTrack, handles, insertClip, isFree, removeClip, trimHead, trimTail, type ClipLocation } from '../timeline';
import { knownMatch, ranWith, showOneMoment } from '../together';
import { isWordless, speechInSource } from '../transcripts';
import type { Area, Asset, Clip, ClipKind, Sequence, Track } from '../types';
import { clone } from '../util';
import { framesOf, lookFor, sayMissing, showBeside } from './atOnce';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands, putClip } from './edit';
import { named } from './pile';
import { dropOver } from './pieces';
import { makeRoom } from './room';
import { hex } from './schemas';
import { holdWords } from './seam';
import { settleMain } from './settle';
import { byItself, goingWith, heardThere, putAbove, shareFrame, type Row, type Shared } from './shareFrame';

const [deleteClips, trimClip] = [named(editCommands, 'delete_clips'), named(editCommands, 'trim_clip')];

/** Seconds, or a share of the shorter one, by which shots have to overlap to be there at the same time. */
const [TOGETHER, MOSTLY] = [0.5, 0.5];
/** Seconds of speech in a shot from which on somebody talks in it. */
const TALK = 0.4;

const GRAPHICS: ReadonlySet<ClipKind> = new Set(['text', 'card', 'shape']);

// ---------------------------------------------------------------------------------------------------------------------
// Bringing shots to the same moment

/** Seconds of speech in what a clip shows of its file. Null when nobody has listened to that yet. */
function said(ctx: CommandContext, clip: Clip): number | null {
  const asset = ctx.project.assets[clip.assetId ?? ''];
  if (asset && isWordless(asset, ctx.transcripts)) return 0;
  const speech = asset && speechInSource(asset, ctx.transcripts);
  if (!speech) return null;
  const { start, end } = clipSource(clip, ctx.fps);
  return speech.reduce((sum, r) => sum + Math.max(0, Math.min(r.end, end) - Math.max(r.start, start)), 0);
}

/** Whether somebody may be talking in a shot. Of a recording nobody has listened to yet that is taken for granted. */
function talks(ctx: CommandContext, clip: Clip): boolean {
  const { assets } = ctx.project;
  if (clip.kind === 'sequence') return !clip.audio.muted;
  if (!soundWithin(clip, assets) && !heardThere(ctx, ctx.seq, clip).some((s) => !s.clip.audio.muted)) return false;
  return (said(ctx, clip) ?? Infinity) > TALK;
}

/** Makes a clip longer or shorter: at its end first, and at its beginning when its file has no more. Gives the frames that went off the beginning. */
function lastFor(ctx: CommandContext, clip: Clip, frames: number): number {
  const asset = ctx.project.assets[clip.assetId ?? ''];
  trimTail(clip, Math.min(frames - clip.duration, handles(clip, asset, ctx.fps).tail), ctx.fps);
  const head = Math.min(frames - clip.duration, handles(clip, asset, ctx.fps).head);
  trimHead(clip, -head, ctx.fps);
  return -head;
}

/** Beside the other sounds of its kind, where there is room. */
function putSound(ctx: CommandContext, sound: Clip, role: Track['role']): void {
  const { seq } = ctx;
  const free = freeTrack(seq, 'audio', sound.start, clipEnd(sound), role, ctx.actor === 'ai');
  if (!free) seq.tracks.push(ctx.newTrack('audio', role ? { role } : {}));
  insertClip(free ?? seq.tracks.at(-1)!, sound);
  ctx.places.set(sound.id, sound.start);
}

/** Beside the lowest one again, from its first frame to its last. */
function putBeside(ctx: CommandContext, base: ClipLocation, { clip, track }: ClipLocation): void {
  const { start, duration } = base.clip;
  if (clip.start === start && clip.duration === duration) return;
  removeClip(track, clip.id);
  lastFor(ctx, clip, duration);
  clip.start = start;
  if (isFree(track, start, clipEnd(clip))) insertClip(track, clip);
  else putAbove(ctx, base.track, clip);
  ctx.places.set(clip.id, start);
}

interface Title {
  id: string;
  /** The shot it lay over. */
  over: string;
}

/** Titles and graphics that belong to one shot. */
const titlesOver = (ctx: CommandContext, shot: Clip): ClipLocation[] => ctx.editableTracks().flatMap((track) =>
  (track.kind === 'video' && track.role !== 'captions' ? track.clips.flatMap((clip, index) => (GRAPHICS.has(clip.kind) && belongsTo(clip, [shot], ctx.fps) ? [{ clip, track, index }] : [])) : []));

/** The frames for which a clip can last at the most. */
function reachOf({ project: { assets }, fps }: CommandContext, clip: Clip): number {
  if (clip.kind === 'sequence') return clip.duration;
  const { head, tail } = handles(clip, assets[clip.assetId ?? ''], fps);
  return clip.duration + head + tail;
}

/** Whether a voice of its own is heard over a shot. */
const spokenOver = ({ seq }: CommandContext, shot: Clip): boolean =>
  seq.tracks.some((t) => t.role === 'voice' && !t.muted && t.clips.some((c) => !c.linkId && c.enabled && !c.audio.muted && c.start < clipEnd(shot) && clipEnd(c) > shot.start));

/**
 * Silent shots in a row that a voice speaks over are all there for the time that they took one after the other, so that no line loses its picture.
 * Everything beside them stays where it is. False when it is not like that, or when a file does not reach so far.
 */
function lastTogether(ctx: CommandContext, shots: readonly ClipLocation[], main: Track | undefined): boolean {
  const [first] = shots as [ClipLocation];
  const { seq } = ctx;
  if (!main || seenWith(seq, first.clip).length > 1 || !shots.every((s, i) => s.track.id === main.id && (!i || clipEnd(shots[i - 1]!.clip) === s.clip.start))) return false;
  const [start, end] = [first.clip.start, clipEnd(shots.at(-1)!.clip)];
  if (!shots.slice(1).some((s) => spokenOver(ctx, s.clip)) || shots.some((s) => reachOf(ctx, s.clip) < end - start)) return false;
  for (const { clips } of seq.tracks) for (const { id, start: at } of clips) if (at < end) ctx.places.set(id, at);
  for (const { clip } of shots.slice(1)) {
    removeClip(main, clip.id);
    for (const key of ['transitionIn', 'transitionOut'] as const) delete clip[key];
  }
  for (const { clip } of shots) {
    lastFor(ctx, clip, end - start);
    clip.start = start;
    if (clip !== first.clip) putAbove(ctx, main, clip);
  }
  return true;
}

/**
 * Brings shots that follow each other to the moment at which one of them is: to the one in which somebody talks, or to the first in the row. They last
 * as long as somebody talks, and as long as every file reaches. Gives what lay over each of them, and who is to be heard.
 */
function bringTogether(ctx: CommandContext, ids: readonly string[]): { titles: Title[]; speaker?: string } {
  const { seq, fps, project: { assets } } = ctx;
  const main = mainTrack(seq);
  const shots = ids.map((id) => ctx.clip(id)).sort((a, b) => a.clip.start - b.clip.start);
  const talkers = shots.filter((s) => talks(ctx, s.clip));
  if (!talkers.length && lastTogether(ctx, shots, main)) return { titles: [] };
  const inRow = shots.filter((s) => s.track.id === main?.id);
  const base = talkers.length === 1 && inRow.includes(talkers[0]!) ? talkers[0]! : (inRow[0] ?? talkers[0] ?? shots[0]!);
  const isFilm = ({ clip }: ClipLocation): boolean => clip.kind !== 'image' && clip.speed !== 0;
  const lengths = (from: readonly ClipLocation[]): number[] => from.map((s) => s.clip.duration);
  const films = shots.filter(isFilm);
  const wanted = talkers.length ? Math.min(...lengths(talkers)) : films.length ? (isFilm(base) ? base : films[0]!).clip.duration : Math.max(...lengths(shots));
  const length = Math.min(wanted, ...shots.map((s) => reachOf(ctx, s.clip)));

  const there = seenWith(seq, base.clip).filter((s) => s.clip.id !== base.clip.id);
  const goesOn = talkers.includes(base) && base.clip.duration > length;
  // What belongs to two of them, because they shared the frame before, comes along once.
  const taken = new Set<string>();
  const once = <T extends ClipLocation>(list: readonly T[]): T[] => list.filter(({ clip: { id } }) => !taken.has(id) && taken.add(id));
  const heardWith = (shot: Clip): ClipLocation[] => goingWith(ctx, seq, shot).filter(({ clip }) => {
    if (clip.start < clipEnd(shot) && clipEnd(clip) > shot.start) return true;
    // What somebody has put somewhere else is heard there, whatever becomes of its picture.
    delete clip.linkId;
    return false;
  });
  const moved = shots.filter((s) => s !== base && !there.some((t) => t.clip.id === s.clip.id)).map(({ clip, track }) => ({
    clip: clone(clip), was: clip.start, titles: once(titlesOver(ctx, clip)).map((t) => clone(t.clip)),
    sounds: once(heardWith(clip)).map((s) => ({ clip: clone(s.clip), role: s.track.role })), inRow: track.id === main?.id,
  }));
  for (const track of seq.tracks) for (const { id } of moved.flatMap((m) => m.titles)) removeClip(track, id);
  const gone = moved.flatMap(({ clip, sounds }) => [clip.id, ...sounds.map((s) => s.clip.id)]);
  // The row closes where one of its shots was taken out.
  if (moved.some((m) => m.inRow)) invoke(ctx, deleteClips, { clipIds: gone, ripple: 'all', alone: true });
  else for (const track of seq.tracks) for (const id of gone) removeClip(track, id);
  if (base.clip.duration !== length && !goesOn) {
    const missing = length - base.clip.duration;
    const tail = Math.min(missing, handles(base.clip, assets[base.clip.assetId ?? ''], fps).tail);
    const link = base.clip.linkId;
    // What shares the frame with it already may have more or less footage, and follows below.
    for (const { clip } of there) delete clip.linkId;
    invoke(ctx, trimClip, { clipId: base.clip.id, startBy: -ctx.seconds(missing - tail), endBy: ctx.seconds(tail), ripple: base.track.id === main?.id ? 'all' : 'none' });
    for (const { clip } of there) if (link) clip.linkId = link;
  }
  // Everything goes to its place in the shorter row before something is put beside it.
  settleMain(ctx, seq, original(seq));
  for (const { clip } of there) putBeside(ctx, base, findClip(seq, clip.id)!);

  const { start } = base.clip;
  const last = goesOn ? length : base.clip.duration;
  const cut = moved.filter(({ clip }) => talkers.some((t) => t.clip.id === clip.id) && clip.duration > last);
  if (cut.length) ctx.note(`${cut.map(({ clip }) => `"${clip.name}"`).join(' and ')} ${cut.length > 1 ? 'are' : 'is'} cut to ${ctx.seconds(last)}s, as long as "${base.clip.name}".`);
  if (goesOn) ctx.note(`"${base.clip.name}" goes on alone after that.`);
  for (const { clip, sounds, titles, was } of moved) {
    const by = start - was - lastFor(ctx, clip, last);
    for (const key of ['transitionIn', 'transitionOut'] as const) delete clip[key];
    for (const { clip: sound, role } of sounds) {
      sound.start += by;
      const room = handles(sound, assets[sound.assetId ?? ''], fps);
      trimHead(sound, Math.min(sound.duration - 1, Math.max(start - sound.start, -room.head)), fps);
      trimTail(sound, Math.max(1 - sound.duration, Math.min(start + last - clipEnd(sound), room.tail)), fps);
      putSound(ctx, sound, role);
    }
    clip.start = start;
    putAbove(ctx, base.track, clip);
    ctx.places.set(clip.id, start);
    for (const title of titles) {
      title.start = Math.min(Math.max(start, title.start + by), start + last - 1);
      trimTail(title, Math.min(0, start + last - clipEnd(title)), fps);
      putClip(ctx, title, { role: 'overlay', mode: 'place' });
      ctx.places.set(title.id, title.start);
    }
  }
  const later = moved.flatMap(({ clip, titles }) => titles.map((t) => ({ id: t.id, over: clip.id })));
  const own = later.length ? titlesOver(ctx, base.clip).filter((t) => !later.some((l) => l.id === t.clip.id)).map((t) => ({ id: t.clip.id, over: base.clip.id })) : [];
  const speaker = talkers.includes(base) ? base : talkers[0];
  return { titles: [...own, ...later], ...(speaker && { speaker: speaker.clip.id }) };
}

/** Titles that each belonged to a shot of their own go into its part, or they would lie on each other. */
function seatTitles({ seq }: CommandContext, titles: readonly Title[], partOfShot: (clipId: string) => Area | undefined): void {
  if (new Set(titles.map((t) => t.over)).size < 2) return;
  for (const { id, over } of titles) {
    const [clip, part] = [findClip(seq, id)?.clip, partOfShot(over)];
    if (!clip || !part || clip.keyframes['transform.x'] || clip.keyframes['transform.y']) continue;
    const { x, y, scale } = clip.transform;
    Object.assign(clip.transform, { x: part.x + part.width * (0.5 + x) - 0.5, y: part.y + part.height * (0.5 + y) - 0.5, scale: scale * Math.min(1, part.width * 1.1) });
  }
}

/**
 * Lets only some of these shots be heard, and gives those that fell silent, and those that do not because nobody may change their track. What a recorder
 * took down is heard with every one of those it ran beside. When somebody has `asked` for it, such a track is in the way.
 */
function hear(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], heard: (clip: Clip) => boolean, asked = false): { silenced: Clip[]; left: Clip[] } {
  const { assets } = ctx.project;
  const sources = clips.map((shot) => {
    const sounds = heardThere(ctx, seq, shot);
    return { shot, own: sounds.length ? sounds : shot.kind === 'sequence' || assets[shot.assetId ?? '']?.hasAudio ? [findClip(seq, shot.id)!] : [] };
  });
  const on = new Set(sources.flatMap(({ shot, own }) => (heard(shot) ? own.map((s) => s.clip.id) : [])));
  const changes = sources.flatMap(({ shot, own }) => own.filter(({ clip }) => Boolean(clip.audio.muted) === on.has(clip.id)).map((at) => ({ shot, ...at })));
  if (asked) for (const { track } of changes) ctx.assertEditable(track);
  const falls = (may: boolean): Clip[] => [...new Set(changes.filter(({ clip, track }) => ctx.canEdit(track) === may && !on.has(clip.id)).map(({ shot }) => shot))];
  const done = { silenced: falls(true), left: falls(false) };
  for (const { clip, track } of changes) if (ctx.canEdit(track)) clip.audio.muted = !on.has(clip.id);
  return done;
}

/** The cameras that filmed these shots, in the order of the shots. None when one of them is not of the same event as the others. */
function camerasOf(ctx: CommandContext, shots: readonly Clip[]): Asset[] {
  const ids = [...new Set(shots.map((c) => (c.kind === 'video' ? c.assetId : undefined)))];
  return ids.every((id) => id && knownMatch(ctx.project, ids[0] ?? '', id)) ? ids.map((id) => ctx.asset(id!)) : [];
}

const told = (ctx: CommandContext, { look: { layout }, shots }: Shared) => ({
  layout, start: ctx.seconds(shots[0]!.clip.start), end: ctx.seconds(clipEnd(shots[0]!.clip)),
  parts: shots.map(({ clip }, i) => ({ clipId: clip.id, name: clip.name, part: partName({ layout }, shots.length, i, ctx.seq) })),
});

// ---------------------------------------------------------------------------------------------------------------------
// Taking them apart

/** Lets every shot fill the frame again. Of two that show the same moment of one recording the upper one goes. */
function takeApart(ctx: CommandContext, parts: readonly ClipLocation[], way: 'over' | 'row'): Clip[] {
  const { seq, project: { assets } } = ctx;
  const canvas = { width: seq.width, height: seq.height };
  const row = (at: ClipLocation): number => seq.tracks.findIndex((t) => t.id === at.track.id);
  const [below, ...above] = [...parts].sort((a, b) => row(a) - row(b)) as [ClipLocation, ...ClipLocation[]];
  const rest = above.filter((at) => {
    const twin = bothParts(seq, at);
    if (!twin.over || twin.over.clip.id !== at.clip.id) return true;
    dropOver(ctx, twin.base, twin.over);
    return false;
  });
  for (const { clip } of [below, ...rest]) {
    const size = pictureSize(ctx.project, clip)!;
    if (!standsAlone(clip, size, canvas)) fillFrame(clip, size, canvas);
  }
  for (const { clip } of rest) byItself(seq, clip, soundsOf(seq, assets, clip), ctx.newId);
  if (way === 'over' || !rest.length) {
    if (rest.length) ctx.note(`${rest.map(({ clip }) => `"${clip.name}"`).join(' and ')} ${rest.length > 1 ? 'lie' : 'lies'} over "${below.clip.name}" now and ${rest.length > 1 ? 'cover' : 'covers'} it.`);
    return [below.clip, ...rest.map((r) => r.clip)];
  }
  ctx.assertEditable(below.track);
  // Shots that lie over the story stay over it.
  const main = below.track.id === mainTrack(seq)?.id ? below.track : null;
  // The lowest one keeps its place, with everything that lies over it. The others follow in the order in which they were seen, from the top or the left.
  let at = clipEnd(below.clip);
  const shots = [below.clip];
  for (const { clip } of parts.filter((p) => rest.some((r) => r.clip.id === p.clip.id))) {
    const [place, sounds] = [findClip(seq, clip.id)!, soundsOf(seq, assets, clip)];
    const [shot, own] = [clone(place.clip), sounds.map((s) => ({ clip: clone(s.clip), role: s.track.role }))];
    for (const track of seq.tracks) for (const id of [shot.id, ...own.map((s) => s.clip.id)]) removeClip(track, id);
    if (main) {
      ctx.along.add(seq.id);
      makeRoom(ctx, [main], at, shot.duration);
    }
    for (const { clip: sound, role } of own) {
      sound.start += at - shot.start;
      putSound(ctx, sound, role);
    }
    shot.start = at;
    if (main) insertClip(main, shot);
    else putClip(ctx, shot, { track: below.track, mode: 'place' });
    shots.push(shot);
    // Whoever talks in it was only silent so that the others could be heard.
    if ((said(ctx, shot) ?? 0) > TALK) hear(ctx, seq, [shot], () => true);
    at += shot.duration;
  }
  return shots;
}

// ---------------------------------------------------------------------------------------------------------------------

const part = z.number().min(0).max(1);

/** Whether every one of these is there together with another one for more than a moment. */
function overlapping(ctx: CommandContext, clips: readonly Clip[]): boolean {
  const both = (a: Clip, b: Clip): number => Math.min(clipEnd(a), clipEnd(b)) - Math.max(a.start, b.start);
  return clips.every((a) => clips.some((b) => a !== b && both(a, b) >= Math.min(ctx.frames(TOGETHER), MOSTLY * Math.min(a.duration, b.duration))));
}

export const splitScreenCommands = [
  command({
    name: 'split_screen', title: 'Split screen', group: 'clip',
    description: `Shows 2 to ${MOST_AT_ONCE} shots at once. stack: above each other. columns: beside each other. grid: three or four in a grid. corner: the others small in a corner of the first. The order of clipIds is the order of the parts, from the top or the left, and for corner the large one first. Shots that lie over each other in time share the frame for as long as several of them are there, so a long shot of somebody talking can be passed with all the cutaways over it. Shots that follow each other are brought to the same moment, as long as somebody talks in one of them, and only that one is heard. For shots that share the frame already one id is enough; what is not named stays as it is, and other ids or another order change who is where. Whoever fills the frame in a recording of two people is chosen with auto_reframe, and a screen with its camera with camera_and_screen.`,
    input: z.object({
      clipIds: z.array(z.string()).min(1).max(60),
      layout: z.enum([...SPLIT_LAYOUTS, 'over', 'row']).optional().describe('over and row take them apart: every shot fills the frame again, lying over the first one, or following each other on the main track. Omit for what fits the frame.'),
      share: z.number().min(0.15).max(0.85).optional().describe('How much of the frame the first one gets, e.g. 0.6. In a corner: how large the small ones are, measured by the shorter side of the frame.'),
      line: z.number().min(0).max(80).optional().describe('Width of the line between them, or of the border around a small one, in reference pixels. 0 for none.'),
      color: hex.optional().describe('Colour of that line.'),
      around: z.boolean().optional().describe('The line runs along the edges of the frame as well.'),
      round: z.number().min(0).max(300).optional().describe('Corner radius in reference pixels.'),
      corner: z.enum(SPLIT_CORNERS).optional(),
      shape: z.enum(['own', 'square', 'circle']).optional().describe('What small ones are cut to.'),
      heard: z.array(z.string()).max(60).optional().describe('Ids of those that are heard. The others are silent.'),
      focus: z.array(z.object({ clipId: z.string(), x: part, y: part, zoom: z.number().min(1).max(8).default(1) })).max(60).optional()
        .describe('What to show of a shot: the spot that matters, as fractions of its picture from the top left, and how much closer than it has to be. Omit for faces, what moves, or the middle.'),
    }),
    run(ctx, { clipIds, layout, heard, focus, ...asked }) {
      const { seq, project } = ctx;
      const canvas = { width: seq.width, height: seq.height };
      const named = [...new Set(clipIds)].map((id) => ctx.clip(id));
      // Whoever shares the frame with one of them stays in it.
      const all = [...new Set([...named, ...named.flatMap((at) => seenWith(seq, at.clip))].map((at) => at.clip.id))].map((id) => ctx.clip(id));
      for (const { clip } of all) {
        if (!canShare(clip)) throw new CommandError(`"${clip.name}" cannot share the frame.`, clip.surface || clip.inside || clip.front ? 'It lies on something in another picture.' : 'Choose videos, pictures or other timelines.');
        if (!pictureSize(project, clip)) throw new CommandError(`The size of "${clip.name}" is not known yet.`, 'Wait until it has been read, or has been made.');
      }
      const before = splitOf(project, seq, all[0]!.clip.id);
      const known = before && all.every((at) => before.parts.some((p) => p.clip.id === at.clip.id)) ? before : null;
      const together = known ?? (all.length > 1 && seenWith(seq, all[0]!.clip).length === all.length ? { look: null, parts: all } : null);
      if (layout === 'over' || layout === 'row') {
        if (!together) throw new CommandError(`"${all[0]!.clip.name}" does not share the frame with another shot.`, 'There is nothing to take apart.');
        if (layout === 'row' && showOneMoment(project, together.parts.map((p) => p.clip))) throw new CommandError('These show the same moment, so one after the other would say everything twice.', 'show_camera shows only one of them, for all of it or for a part.');
        const settle = holdWords(project, seq);
        const clips = takeApart(ctx, together.parts, layout);
        settle();
        seatCaptions(project, seq);
        return { clips: clips.map((clip) => ctx.describe(clip.id)) };
      }
      if (all.length < 2) throw new CommandError('It takes two shots to share the frame.', 'Name the others as well.');

      const wanted = Object.fromEntries(Object.entries({ ...asked, layout }).filter(([, value]) => value !== undefined)) as Partial<SplitLook>;
      const order = known && clipIds.length === 1 ? known.parts : all;
      const others = new Map(all.map((at) => [at.clip.id, splitOf(project, seq, at.clip.id)]));
      const rows: Row[] = order.map(({ clip }) => {
        const [size, split] = [pictureSize(project, clip)!, others.get(clip.id)];
        const spot = focus?.find((f) => f.clipId === clip.id);
        const now = split ? { aim: aimOf(clip, size, canvas), area: partOf(clip, size, canvas), small: split.look?.layout === 'corner' && split.look.shape === 'own' && split.parts[0]!.clip.id !== clip.id } : null;
        if (!spot && !now) return { pieces: [clip.id] };
        return { pieces: [clip.id], was: { ...(now ?? { area: { x: 0, y: 0, width: 1, height: 1 }, small: false }), aim: spot ?? now!.aim } };
      });
      const stray = [...(heard ?? []), ...(focus ?? []).map((f) => f.clipId)].find((id) => !all.some((at) => at.clip.id === id));
      if (stray) throw new CommandError(`"${stray}" is not one of these shots.`, `They are ${all.map((at) => `${at.clip.id} (${at.clip.name})`).join(', ')}.`);

      const follow = !together && !overlapping(ctx, all.map((at) => at.clip));
      const cameras = follow ? camerasOf(ctx, order.map((at) => at.clip)) : [];
      if (cameras.length > 1) {
        const [of, order] = [(id: string) => ctx.clip(id).clip.assetId!, cameras.map((c) => c.id)];
        const on = heard && new Set(heard.map(of));
        const { splits, missing, middle } = showBeside(ctx, framesOf(ctx, all.map((at) => at.clip.id)), cameras, {
          order, wanted, spots: new Map((focus ?? []).map((f) => [of(f.clipId), f])), hear: on && ((clips) => void hear(ctx, seq, clips, (clip) => on.has(clip.assetId!), true)),
        });
        sayMissing(ctx, missing);
        lookFor(ctx, middle);
        return { splits: splits.map((split) => told(ctx, split)), ...(middle.length ? { inTheMiddle: middle } : {}) };
      }
      if (cameras[0] && ranWith(project, cameras[0].id).some((r) => r.assetId !== cameras[0]!.id && project.assets[r.assetId]?.kind === 'video')) {
        throw new CommandError(`All of these show "${cameras[0].name}".`, 'One camera cannot show two moments of a talk at once. show_camera with beside shows another one next to it.');
      }
      const settle = holdWords(project, seq);
      if (follow && all.length > MOST_AT_ONCE) throw new CommandError(`${all.length} shots cannot be shown at once.`, `Up to ${MOST_AT_ONCE} are large enough to look at.`);
      const { titles, speaker } = follow ? bringTogether(ctx, order.map((at) => at.clip.id)) : { titles: [], speaker: undefined };
      const like = known?.look ? known : [...others.values()].find((s) => s?.look);
      const done = shareFrame(ctx, seq, rows, (count) => changedSplit(like?.look ?? null, like?.parts.length ?? count, count, canvas, wanted));

      const nameOf = new Map(rows.map((row, i) => [row, order[i]!.clip.id]));
      const shown = done.flatMap((d) => d.shots);
      const audible = heard ?? (speaker ? [speaker] : null);
      const { silenced, left } = audible ? hear(ctx, seq, shown.map((s) => s.clip), (clip) => audible.includes(nameOf.get(shown.find((s) => s.clip === clip)!.row)!), !!heard) : { silenced: [], left: [] };
      if (left.length) ctx.note(`"${left[0]!.name}" is still heard as well, because its sound lies on a track that nobody may change.`);
      else if (speaker && !heard && silenced.length) ctx.note(`Only "${shown.find((s) => nameOf.get(s.row) === speaker)!.clip.name}" is heard.`);
      seatTitles(ctx, titles, (id) => {
        const clip = shown.find((s) => nameOf.get(s.row) === id)?.clip;
        return clip && partOf(clip, pictureSize(project, clip)!, canvas);
      });
      settle();
      seatCaptions(project, seq);
      return { splits: done.map((split) => told(ctx, split)) };
    },
  }),
];
