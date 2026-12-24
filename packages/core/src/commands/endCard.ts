/** One end card for many videos: the card of one goes into the others, fitted to the frame, the captions and the voice of each. */
import { z } from 'zod';
import { unstarred } from '../accents';
import { cardTexts, changeCard, rewriteCard } from '../cards';
import { mainTrack } from '../closed';
import { COVERS_MORE, standsBadly } from '../clearPlace';
import { isGraphic } from '../covers';
import { creditLines } from '../credits';
import { endCardClips, endCardFiles, endCardOf, endCardPlace, musicShort, type EndCard } from '../endCard';
import { fieldKey, fieldsOf } from '../fill';
import { noticed, RINGS_OUT } from '../musicFit';
import { textsOn } from '../readyScenes';
import { arrangedShots, isButton, shotAt } from '../stage';
import { isLogo } from '../standing';
import { exactFps } from '../time';
import { clipEnd, handles, isFree, sortTrack, trimHead, trimTail } from '../timeline';
import { timelineWords } from '../transcripts';
import type { Clip, Edition, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { hasVersions, originalShape } from '../versions';
import { CommandError, inSteps, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { endMusic, heardVoices, lastUnder, storyEnd, voiceEnd } from './ending';
import { fillSequence } from './fill';
import { keepOff } from './graphics';
import { musicCommands } from './music';
import { named } from './pile';
import { bringScenes, rewriteScene } from './readyScenes';
import { refit } from './reshape';
import { dropScenes } from './scenes';
import { inkTitles, seat } from './stage';
import { conformFps, copySequence } from './structure';

const replaceMedia = named(editCommands, 'replace_media');
const fitMusic = named(musicCommands, 'fit_music');

/** Two ends that are no further apart are one. Frames. */
const SAME = 2;
/** The card stays this long after the last word that is said over it. Seconds. */
const AFTER_VOICE = 0.4;

const clipsOf = ({ tracks }: Pick<Sequence, 'tracks'>): Clip[] => tracks.flatMap((t) => t.clips);

/** The card on a timeline of its own, as it looks in the frame of `to` and at the time it has there. */
function cardFor(ctx: CommandContext, from: Sequence, card: EndCard, to: Sequence, seam: number): Sequence {
  const own = new Set(endCardClips(card).map((c) => c.id));
  const tracks = from.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => own.has(c.id)) })).filter((t) => t.clips.length);
  const { placement: _place, runsAs: _kind, variant: _tag, row: _row, posts: _posts, ...copy } = copySequence({ ...from, tracks, markers: [], inPoint: card.seam, outPoint: null }, ctx.newId, ctx.now);
  const part: Sequence = copy;
  conformFps(part, to.fps);
  const by = seam - part.inPoint!;
  for (const track of part.tracks) {
    for (const clip of track.clips) {
      clip.start += by;
      clip.origin = ctx.actor;
      if (clip.start < 0 && clipEnd(clip) > 0) trimHead(clip, -clip.start, part.fps);
    }
    track.clips = track.clips.filter((c) => c.start >= 0);
  }
  const { width, height, placement, runsAs, variant } = to;
  Object.assign(part, { width, height }, placement && { placement }, runsAs && { runsAs }, variant && { variant });
  // The captions there are what its words have to stay clear of.
  const captions = to.tracks.find((t) => t.captionStyle && t.clips.length);
  if (captions) part.tracks.push(clone(captions));
  const clips = clipsOf(part).filter((c) => !c.caption);
  bringScenes(ctx, part, clips, from);
  refit(ctx, part, clips, from, true);
  if (captions) part.tracks.pop();
  return part;
}

// ---------------------------------------------------------------------------------------------------------------------
// What is written on it

const ADDRESS = /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/;

interface Line {
  text: string;
  what: 'button' | 'address' | 'words';
  /** Of a title by itself. */
  clip: Clip | null;
}

