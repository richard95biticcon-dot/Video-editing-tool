/** The headline of a clip: what it says, its look, where it stands and how long it stays. New clips get theirs here as well. */
import { z } from 'zod';
import { sizeInRoom } from '../boxes';
import { makeClip } from '../defaults';
import { dressHeadline, HEADLINE_LOOKS, HEADLINE_SECONDS, headlineOf, headlineStyle, lettersOf } from '../headlines';
import { inkNew } from '../legible';
import { motionPreset } from '../motion';
import { areaFor, keepSafe } from '../safe';
import { near } from '../seams';
import type { SavedMotion } from '../shelf';
import { DEFAULT_TEXT_STYLE, mergeStyle } from '../textStyles';
import { exactFps, secondsToFrames } from '../time';
import { allClips, clipEnd, findClip, sequenceDuration } from '../timeline';
import { changedSettings, lookOf } from '../titleStyles';
import type { Clip, HeadlineLook, Project, Sequence } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { putClip } from './edit';
import { motions, textHeight } from './graphics';
import { motionIn, motionLoop, textStyle } from './schemas';
import { HOP, seatHeadline, standsAsPut } from './seam';

/** For the recipe of new clips, and for the headline of one that is there. */
export const headlineChange = z.object({
  look: z.enum(HEADLINE_LOOKS.map((l) => l.id) as [string, ...string[]]).describe(`A ready-made look in the colours and type of the brand kit. ${HEADLINE_LOOKS.map((l) => `${l.id}: ${l.use.toLowerCase()}`).join('; ')}.`),
  own: z.object({ width: z.number().min(0.05).max(1), style: textStyle, in: motionIn.nullable().optional(), out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional() }).describe('Letters of its own instead of a ready-made look, such as those of a saved title.'),
  size: z.number().min(16).max(260).nullable().describe('Pixels when the short side of the frame is 1080; long headlines are set smaller. null: as large as the look has it.'),
  y: z.number().min(-0.5).max(0.5).nullable().describe('Its middle as a fraction of the frame from the centre, down is positive. null: near the top, where the app finds room beside faces and hair.'),
  seconds: z.number().min(0.5).max(3600).nullable().describe(`How long it is shown from the start of the clip; ${HEADLINE_SECONDS} is usual. null: to the end of the clip.`),
}).partial();
export type HeadlineChange = z.output<typeof headlineChange>;

const kept = (motion: z.output<typeof motionIn> | null | undefined): SavedMotion | undefined =>
  (motion ? { id: motion.id, seconds: motion.seconds ?? motionPreset(motion.id)!.seconds, strength: motion.strength ?? 1 } : undefined);

/** Changes only what is named. Another look brings its own size, and null gives a size or a place back to the app. */
export function changeHeadline(ctx: CommandContext, was: HeadlineLook, { look, own, size, y, seconds }: HeadlineChange): HeadlineLook {
  const next = { ...was };
  if (look || own) for (const key of ['look', 'own', 'size'] as const) delete next[key];
  if (look) next.look = look;
  else if (own) {
    const [style, start, end, loop] = [mergeStyle(DEFAULT_TEXT_STYLE, own.style), kept(own.in), kept(own.out), kept(own.loop)];
    next.own = { width: own.width, style: { ...style, font: ctx.font(style.font) }, ...(start ? { in: start } : {}), ...(end ? { out: end } : {}), ...(loop ? { loop } : {}) };
  }
  for (const [key, value] of [['size', size], ['y', y]] as const) {
    if (value === null) delete next[key];
    else if (value !== undefined) next[key] = value;
  }
  if (seconds !== undefined) next.seconds = seconds;
  return next;
}

// ---------------------------------------------------------------------------------------------------------------------
// How long it is shown

const shotsOf = (seq: Sequence): Clip[] => seq.tracks.find((t) => t.role === 'main')?.clips.filter((c) => c.enabled && (c.kind === 'video' || c.kind === 'sequence')) ?? [];

/** The frame at which a headline leaves that stays to the end: with the last shot, and before an end card or the words that ask for something. */
export function headlineEnd(seq: Sequence): number {
  const closing = allClips(seq).filter(({ clip: c }) => (c.text || c.card) && c.beat === 'cta' && c.start > 0).map(({ clip }) => clip.start);
  const last = shotsOf(seq).at(-1);
  return Math.min(last ? clipEnd(last) : sequenceDuration(seq), ...closing);
}