/** Everything that is written on these clips, from the top. */
function linesOn(project: Project, clips: readonly Clip[]): Line[] {
  return clips.toSorted((a, b) => a.transform.y - b.transform.y).flatMap((clip): Line[] => {
    if (clip.text) return [{ text: clip.text.text, what: isButton(clip) ? 'button' : ADDRESS.test(unstarred(clip.text.text).trim()) ? 'address' : 'words', clip }];
    return (clip.card ? cardTexts(clip.card) : textsOn(project, clip).map((t) => t.text)).map((text) => ({ text, what: 'words', clip: null }));
  });
}

/** Which text of theirs goes where one of mine is: the same words, then the button and the address, then one line after the other. */
function counterparts(mine: readonly Line[], theirs: readonly Line[]): { given: Map<string, Line>; left: Line[] } {
  const given = new Map<string, Line>();
  const left = [...theirs];
  const pair = (lines: readonly Line[], fits: (line: Line, other: Line) => boolean) => {
    for (const line of lines) {
      const at = given.has(line.text) ? -1 : left.findIndex((other) => fits(line, other));
      if (at >= 0) given.set(line.text, left.splice(at, 1)[0]!);
    }
  };
  pair(mine, (line, other) => line.text === other.text);
  pair(mine, (line, other) => line.what === other.what);
  return { given, left };
}

const named60 = (text: string): string => unstarred(text).replace(/\s+/g, ' ').trim().slice(0, 60);

function writeOn(clip: Clip, text: string, pattern?: string): void {
  const { pattern: _mine, ...own } = clip.text!;
  Object.assign(clip, { name: named60(text) || clip.name, text: { ...own, text, ...(pattern ? { pattern } : {}) } });
}

/**
 * Puts what `old` says on the card. A line of the card that has no counterpart there goes, and one that has none on the card stays as it looks. Whether that
 * is anything else than what the card says.
 */
function keepWords(ctx: CommandContext, part: Sequence, card: EndCard, old: EndCard): boolean {
  const theirs = linesOn(ctx.project, old.parts.map((p) => p.clip));
  const mine = linesOn(ctx.project, card.parts.map((p) => p.clip));
  const { given, left } = counterparts(mine, theirs);
  const words = (text: string) => given.get(text)?.text ?? '';
  for (const track of part.tracks) {
    track.clips = track.clips.filter((clip) => {
      if (clip.text) {
        const line = given.get(clip.text.text);
        if (line) writeOn(clip, line.text, line.clip?.text?.pattern);
        return !!line;
      }
      if (clip.card && cardTexts(clip.card).length) {
        changeCard(clip, (c) => rewriteCard(c, words));
        return cardTexts(clip.card).length > 0;
      }
      return !textsOn(ctx.project, clip).length || rewriteScene(ctx, clip, words);
    });
  }
  const until = Math.max(...clipsOf(part).map(clipEnd));
  for (const { text, clip } of left) {
    if (!clip || clip.start >= until) {
      ctx.note(`"${named60(text)}" has no place on this card.`);
      continue;
    }
    const stays = { ...clone(clip), id: ctx.clipId() };
    if (clipEnd(clip) >= old.end - SAME || clipEnd(clip) > until) moveEnd(ctx, stays, until);
    part.tracks.push(ctx.newTrack('video', { role: 'overlay', clips: [stays] }));
  }
  return left.length > 0 || mine.some(({ text }) => words(text) !== text);
}

interface Value {
  field: string;
  value: string;
}

/** A text says what a row of a table put there. With the names of the columns in it again, it can be filled with another row. */
const asPattern = (text: string, values: readonly Value[]): string =>
  values.toSorted((a, b) => b.value.length - a.value.length)
    .reduce((all, { field, value }) => all.replace(new RegExp(`(?<![\\p{L}\\p{N}{])${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}}])`, 'gu'), () => `{${field}}`), text);

const valuesOf = ({ row = {} }: Sequence): Value[] => Object.entries(row).map(([field, value]) => ({ field, value: value.trim() })).filter(({ value }) => value);

/** What a row of a table put into `to` is on this card as well. */
function fillCard(ctx: CommandContext, part: Sequence, from: Sequence, to: Sequence, old: EndCard | null): void {
  const { sequences } = ctx.project;
  const said = old ? linesOn(ctx.project, old.parts.map((p) => p.clip)).map((l) => l.text).join('\n') : '';
  const theirs = new Map(valuesOf(to).map(({ field, value }) => [fieldKey(field), value]));
  // A mere number can stand there for something else, unless their card shows its own as well.
  const values = valuesOf(from).filter(({ field, value }) => {
    const other = theirs.get(fieldKey(field));
    return other !== undefined && other !== value && (/[^\d\s.,]/.test(value) || said.includes(other));
  });
  sequences[part.id] = part;
  for (const clip of clipsOf(part)) {
    if (clip.text) clip.text = { ...clip.text, text: clip.text.pattern ?? asPattern(clip.text.text, values) };
    else if (clip.card) changeCard(clip, (card) => rewriteCard(card, (text) => asPattern(text, values)));
    else if (clip.sequenceId) rewriteScene(ctx, clip, (text) => asPattern(text, values));
  }
  for (const gap of fillSequence(ctx, part, to.row!)) ctx.note(`It ${gap}.`);
  delete sequences[part.id];
}