/** So many frames a headline that begins at `start` is shown. */
function lasting(seq: Sequence, start: number, seconds: number | null = HEADLINE_SECONDS): number {
  const all = headlineEnd(seq) - start;
  return Math.max(1, seconds === null ? all : Math.min(all, secondsToFrames(seconds, seq.fps)));
}

/** Shows it for so many frames. Where something else follows on its track, it goes on another one. */
function show(ctx: CommandContext, clip: Clip, duration: number): void {
  clip.duration = duration;
  const { track, index } = findClip(ctx.seq, clip.id)!;
  if (!track.clips.some((c) => c.id !== clip.id && c.start < clipEnd(clip) && clipEnd(c) > clip.start)) return;
  track.clips.splice(index, 1);
  putClip(ctx, clip, { role: 'overlay', mode: 'place' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Its letters and its place

/** Puts it at a height somebody chose, clear of the buttons of the apps, or where the app finds room for it. */
export function placeHeadline({ project, seq }: Pick<CommandContext, 'project' | 'seq'>, clip: Clip, y: number | undefined): void {
  if (y === undefined) return seatHeadline(project, seq, clip);
  delete clip.headlineAt;
  delete clip.keyframes['transform.y'];
  clip.transform.y = keepSafe(y, textHeight(clip, seq), areaFor(project, seq));
}

/** Gives it letters and movement, then its place, and at last a colour that can be read there when it stands straight on the picture. */
function dress(ctx: CommandContext, clip: Clip, look: HeadlineLook, place?: () => void): void {
  const { project, seq } = ctx;
  dressHeadline(clip, look, project.brand, seq);
  const { in: start, out: end, loop } = headlineStyle(look, project.brand);
  motions(ctx, clip, { in: start ?? null, out: end ?? null, loop: loop ?? null });
  clip.transform.scale = 1;
  place?.();
  const ink = !look.own && clip.text!.style.box.mode === 'none' ? inkNew(project, seq, clip, findClip(seq, clip.id)!.track) : null;
  if (ink) clip.text!.style = mergeStyle(clip.text!.style, ink);
}

/** As large as the letters are for few words. */
const fullSize = ({ text, transform: { scale } }: Clip): number => Math.round((text!.room?.size ?? text!.style.size) * scale);

/** The same as `dress`, and the words at the end of the clip go along when they are written in the same letters. */
function redress(ctx: CommandContext, clip: Clip, look: HeadlineLook, place?: () => void): void {
  const { style, room } = clip.text!;
  const alike = allClips(ctx.seq).flatMap(({ clip: c }) => (c.text && c.beat === 'cta' && !changedSettings({ style: c.text.style }, { style }).length ? [{ clip: c, share: fullSize(c) / (room?.size ?? style.size) }] : []));
  dress(ctx, clip, look, place);
  const { size } = headlineStyle(look, ctx.project.brand).style;
  for (const { clip: ending, share } of alike) dress(ctx, ending, { ...look, size: Math.round(size * share) });
}

const nameOf = (words: string): string => words.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 60);

/** Puts a headline on the open timeline, over everything that is there. */
export function addHeadline(ctx: CommandContext, words: string, look: HeadlineLook): Clip {
  const id = ctx.clipId();
  const text = { text: words, width: 0.8, style: mergeStyle(DEFAULT_TEXT_STYLE, {}) };
  putClip(ctx, makeClip('text', { id, name: nameOf(words), start: 0, duration: lasting(ctx.seq, 0, look.seconds), origin: ctx.actor, beat: 'hook', text }), { role: 'overlay', mode: 'place' });
  const { clip } = findClip(ctx.seq, id)!;
  dress(ctx, clip, look, () => placeHeadline(ctx, clip, look.y));
  return clip;
}

/** Seconds the words at the end are shown, and how large they are beside a headline. */
const [ENDING_SECONDS, ENDING_SHARE] = [2.6, 0.87];

/** The words in the last seconds of a clip that ask for something. */
export const endingsOf = (seq: Sequence): Clip[] => allClips(seq).flatMap(({ clip, track }) => (track.kind === 'video' && clip.text && clip.beat === 'cta' && !clip.seat ? [clip] : []));

/** Words for the last seconds of a clip, in the letters of its headline, which makes way for them. */
export function addEnding(ctx: CommandContext, words: string): Clip {
  const { project, seq } = ctx;
  const headline = headlineOf(seq);
  const look = headline ? wornHeadline(project, seq, headline) : (project.clip.recipe.headlineLook ?? {});
  const end = headlineEnd(seq);
  const duration = Math.min(Math.ceil(end / 2), secondsToFrames(ENDING_SECONDS, seq.fps));
  const start = end - duration;
  if (headline && headline.start < start && clipEnd(headline) > start) show(ctx, ctx.clip(headline.id).clip, start - headline.start);
  const id = ctx.clipId();
  putClip(ctx, makeClip('text', { id, name: nameOf(words), start, duration, origin: ctx.actor, beat: 'cta', text: { text: words, width: 0.8, style: mergeStyle(DEFAULT_TEXT_STYLE, {}) } }), { role: 'overlay', mode: 'place' });
  const { clip } = findClip(seq, id)!;
  const { size } = headlineStyle(look, project.brand).style;
  dress(ctx, clip, { ...look, size: Math.round(size * ENDING_SHARE) }, () => {
    if (headline && !shotsOf(seq).length) clip.transform.y = headline.transform.y;
    else placeHeadline(ctx, clip, look.y);
    delete clip.headlineAt;
  });
  return clip;
}

/** Takes the words at the end off. A headline that made way for them stays to the end again. */
function dropEnding(ctx: CommandContext, endings: Clip[]): void {
  const headline = headlineOf(ctx.seq);
  const stays = headline && wornHeadline(ctx.project, ctx.seq, headline).seconds === null;
  for (const { id } of endings) {
    const { track, index } = findClip(ctx.seq, id)!;
    track.clips.splice(index, 1);
  }
  if (stays) show(ctx, ctx.clip(headline.id).clip, lasting(ctx.seq, headline.start, null));
}

/** Changes a headline that is there. What is not named stays as it is, but one that the app has placed finds its place again. */
function change(ctx: CommandContext, clip: Clip, named: HeadlineChange, words?: string): void {
  const { project, seq } = ctx;
  const look = changeHeadline(ctx, wornHeadline(project, seq, clip), named);
  const [letters, free, animated] = [named.look || named.own || named.size !== undefined, standsAsPut(project, seq, clip), clip.keyframes['transform.y']];
  if (words !== undefined) {
    clip.name = nameOf(words);
    clip.text!.text = words;
    clip.text!.style.size = sizeInRoom(clip.text!, seq);
  }
  if (named.seconds !== undefined) show(ctx, clip, lasting(seq, clip.start, named.seconds));
  const place = () => { if (named.y !== undefined || free || (letters && !animated)) placeHeadline(ctx, clip, look.y); };
  if (letters) redress(ctx, clip, look, place);
  else place();
}

/** New words of a moment go on into the open clip that was made from it, as long as its headline still says what the moment said. */
export function followMoment(ctx: CommandContext, was: string, words: string): void {
  const { seq } = ctx;
  const clip = headlineOf(seq);
  if (!clip || (was.trim() && clip.text!.text !== was) || clip.text!.text === words || !ctx.canEdit(findClip(seq, clip.id)!.track)) return;
  change(ctx, clip, {}, words);
  // The clip made anew would say the same, so it is no work on this one. See built.ts.
  if (seq.built) seq.built = { ...seq.built };
}

/** Gives a headline that is there all of a look. In a clip that is only sound it keeps its time and its place, because it stands there together with the wave. */
export function wearHeadline(ctx: CommandContext, clip: Clip, look: HeadlineLook): void {
  const film = shotsOf(ctx.seq).length > 0;
  if (film) show(ctx, clip, lasting(ctx.seq, clip.start, look.seconds));
  redress(ctx, clip, look, film ? () => placeHeadline(ctx, clip, look.y) : undefined);
}

// ---------------------------------------------------------------------------------------------------------------------
// What it wears

/** How a headline looks, where it stands and how long it stays, the way others are given the same. */
export function wornHeadline(project: Project, seq: Sequence, clip: Clip): HeadlineLook {
  const { style, ...moves } = lookOf(clip, seq.fps);
  const [size, fps] = [fullSize(clip), exactFps(seq.fps)];
  const look = Object.keys(moves).length ? null : lettersOf(clip, project.brand);
  const seconds = clip.duration / fps;
  const stays = seconds > HEADLINE_SECONDS + HOP && clipEnd(clip) >= headlineEnd(seq) - HOP * fps;
  return {
    ...(!look ? { own: { width: clip.text!.width, style: { ...style, size }, ...moves } } : headlineStyle({ look }, project.brand).style.size === size ? { look } : { look, size }),
    ...(standsAsPut(project, seq, clip) ? {} : { y: Math.round(clip.transform.y * 1000) / 1000 }),
    ...(stays ? { seconds: null } : Math.abs(seconds - HEADLINE_SECONDS) <= HOP ? {} : { seconds: Math.round(seconds * 10) / 10 }),
  };
}

/** Whether a headline has this look already, with its place and its time. */
export function wearsHeadline(project: Project, seq: Sequence, clip: Clip, look: HeadlineLook): boolean {
  const worn = wornHeadline(project, seq, clip);
  const [{ width: was, ...now }, { width, ...wanted }] = [headlineStyle(worn, project.brand), headlineStyle(look, project.brand)];
  if (Math.abs(was - width) > 0.005 || now.style.size !== wanted.style.size || changedSettings(now, wanted).length) return false;
  if (!shotsOf(seq).length) return true;
  const there = look.y === undefined ? worn.y === undefined : worn.y !== undefined && near(worn.y, keepSafe(look.y, textHeight(clip, seq), areaFor(project, seq)));
  return there && Math.abs(clip.duration - lasting(seq, clip.start, look.seconds)) <= HOP * exactFps(seq.fps);
}

export const headlineCommands = [
  command({
    name: 'set_headline', title: 'Headline', group: 'clips',
    description: 'The headline of the open clip, the words at its top that say what it is about: what it says, one of the ready-made looks in the colours of the brand, its size, its height and how long it stays. Only what is named changes. Adds one when there is none. For the headline of every new clip use set_clip_settings (recipe.headlineLook), and hand_on_look gives the look of one clip to the others.',
    input: headlineChange.extend({ text: z.string().trim().min(1).max(200).optional().describe('What it says. Wrap a word in *asterisks* to colour it with the accent.') }),
    run(ctx, { text, ...named }) {
      const { recipe, candidates } = ctx.project.clip;
      const moment = candidates.find((c) => c.sequenceId === ctx.seq.id);
      const there = headlineOf(ctx.seq);
      if (!there) {
        const words = text ?? moment?.headline;
        if (!words) throw new CommandError('This clip has no headline yet.', 'Say with "text" what it should say.');
        if (!sequenceDuration(ctx.seq)) throw new CommandError('There is nothing on this timeline yet.', 'Put a video on it first.');
        // While a recording plays that is only sound, there is nothing else to look at.
        const usual = { ...recipe.headlineLook, ...(shotsOf(ctx.seq).length ? {} : { seconds: null }) };
        return ctx.describe(addHeadline(ctx, words, changeHeadline(ctx, usual, named)).id);
      }
      const { clip } = ctx.clip(there.id);
      // The moment remembers the words, so that they are there again when the clip is made once more.
      if (text !== undefined && moment?.headline === clip.text!.text) moment.headline = text;
      change(ctx, clip, named, text);
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'set_ending', title: 'Ending', group: 'clips',
    description: 'The call to action at the end of the open clip: words in its last seconds that ask for something, such as "Follow for more" or "Save this", in the letters of its headline, clear of faces. A headline that stays to the end makes way for them. Words that are there already are changed.',
    input: z.object({ text: z.string().trim().min(1).max(200).nullable().describe('What they say. null: no ending.') }),
    run(ctx, { text }) {
      const endings = endingsOf(ctx.seq);
      if (text === null) {
        if (!endings.length) throw new CommandError('This clip has no words at its end.');
        for (const { id } of endings) ctx.clip(id);
        dropEnding(ctx, endings);
        return { removed: endings.map((c) => c.id) };
      }
      if (!endings.length) {
        if (!sequenceDuration(ctx.seq)) throw new CommandError('There is nothing on this timeline yet.', 'Put a video on it first.');
        return ctx.describe(addEnding(ctx, text).id);
      }
      const { clip } = ctx.clip(endings.at(-1)!.id);
      clip.name = nameOf(text);
      clip.text!.text = text;
      clip.text!.style.size = sizeInRoom(clip.text!, ctx.seq);
      return ctx.describe(clip.id);
    },
  }),
];