/** `to` is what a table fills in. The columns that are on its card stay on it, where the values of one that was filled stand on mine. */
function keepColumns(ctx: CommandContext, part: Sequence, from: Sequence, to: Sequence, old: EndCard): void {
  const columns = (parts: readonly Clip[]) => new Map(fieldsOf({ ...to, name: '', posts: {}, tracks: [{ ...to.tracks[0]!, clips: [...parts] }] }, ctx.project).map((f) => [fieldKey(f.name), f]));
  const wanted = columns(old.parts.map((p) => p.clip));
  if (!wanted.size) return;
  const values = valuesOf(from).filter(({ field }) => wanted.get(fieldKey(field))?.kind === 'text');
  for (const clip of clipsOf(part)) {
    if (clip.text && !clip.text.pattern) {
      const pattern = asPattern(clip.text.text, values);
      if (pattern !== clip.text.text) clip.text = { ...clip.text, pattern };
    } else if (clip.card) changeCard(clip, (card) => rewriteCard(card, (text) => asPattern(text, values)));
    else if (clip.sequenceId) rewriteScene(ctx, clip, (text) => asPattern(text, values));
  }
  const there = columns(clipsOf(part));
  const lost = [...wanted].flatMap(([key, { name }]) => (there.has(key) ? [] : [`{${name}}`]));
  if (lost.length) ctx.note(`Its end card had a place for ${lost.join(' and ')}, which a table fills in. This one has none.`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Into the timeline

function moveEnd(ctx: CommandContext, clip: Clip, end: number): void {
  const { tail } = handles(clip, ctx.project.assets[clip.assetId ?? ''], ctx.fps);
  trimTail(clip, Math.max(1 - clip.duration, Math.min(end - clipEnd(clip), tail)), ctx.fps);
}

/** Ends what is seen and heard on a track with the video, unless somebody speaks there. The line that names who made the music comes earlier for it. */
function stopAt(ctx: CommandContext, track: Track, end: number, isVoice: (track: Track, clip: Clip) => boolean): void {
  const isCredit = creditLines(ctx.project);
  const gone = new Set<string>();
  for (const [i, clip] of [...track.clips].entries()) {
    if (clipEnd(clip) <= end || isVoice(track, clip)) continue;
    if (isCredit(clip)) {
      clip.start = Math.max(i ? clipEnd(track.clips[i - 1]!) : 0, Math.min(clip.start, end - clip.duration));
      ctx.places.set(clip.id, clip.start);
    }
    if (clip.start >= end) gone.add(clip.id);
    else moveEnd(ctx, clip, end);
  }
  if (gone.size) track.clips = track.clips.filter((c) => !gone.has(c.id));
}

/** Each layer of the card goes above the one before. What lies over the whole video, such as a bar or a logo in the corner, and who made the music stay above. */
function layUp(ctx: CommandContext, to: Sequence, layers: readonly Track[], seam: number): void {
  const clips = layers.flatMap((t) => t.clips);
  if (!clips.length) return;
  const [start, end] = [Math.min(...clips.map((c) => c.start)), Math.max(...clips.map(clipEnd))];
  const pictures = () => to.tracks.map((track, i) => ({ track, i })).filter(({ track }) => track.kind === 'video');
  // Footage on another track is a part of the film, and lies below the card.
  const names = creditLines(ctx.project);
  const lasts = (c: Clip) => names(c) || (c.start < start - exactFps(ctx.fps) / 2 && clipEnd(c) >= seam && (c.kind === 'adjustment' || isLogo(c, ctx.project) || isGraphic(ctx.project, c)));
  const there = pictures().flatMap(({ track, i }) => (track.role === 'captions' ? [] : track.clips.filter((c) => c.start < end && clipEnd(c) > start).map((clip) => ({ i, lasts: track.role !== 'main' && lasts(clip) }))));
  let row = Math.max(to.tracks.findIndex((t) => t.role === 'main'), ...there.filter((t) => !t.lasts).map((t) => t.i));
  const captions = to.tracks.findIndex((t) => t.role === 'captions');
  let top = Math.min(...there.filter((t) => t.lasts && t.i > row).map((t) => t.i), captions > row ? captions : Infinity, 1 + Math.max(...pictures().map((p) => p.i)));
  for (const layer of layers) {
    const fits = (t: Track) => t.kind === 'video' && !t.hidden && (t.role === 'overlay' || t.role === layer.role) && ctx.canEdit(t) && layer.clips.every((c) => isFree(t, c.start, clipEnd(c)));
    const free = to.tracks.findIndex((t, i) => i > row && i < top && fits(t));
    if (free < 0) {
      to.tracks.splice(row + 1, 0, ctx.newTrack('video', { role: 'overlay' }));
      top++;
    }
    row = free < 0 ? row + 1 : free;
    to.tracks[row]!.clips.push(...layer.clips);
    sortTrack(to.tracks[row]!);
  }
}

function putSounds(ctx: CommandContext, to: Sequence, tracks: readonly Track[]): void {
  for (const { role = 'sfx', clips } of tracks) {
    let home = to.tracks.find((t) => t.kind === 'audio' && t.role === role && ctx.canEdit(t) && clips.every((c) => isFree(t, c.start, clipEnd(c))));
    if (!home) to.tracks.push((home = ctx.newTrack('audio', { role })));
    home.clips.push(...clips);
    sortTrack(home);
  }
}

/** Their film or photo where one of mine is on the card. The logo is the same on all of them. Whether there was another one. */
function keepPictures(ctx: CommandContext, mine: readonly Clip[], theirs: readonly Clip[]): boolean {
  const pictures = (clips: readonly Clip[]) => clips.filter((c) => (c.kind === 'image' || c.kind === 'video') && !isLogo(c, ctx.project));
  const others = pictures(theirs);
  const pairs = pictures(mine).flatMap((clip, i) => (others[i] && (others[i].assetId !== clip.assetId || others[i].sourceIn !== clip.sourceIn) ? [{ clip, other: others[i] }] : []));
  for (const { clip, other } of pairs) {
    invoke(ctx, replaceMedia, { clipIds: [clip.id], assetId: other.assetId!, from: other.kind === 'video' ? other.sourceIn : 0 });
    if (other.column) clip.column = other.column;
  }
  return pairs.length > 0;
}

/**
 * Music whose file is over before the card is plays a part of itself again. Where nobody hears that and it lasts, nothing needs to be said about it. Runs on
 * the open timeline, and tells whether anything was done.
 */
function playOn(ctx: CommandContext, card: Pick<EndCard, 'seam' | 'end'>): boolean {
  const last = musicShort(ctx.project, ctx.seq, card);
  if (!last || !ctx.canEdit(last.track)) return false;
  const said = ctx.notes.length;
  try {
    const { joins, endsAt } = invoke(ctx, fitMusic, { clipId: last.clip.id });
    if (joins.some((j) => noticed(j.likeness, j.wholeBars) === 'maybe')) return true;
    ctx.notes.length = said;
    const early = ctx.seconds(card.end) - endsAt;
    if (early > RINGS_OUT) ctx.note(`The music is still over ${early.toFixed(1)} seconds before the card is. No part of it could be played again without being noticed.`);
    return true;
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    ctx.note(error.message);
    return false;
  }
}

interface Given {
  from: Sequence;
  card: EndCard;
  /** The app has arranged what is on it. */
  asPut: boolean;
  old: EndCard | null;
  /** Their words and pictures stay. */
  own: boolean;
  music: 'leave' | 'fit';
}

/** Runs on the timeline that gets the card. Whether that is another one now than mine, because something of its own stayed on it. */
function giveCard(ctx: CommandContext, { from, card, asPut, old, own, music }: Given): boolean {
  const { project, seq: to } = ctx;
  const [rate, before] = [exactFps(ctx.fps), storyEnd(to)];
  const theirs = old ? endCardClips(old) : [];
  const [gone, nested] = [new Set(theirs.map((c) => c.id)), theirs.map((c) => c.sequenceId)];
  const lost = timelineWords(project, to, ctx.transcripts).filter((w) => gone.has(w.clipId)).map((w) => w.text.trim());
  // Its beginning and its end say best what it was.
  if (lost.length) ctx.note(`What was said there goes too: "${(lost.length > 16 ? [...lost.slice(0, 7), '…', ...lost.slice(-6)] : lost).join(' ')}"`);
  // A title that was there before the rest of the card may have been one of the film.
  const others = theirs.filter((c) => c.kind !== 'text' && c.kind !== 'audio');
  const early = others.length ? theirs.filter((c) => c.text && c.start < Math.min(...others.map((o) => o.start)) - SAME) : [];
  if (early.length) ctx.note(`${early.map((c) => `"${unstarred(c.text!.text).replace(/\s+/g, ' ')}"`).join(' and ')} went on into the old card, and ${early.length > 1 ? 'are' : 'is'} gone with it.`);
  for (const track of to.tracks) if (track.clips.some((c) => gone.has(c.id))) track.clips = track.clips.filter((c) => !gone.has(c.id));
  const main = mainTrack(to)!;
  const seam = clipEnd(main.clips.at(-1)!);
  // What is said and written over the old card stays where it is, and so does all else. Captions stay on their words, which may have gone.
  for (const track of to.tracks) if (track !== main) for (const clip of track.clips) if (!clip.caption?.words.some((w) => w.ref)) ctx.places.set(clip.id, clip.start);

  const part = cardFor(ctx, from, card, to, seam);
  let other = false;
  if (own && old) other = keepWords(ctx, part, card, old);
  else if (to.row) fillCard(ctx, part, from, to, old);
  else if (old) keepColumns(ctx, part, from, to, old);
  const [layers, sounds] = [part.tracks.filter((t) => t.kind === 'video' && t.clips.length), part.tracks.filter((t) => t.kind === 'audio' && t.clips.length)];

  // As long as mine, and in any case until the voice has ended.
  const shown = Math.max(seam, ...layers.flatMap((t) => t.clips.map(clipEnd)));
  const voice = voiceEnd(project, to);
  const end = shown > seam && voice > seam ? Math.max(shown, voice + Math.round(AFTER_VOICE * rate)) : shown;
  for (const { clips } of layers) if (clipEnd(clips.at(-1)!) >= shown - SAME) moveEnd(ctx, clips.at(-1)!, end);
  // What went on until the old end does so until the new one, and a bar that shows how much is left always does. Behind the new one there is nothing.
  const was = old?.end ?? seam;
  for (const track of to.tracks) {
    if (track === main || track.captionStyle || lastUnder(track) || !ctx.canEdit(track)) continue;
    stopAt(ctx, track, end, heardVoices(project, to));
    const last = track.kind === 'video' ? track.clips.at(-1) : undefined;
    if (last && Math.abs(clipEnd(last) - was) <= SAME && (was > seam || last.shape?.shape === 'progress')) moveEnd(ctx, last, end);
  }

  const ground = layers.filter((t) => t.role === 'main').flatMap((t) => t.clips);
  main.clips.push(...ground);
  layUp(ctx, to, layers.filter((t) => t.role !== 'main'), seam);
  putSounds(ctx, to, sounds);
  if (own && old) other = keepPictures(ctx, layers.flatMap((t) => t.clips), [...old.ground, ...old.parts.map((p) => p.clip)]) || other;
  if (asPut) {
    const shot = shotAt(project, to, Math.min(end - 1, Math.floor((seam + end) / 2)));
    if (shot) seat(project, to, shot);
  }
  const names = creditLines(project);
  const credits = to.tracks.flatMap((t) => (ctx.canEdit(t) ? t.clips.filter((c) => clipEnd(c) > seam && names(c)) : []));
  for (const clip of credits) if (standsBadly(project, to, [clip]) > COVERS_MORE) keepOff(ctx, clip);
  inkTitles(ctx, new Set(credits.map((c) => c.id)));
  // Also music that ended with the picture, under a voice that went on, or that was over a little before the old card and would play on behind this one.
  const said = ctx.notes.length;
  endMusic(ctx, Math.min(before, was, end));
  if (music === 'fit') {
    ctx.notes.length = said;
    playOn(ctx, { seam, end });
  }
  if (to.inPoint !== null && to.inPoint >= end) to.inPoint = null;
  if (to.outPoint !== null && to.outPoint > end) to.outPoint = null;
  // What was said about the old card is about this one now.
  const lowest = ground[0] ?? layers[0]?.clips[0];
  if (old && lowest) for (const clip of [...old.ground, ...old.parts.map((p) => p.clip)]) ctx.became.set(clip.id, [lowest.id]);
  // Next time nothing of the film is taken for a part of the card that lies over it.
  const mine = new Set([...layers, ...sounds].flatMap((t) => t.clips.map((c) => c.id)));
  const seen = endCardOf(project, to, { transcripts: ctx.transcripts, like: endCardFiles(card) });
  for (const clip of seen ? endCardClips(seen) : []) if (!mine.has(clip.id)) clip.ofFilm = true;
  dropScenes(ctx, nested);
  return other;
}

/** What it is known by that this video has this card. Nothing was noted yet when it is as it was when the first copy was made. */
function numbered({ card: _old, ...edition }: Edition = {}, number: number | undefined): Edition {
  return { ...edition, ...(number === undefined ? {} : { card: number }) };
}

/** Notes on a video that it has the card that is known by this number. `holders` are all that have it in the end. */
function noteCard(ctx: CommandContext, to: Sequence, number: number | undefined, holders: ReadonlySet<string>): void {
  const original = to.madeFrom ?? originalShape(ctx.project, to)?.id;
  if (to.built?.took && original !== undefined && holders.has(original)) to.built.took = numbered(to.built.took, number);
  if (to.edition || hasVersions(Object.values(ctx.project.sequences), to)) to.edition = numbered(to.edition, number);
}

/** The same note about many videos, as one. */
function gathered(told: readonly { name: string; note: string }[]): string[] {
  return [...new Set(told.map(({ note }) => note))].map((note) => {
    const [first, second, ...others] = [...new Set(told.filter((t) => t.note === note).map(({ name }) => `"${name}"`))];
    return `${first}${second ? (others.length ? `, ${second} and ${others.length} more` : ` and ${second}`) : ''}: ${note}`;
  });
}

export const endCardCommands = [
  inSteps({
    name: 'share_end_card', title: 'Same end card', group: 'sequence',
    description: 'Puts the end card (outro) of one video into others: logo, offer, button, address and how long it stays. Use it after changing the end card once, for example a larger logo or one second longer, when all videos, ads or versions should have it. It takes the place of the end card there, or comes after the last shot, and is fitted to the shape, the captions and the voice.',
    input: z.object({
      from: z.string().optional().describe('The one whose end card is right. Left out: the open sequence.'),
      to: z.array(z.string()).min(1).max(200).describe('Sequences that get it. Those that have to stay as they are come back in `left`, with the reason.'),
      words: z.enum(['mine', 'own']).default('mine').describe('"own": only how it looks. The words and pictures on each card there stay, as they always do in another language.'),
      instead: z.array(z.string()).max(200).default([]).describe('Those of them in which it takes the place of the last shot although that does not look like an end card.'),
      music: z.enum(['leave', 'fit']).default('leave').describe('fit: music whose file is over before a longer card is plays a part of itself again, on the beat, see fit_music. Run analyze_media with "repeats" on it first.'),
    }),
    steps(step, input) {
      const open = step.project.activeSequenceId;
      const from = step.project.sequences[input.from ?? open];
      if (!from) throw new CommandError(`There is no sequence "${input.from}".`);
      const told: { name: string; note: string }[] = [];
      const tell = <T>(id: string, edit: () => T): T => {
        const before = step.notes.length;
        const output = edit();
        told.push(...step.notes.splice(before).map((note) => ({ name: step.project.sequences[id]!.name, note })));
        return output;
      };
      const card = endCardOf(step.project, from, step) ?? endCardOf(step.project, from, { ...step, whatever: true });
      if (!card) throw new CommandError(`"${from.name}" has no shots yet.`, 'Give this one an end card first.');
      const lying = new Set(endCardClips(card).map((c) => c.id));
      const asPut = arrangedShots(step.project, from).some((s) => s.asPut && lying.has(s.shot.ground.id));
      const holders = new Set([from.id, ...input.to]);
      // Nobody notes on a video without versions when its card has changed.
      let number = from.edition?.card ?? (hasVersions(Object.values(step.project.sequences), from) ? undefined : step.now);
      // Its own music may not have reached the end of a longer card either.
      if (input.music === 'fit') tell(from.id, () => step.edit((ctx) => {
        ctx.project.activeSequenceId = from.id;
        if (!playOn(ctx, card)) return;
        number = step.now;
        noteCard(ctx, ctx.seq, number, new Set());
        ctx.copied.add(from.id);
      }));
      const done: { sequenceId: string; name: string; replaced: boolean; seconds: number }[] = [];
      const left: { sequenceId: string; name: string; reason: string }[] = [];
      for (const id of new Set(input.to)) {
        if (id === from.id) continue;
        done.push(...tell(id, () => step.edit((ctx) => {
          const { project, transcripts } = ctx;
          const to = ctx.sequence(id);
          const { old, why } = endCardPlace(project, from, card, to, { transcripts, canEdit: (track) => ctx.canEdit(track), instead: input.instead.includes(id) });
          if (why) {
            if (ctx.actor !== 'ai') throw new CommandError(`"${to.name}" has to stay as it is. ${why}`, 'Leave it out.');
            left.push({ sequenceId: id, name: to.name, reason: why });
            return [];
          }
          project.activeSequenceId = id;
          // A last shot that is no card has no words that would have to stay.
          const isCard = !input.instead.includes(id) || !!endCardOf(project, to, { transcripts, like: endCardFiles(card) });
          const other = giveCard(ctx, { from, card, asPut, old, own: (input.words === 'own' && isCard) || to.language !== from.language, music: input.music });
          // Its versions that get the card too have it from here, or would get it from there: no work of its own that could be lost.
          const original = to.madeFrom ?? originalShape(project, to)?.id;
          if (to.built && (original === undefined || holders.has(original))) to.built = { ...to.built, handed: to.built.handed ?? 'card' };
          if (!other) {
            noteCard(ctx, to, number, holders);
            // Everything else in it is as it was, unless a shot had to go for the card.
            if (!input.instead.includes(id)) ctx.copied.add(id);
          }
          return [{ sequenceId: id, name: to.name, replaced: !!old, seconds: ctx.seconds(storyEnd(ctx.seq)) }];
        })));
      }
      step.edit((ctx) => { ctx.project.activeSequenceId = open; });
      step.notes.push(...gathered(told));
      if (!done.length) throw new CommandError(left.length ? `No video got it. ${left.map((l) => `"${l.name}": ${l.reason}`).join(' ')}` : `"${from.name}" is the one the card comes from.`, left.length ? '' : 'Name the others in `to`.');
      return { from: from.id, done, ...(left.length ? { left } : {}) };
    },
  }),
];
