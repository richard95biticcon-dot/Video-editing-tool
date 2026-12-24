/** Titles, shapes, colour cards, adjustment layers and captions. */
import { z } from 'zod';
import { swapper, unstarred } from '../accents';
import { letterWidth, sizeInRoom, widthForWords } from '../boxes';
import { clearPlace, takenBy } from '../clearPlace';
import { brandedCaptions, captionChoice, captionsFor, chooseCaptions, followBrand, pickedOut } from '../captionLook';
import { CAPTION_PRESETS, captionFixes, captionPreset, correctCaption, goWithPicture, inkOn, pageWords, readingTime, retimeWords, rewordCaption, wordsText } from '../captions';
import { changeCard, rewriteCard } from '../cards';
import { contrast } from '../contrast';
import { makeClip } from '../defaults';
import { changeMark, DRAWN, drawnMark, SHAPE_NAMES } from '../drawn';
import { dresser, keepWords } from '../dress';
import { hasField, patternAfter } from '../fill';
import { shotStarts } from '../glimpses';
import { labelsAmong, seatLabels } from '../labels';
import { refScale } from '../layout';
import { inkNew } from '../legible';
import { misfit, motionPreset, moveFits } from '../motion';
import { pictureEnd } from '../musicFit';
import { captionsInTheWay, captionWish, clearWidth, placeLook, putCaptions, seatCaptions, wornCaptions } from '../captionSeat';
import { areaFor, keepSafe } from '../safe';
import { captionsOf } from '../seams';
import type { SavedTitle } from '../shelf';
import { DEFAULT_TEXT_STYLE, LOWER_THIRD, SMALL_PRINT, TITLE_PRESETS, mergeStyle, titlePreset, type StyleChanges } from '../textStyles';
import { framesToSeconds } from '../time';
import { clearRange, clipEnd, insertClip, removeClip } from '../timeline';
import { titleStyles } from '../titleStyles';
import { correctedWords, needsFix, timelineWords, withSpelling, type TimelineWord } from '../transcripts';
import type { CaptionChoice, CaptionContent, CaptionStyle, CaptionWord, Clip, ShapeContent, TextStyle, TitleStyle, Track, TranscriptWord } from '../types';
import { clone } from '../util';
import { fileOf, voicedCaptions } from '../voiced';
import { command, CommandError, type CommandContext } from './define';
import { putClip } from './edit';
import { at, beat, captionStyle, clipIds, hex, motionIn, motionLoop, stroke, textStyle, toEnd } from './schemas';
import { atTheFoot } from './smallPrint';
import { cardName } from './stage';

/** The colour people know their captions by: that of the spoken word, or of the box behind it. */
const spokenColor = (style: CaptionStyle): string => (style.animation === 'box' ? style.activeBox : style.activeColor);
/** A colour for letters of these captions that are picked out. Where it is black, the look keeps the one it is made with. */
const inkFrom = (color: string, { box, preset: id }: CaptionStyle): string => pickedOut(color, box) ?? (contrast(color, '#000000') >= 4.5 ? color : captionPreset(id).accent);
const spokenInk = (style: CaptionStyle): string => inkFrom(spokenColor(style), style);

/**
 * A change of one colour or of the animation takes the others along, as long as they were the same colour before:
 * - Another animation marks the spoken word in the colour it had, or in the accent when it looked like the rest.
 * - Letters stay readable on a box that gets another colour.
 * - Words that are picked out look like the spoken one until they are given a colour of their own.
 */
function restyleCaptions(base: CaptionStyle, changes: z.output<typeof captionStyle>): CaptionStyle {
  const style = mergeStyle(base, changes);
  if (changes.animation && changes.animation !== base.animation) {
    const known = spokenColor(base) === base.fill ? base.accent : spokenColor(base);
    if (style.animation === 'box' && !changes.activeBox) style.activeBox = known;
    else if ((style.animation === 'highlight' || style.animation === 'pop') && !changes.activeColor) style.activeColor = inkFrom(known, style);
  }
  if (style.animation === 'box' && !changes.activeColor && contrast(style.activeColor, style.activeBox) < 3) style.activeColor = inkOn(style.activeBox);
  if (!changes.accent && [spokenColor(base), spokenInk(base)].includes(base.accent)) style.accent = spokenInk(style);
  return style;
}
/** What such a change may touch without being asked by name. */
const FOLLOWING = ['activeColor', 'activeBox', 'accent'] as const;

/** Shapes with straight outlines, as opposed to marks that look drawn by hand. */
const PLAIN = ['rect', 'ellipse', 'triangle', 'line', 'arrow', 'star', 'progress'] as const;
/** These are about as tall as wide, so one of them can take the place of another without changing its box. */
const FULL = new Set<ShapeContent['shape']>(['rect', 'ellipse', 'triangle', 'star']);
/** What only marks drawn by hand have. */
const PEN = ['thickness', 'drawn', 'hand', 'alive'] as const;

/** The height that suits a plain shape of this width, both as fractions of the frame. */
function heightOf(shape: (typeof PLAIN)[number], width: number, frame: { width: number; height: number }): number {
  if (shape === 'progress') return 0.008;
  if (shape === 'line') return 0.006;
  return Math.min(3, ((width * frame.width) / frame.height) * (shape === 'arrow' ? 0.4 : 1));
}

const preset = z.enum(TITLE_PRESETS.map((p) => p.id) as [string, ...string[]]);
export const captionPresetId = z.enum(CAPTION_PRESETS.map((p) => p.id) as [string, ...string[]]);
const presetList = TITLE_PRESETS.map((p) => `${p.id} (${p.group.toLowerCase()}, e.g. "${p.sample.replace(/\n/g, ' / ')}")`).join('; ');
const captionList = CAPTION_PRESETS.map((p) => `${p.id}: ${p.use}`).join('; ');

export function motions(ctx: CommandContext, clip: Clip, input: { in?: z.output<typeof motionIn> | null | undefined; out?: z.output<typeof motionIn> | null | undefined; loop?: z.output<typeof motionLoop> | null | undefined }): void {
  for (const [key, value] of [['motionIn', input.in], ['motionOut', input.out], ['motionLoop', input.loop]] as const) {
    if (value === null) delete clip[key];
    if (!value) continue;
    const def = motionPreset(value.id)!;
    const wrong = misfit(def, clip);
    if (wrong) ctx.note(wrong);
    clip[key] = { id: value.id, duration: Math.max(1, Math.min(def.kind === 'loop' ? Infinity : clip.duration, ctx.frames(value.seconds ?? def.seconds) || clip.duration)), strength: value.strength ?? 1 };
  }
}

/** Changes what is written on a scene. Scenes are built with the edits of this file, so readyScenes.ts says from there how it is done. */
export const onScenes: { rewrite?: (ctx: CommandContext, clip: Clip, write: (text: string) => string) => boolean } = {};

export function captionTrack(ctx: CommandContext): Track {
  const existing = ctx.seq.tracks.find((t) => t.role === 'captions' && ctx.canEdit(t));
  if (existing) return existing;
  const track = ctx.newTrack('video', { role: 'captions' });
  ctx.seq.tracks.splice(ctx.seq.tracks.filter((t) => t.kind === 'video').length, 0, track);
  return ctx.seq.tracks.find((t) => t.id === track.id)!;
}

/** What makes the block of captions higher or wider. */
const TALL = ['size', 'lineHeight', 'maxLines', 'maxWords', 'width', 'box'] as const;

/** Gives new captions the place of their look, clear of the buttons of the apps on all sides. */
function placeCaptions(ctx: CommandContext, track: Track, chosen?: boolean): void {
  const wish = track.captionStyle!.y;
  placeLook(ctx.project, ctx.seq, track, chosen);
  if (track.captionStyle!.y < wish) ctx.note('Captions were placed a little higher so the app\'s buttons do not cover them.');
}

function setTrackPreset(ctx: CommandContext, track: Track, id: string): void {
  const old = track.captionStyle;
  // Someone who has moved the captions out of the way of something does not want them to jump back with a new font.
  const moved = old && old.preset !== id && (track.captionSeat?.kept || captionWish(ctx.project, ctx.seq, track) === null);
  track.captionStyle = brandedCaptions(id, ctx.project.brand);
  if (moved) Object.assign(track.captionStyle, { y: old.y, width: clearWidth(ctx.project, ctx.seq, track.captionStyle.width) });
  else placeCaptions(ctx, track);
  if (old?.speakerColors) track.captionStyle.speakerColors = true;
}

/** Gives the captions that are there a whole look with its place, and lays them out again where it shows another number of words at once. */
export function dressCaptions(ctx: CommandContext, track: Track, look: CaptionStyle): void {
  const old = track.captionStyle;
  track.captionStyle = { ...clone(look), ...(old?.speakerColors ? { speakerColors: true } : {}) };
  for (const { caption } of track.clips) if (caption) caption.style = {};
  placeCaptions(ctx, track);
  if (old?.maxWords !== look.maxWords) layAgain(ctx, track);
  seatCaptions(ctx.project, ctx.seq);
}

/** The track for captions that come with clips from another timeline. Where there were none yet, they bring their look. */
export function receiveCaptions(ctx: CommandContext, style: CaptionStyle): Track {
  const track = captionTrack(ctx);
  if (!track.captionStyle) {
    track.captionStyle = style;
    // Whether their place was chosen or found between the faces of that timeline does not come along.
    placeCaptions(ctx, track, false);
  }
  return track;
}

/** The look new captions get: the wanted one, or what the track has, or the usual one of such a timeline. */
export function styleCaptions(ctx: CommandContext, track: Track, look?: string | CaptionChoice): CaptionStyle {
  if (typeof look === 'string') setTrackPreset(ctx, track, look);
  else if (look || !track.captionStyle) {
    track.captionStyle = captionsFor(look ?? captionChoice(ctx.project, ctx.seq), ctx.project.brand);
    placeCaptions(ctx, track);
  }
  return track.captionStyle!;
}

/** Below this the transcriber was guessing, and the caption marks the word for a look. */
const UNSURE = 0.55;
/** Seconds. The least a word is lit up for, and how close two of them are when one ends where the next begins. */
const LEAST_WORD = 0.04;
const TOUCHING = 0.06;

/** Seconds at which the whole picture changes. A sticker or a logo that comes is no new picture. */
export const cutsIn = ({ project, seq, fps }: CommandContext): number[] =>
  shotStarts(project, seq, ({ kind }, { role }) => role !== 'overlay' && role !== 'captions' && ['video', 'image', 'sequence', 'solid'].includes(kind)).map((frame) => frame / fps);

/** Puts words on pages, a caption clip each, replacing what was there in the same time span. `caption` makes the page that starts at so many seconds. */
export function layPages<W extends TranscriptWord>(ctx: CommandContext, track: Track, words: W[], maxWords: number, { until, cuts = cutsIn(ctx) }: { until: number; cuts?: readonly number[] }, caption: (page: W[], origin: number) => CaptionContent): string[] {
  const style = track.captionStyle!;
  const maxChars = Math.ceil((style.width * 1080) / (style.size * letterWidth(style))) * style.maxLines;
  const ids: string[] = [];
  // A page stays up a moment after its last word, but never past everything else: that would end the video on black.
  const last = Math.min(until, Math.max(0, ...ctx.seq.tracks.filter((t) => t !== track).flatMap((t) => t.clips.map(clipEnd))) || Infinity);
  let cursor = 0;
  const pages = pageWords(words, { maxWords, maxChars: Math.max(8, maxChars) });
  goWithPicture(pages, cuts);
  for (const page of pages) {
    const start = Math.max(cursor, ctx.frames(page.start));
    const end = Math.max(start + 1, Math.min(ctx.frames(page.end), last));
    const content = caption(page.words as W[], start / ctx.fps);
    const clip = makeClip('caption', { id: ctx.clipId(), start, duration: end - start, name: wordsText(content.words), origin: ctx.actor, caption: content });
    clearRange(track, start, end, ctx.fps, ctx.clipId);
    insertClip(track, clip);
    ids.push(clip.id);
    cursor = end;
  }
  return ids;
}

export type SpokenWord = TranscriptWord & Partial<Pick<TimelineWord, 'assetId' | 'index'>>;

/** A spoken word on a caption that starts at so many seconds. */
export const captionWord = ({ text, start, end, assetId, index, confidence }: SpokenWord, origin: number): CaptionWord => ({
  text: text.trim(), start: start - origin, end: end - origin,
  ...(assetId ? { ref: `${assetId}:${index}` } : {}), ...(confidence !== undefined && confidence < UNSURE ? { unsure: true } : {}),
});

/** Lays spoken words out as captions. None of them goes on after the frame `until`. Whoever does this many times finds the cuts once. */
export function layCaptions(ctx: CommandContext, track: Track, words: SpokenWord[], maxWords: number, until = Infinity, cuts?: readonly number[]): string[] {
  const dress = dresser(ctx.project, ctx.transcripts);
  return layPages(ctx, track, words, maxWords, { until, ...(cuts && { cuts }) }, (page, origin) => {
    const caption: CaptionContent = { words: page.map((w) => captionWord(w, origin)), style: {} };
    dress(caption);
    return caption;
  });
}

/** Whether known words are said while a caption is shown. Where none are, what somebody has written is the only one who knows, and it outlives new captions. */
function isSpoken(words: readonly SpokenWord[], clip: Clip, fps: number): boolean {
  const [from, to] = [clip.start / fps, clipEnd(clip) / fps];
  const said = words.reduce((sum, w) => sum + Math.max(0, Math.min(w.end, to) - Math.max(w.start, from)), 0);
  return said > (to - from) * 0.25;
}

/** A word that is on a caption, in seconds of the timeline, with whatever somebody decided about it. */
export interface WornWord extends TranscriptWord {
  word: CaptionWord;
  style: Partial<CaptionStyle>;
  byHand?: boolean | undefined;
}
export const wornWords = (clips: readonly Pick<Clip, 'start' | 'caption'>[], fps: number): WornWord[] => clips.flatMap(({ start, caption }) => (caption?.words ?? []).map((word) => ({
  text: word.text, start: word.start + start / fps, end: word.end + start / fps, word, style: caption!.style, byHand: caption!.byHand, ...(caption!.speaker ? { speaker: caption!.speaker } : {}),
})));

/** Puts words that are on captions on other pages. Whatever somebody decided about single ones goes along. */
export const layWorn = (ctx: CommandContext, track: Track, words: WornWord[], until = Infinity): string[] => layPages(ctx, track, words, track.captionStyle!.maxWords, { until }, (page, origin) => ({
  words: page.map(({ word, start, end }) => ({ ...word, start: start - origin, end: end - origin })),
  style: new Set(page.map((w) => JSON.stringify(w.style))).size === 1 ? clone(page[0]!.style) : {},
  ...(page[0]!.speaker ? { speaker: page[0]!.speaker } : {}),
  ...(page.every((w) => w.byHand) ? { byHand: true } : {}),
}));

/** The words that are there on pages of another length. */
function layAgain(ctx: CommandContext, track: Track): void {
  const { clips } = track;
  const words = wornWords(clips, ctx.fps);
  track.clips = [];
  layWorn(ctx, track, words);
  const { maxWords } = track.captionStyle!;
  if (track.clips.length !== clips.length) ctx.note(`${track.clips.length} captions instead of ${clips.length}, with ${maxWords === 1 ? 'one word at a time' : `up to ${maxWords} words at once`}.`);
}

/** A close enough guess at how tall a title is, for placing it. The renderer measures the real thing. */
export function textHeight(clip: Clip, seq: { width: number; height: number }): number {
  const { text, style, width } = clip.text!;
  const perLine = Math.max(1, Math.floor((width * seq.width) / (style.size * refScale(seq) * (style.uppercase ? 0.66 : 0.54))));
  const lines = text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return (lines * style.size * style.lineHeight * refScale(seq) + (style.box.mode === 'none' ? 0 : style.box.padY * 2 * refScale(seq))) / seq.height;
}

export function titleStyle(ctx: CommandContext, id: string): TitleStyle {
  const style = ctx.project.textStyles?.[id];
  if (style) return style;
  const all = titleStyles(ctx.project);
  throw new CommandError(`No title style "${id}" in this project.`, all.length ? `There is ${all.map((s) => `${s.id} (${s.name})`).join(', ')}.` : 'Make one from a title with add_text_style.');
}

/** Somebody has chosen how the letters are told from what is behind them. */
const namesColors = (style: StyleChanges | undefined): boolean => !!style && (['fill', 'fillTo', 'box', 'stroke'] as const).some((key) => style[key] !== undefined);
const readable = z.boolean().optional().describe('Gives the letters another colour, an outline or a label where nobody could read them. Happens by itself unless you name colours.');

function beRead(ctx: CommandContext, { clip, track }: { clip: Clip; track: Track }): void {
  const ink = inkNew(ctx.project, ctx.seq, clip, track);
  if (ink) clip.text!.style = mergeStyle(clip.text!.style, ink);
}

/** Moves new words off the faces, captions and other words that are there while they are shown. */
export function keepOff(ctx: CommandContext, clip: Clip): void {
  const taken = takenBy(ctx.project, ctx.seq, clip);
  if (taken) clip.transform.y += clearPlace(ctx.project, ctx.seq, taken, taken.y, new Set([clip.id])) - taken.y;
}

/** What a new title begins with: a style of the project, or a preset. */
function startOf(ctx: CommandContext, follows: string | undefined, preset: string): Pick<SavedTitle, 'y' | 'width' | 'scale' | 'rotation'> & { x?: number; style: Partial<TextStyle> } & Parameters<typeof motions>[2] {
  if (follows !== undefined) return titleStyle(ctx, follows);
  const { motionIn: start, motionOut: end, motionLoop: loop, ...rest } = titlePreset(preset);
  return { ...rest, in: start ? { id: start } : undefined, out: end ? { id: end } : undefined, loop: loop ? { id: loop } : undefined };
}

/**
 * Another wording for a caption. What was `heard` wrong is remembered; what is only written shorter leaves the transcript as it is. A copy that stands
 * somewhere else says nothing about what was heard. From then on it belongs to nobody's words, or the next correction of those would change it.
 */
export function reword(ctx: CommandContext, clip: Clip, text: string, heard = true, voiced = voicedCaptions(ctx.project, ctx.seq, ctx.transcripts)): void {
  const caption = clip.caption!;
  // One that was written by hand is as long as its words take to be read, until somebody gives it another length.
  const usual = (words: number) => Math.min(ctx.frames(readingTime(words)), captionRoom(ctx, ctx.clip(clip.id).track, clip.start));
  const asLong = caption.byHand && clip.duration === usual(caption.words.length);
  if (!voiced(clip)) {
    if (caption.words.some((w) => w.ref)) caption.byHand = true;
    caption.words = caption.words.map(({ ref: _, moved: __, ...word }) => word);
  } else if (heard) Object.assign(ctx.project.fixes, captionFixes(caption.words, text));
  if (asLong) clip.duration = usual(text.split(/\s+/).filter(Boolean).length);
  caption.words = rewordCaption(caption.words, text, framesToSeconds(clip.duration, ctx.fps));
  clip.name = text;
}

/** Frames that a caption may last from `start` on: until the next one comes, else until the video ends. */
export function captionRoom({ seq }: CommandContext, track: Track, start: number): number {
  const end = track.clips.find((c) => c.start > start)?.start ?? pictureEnd(seq);
  return (end > start ? end : Infinity) - start;
}

/** Gives a title other words. It is called by them, and stays in the room it was given. */
function retitle({ seq }: CommandContext, clip: Clip, text: string): void {
  const { pattern, text: before } = clip.text!;
  if (pattern) clip.text!.pattern = patternAfter(pattern, before, text);
  clip.text!.text = text;
  clip.text!.style.size = sizeInRoom(clip.text!, seq);
  // The words on a small moving graphic are filled in by the name of their piece, so that name stays.
  if (!seq.scene) clip.name = text.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 60);
}

export const graphicsCommands = [
  command({
    name: 'add_text', title: 'Add text', group: 'text',
    description: `Puts on-screen text on the timeline. Pick the preset by the job the text does, then override details if needed. Wrap words in *asterisks* to colour them with the accent. Keep it to 9 words or fewer so it reads on a phone. Presets: ${presetList}.`,
    input: z.object({
      text: z.string().min(1).max(1000),
      at,
      duration: z.number().min(0.1).max(3600).default(3),
      toEnd,
      preset: preset.default('headline'),
      follows: z.string().optional().describe('Id of a title style of this project, instead of a preset: the text begins with its look, size and place, and changes with it later.'),
      x: z.number().min(-1).max(1).optional(),
      y: z.number().min(-1).max(1).optional().describe('Fraction of the frame from its centre, down is positive. Omit it to keep the text clear of faces, captions, other words and the buttons the apps draw; on vertical video those cover roughly everything above -0.35 and below 0.14.'),
      width: z.number().min(0.05).max(1).optional().describe('Wrap width as a fraction of the frame.'),
      style: textStyle.optional(),
      in: motionIn.nullable().optional(),
      out: motionIn.nullable().optional(),
      loop: motionLoop.nullable().optional(),
      trackId: z.string().optional(),
      beat: beat.optional(),
      readable,
    }),
    run(ctx, input) {
      if (input.style?.font) input.style.font = ctx.font(input.style.font);
      const p = startOf(ctx, input.follows, input.preset);
      const clip = makeClip('text', {
        id: ctx.clipId(), name: input.text.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 60), start: ctx.frames(input.at), duration: ctx.lasting(input), origin: ctx.actor,
        text: { text: input.text, width: input.width ?? p.width, style: mergeStyle(mergeStyle(DEFAULT_TEXT_STYLE, p.style), input.style ?? {}), ...(input.follows ? { follows: input.follows } : {}) },
        ...(input.beat ? { beat: input.beat } : {}),
      });
      if (input.width === undefined) clip.text!.width = widthForWords(clip.text!, ctx.seq);
      const { scale = 1, rotation = 0 } = p;
      Object.assign(clip.transform, { x: input.x ?? p.x ?? 0, y: input.y ?? keepSafe(p.y, textHeight(clip, ctx.seq), areaFor(ctx.project, ctx.seq)), scale, rotation });
      motions(ctx, clip, { in: input.in === undefined ? p.in : input.in, out: input.out === undefined ? p.out : input.out, loop: input.loop === undefined ? p.loop : input.loop });
      putClip(ctx, clip, { role: 'overlay', mode: 'place', ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      const there = ctx.clip(clip.id);
      if (input.y === undefined) keepOff(ctx, there.clip);
      if (input.y === undefined && !input.follows && input.preset === SMALL_PRINT) atTheFoot(ctx, there.clip, p.y);
      // Written by hand, a name stands where the names of the others do.
      if (input.x === undefined && input.y === undefined && !input.follows && input.preset === LOWER_THIRD) seatLabels(ctx.project, ctx.seq, [labelsAmong(ctx.project, ctx.seq, ctx.transcripts, [there.clip])[0] ?? there]);
      if (input.readable ?? !(input.follows || namesColors(input.style))) beRead(ctx, there);
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'set_text', title: 'Edit text', group: 'text',
    description: 'Changes the wording, preset, style or wrap width of text clips. Move or resize them with set_clip.',
    input: z.object({
      clipIds, text: z.string().min(1).max(1000).optional(), preset: preset.optional(), width: z.number().min(0.05).max(1).optional(), style: textStyle.optional(), readable,
      pattern: z.string().max(1000).nullable().optional().describe('What fill_table writes here for every row, with the names of columns in curly brackets: "Only {price}". The title itself keeps its words. null takes it away.'),
    }),
    run(ctx, input) {
      if (input.style?.font) input.style.font = ctx.font(input.style.font);
      if (input.pattern && !hasField(input.pattern)) throw new CommandError(`"${input.pattern}" has no field.`, 'Write the name of a column in curly brackets, such as "Only {price}".');
      for (const id of input.clipIds) {
        const { clip, track } = ctx.clip(id);
        if (!clip.text) throw new CommandError(`${id} is a ${clip.kind} clip, not text.`, clip.kind === 'caption' ? 'Use edit_caption for captions.' : '');
        if (input.preset) clip.text.style = mergeStyle(DEFAULT_TEXT_STYLE, titlePreset(input.preset).style);
        if (input.text !== undefined) retitle(ctx, clip, input.text);
        if (input.pattern) clip.text.pattern = input.pattern;
        else if (input.pattern === null) delete clip.text.pattern;
        if (input.width !== undefined) clip.text.width = input.width;
        if (input.style) clip.text.style = mergeStyle(clip.text.style, input.style);
        // A size that was asked for holds. Otherwise the words stay in the room they were given.
        if (input.style?.size !== undefined) delete clip.text.room;
        clip.text.style.size = sizeInRoom(clip.text, ctx.seq);
        // Letters that grow take the room that a whole word needs, before one is cut in two.
        if (input.width === undefined) clip.text.width = widthForWords(clip.text, ctx.seq);
        for (const key of ['size', 'tracking'] as const) if (input.style?.[key] !== undefined) delete clip.keyframes[`text.style.${key}`];
        if (input.readable ?? !!(input.preset && !namesColors(input.style))) beRead(ctx, { clip, track });
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'add_shape', title: 'Add shape', group: 'text',
    description: 'Adds a shape: rect, ellipse, triangle, line, arrow, star, or progress (a bar that fills over the length of the clip). Width and height are fractions of the frame.',
    input: z.object({
      shape: z.enum(PLAIN),
      at, duration: z.number().min(0.1).max(3600).default(3), toEnd,
      x: z.number().min(-2).max(2).default(0), y: z.number().min(-2).max(2).default(0),
      width: z.number().min(0.001).max(3).default(0.4), height: z.number().min(0.001).max(3).optional(),
      rotation: z.number().min(-360).max(360).default(0),
      fill: hex.default('#d7f64a'), fillTo: hex.optional(), stroke: stroke.optional(), radius: z.number().min(0).max(999).default(0), opacity: z.number().min(0).max(1).default(1),
      in: motionIn.nullable().optional(), out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional(),
      trackId: z.string().optional(),
    }),
    run(ctx, input) {
      const height = input.height ?? heightOf(input.shape, input.width, ctx.seq);
      const shape: ShapeContent = { shape: input.shape, width: input.width, height, fill: input.fill, stroke: { color: '#ffffff', width: 0, ...input.stroke }, radius: input.radius, ...(input.fillTo ? { fillTo: input.fillTo } : {}) };
      const clip = makeClip('shape', { id: ctx.clipId(), name: SHAPE_NAMES[input.shape], start: ctx.frames(input.at), duration: ctx.lasting(input), origin: ctx.actor, shape, opacity: input.opacity });
      Object.assign(clip.transform, { x: input.x, y: input.y, rotation: input.rotation });
      motions(ctx, clip, input);
      putClip(ctx, clip, { role: 'overlay', mode: 'place', ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'set_shape', title: 'Edit shape', group: 'text',
    description: 'Changes the size, colours or corners of shape clips, makes them another shape, and sets the pen of marks drawn by hand and of routes: thickness, how much of it is drawn, and which hand drew it.',
    input: z.object({
      clipIds, width: z.number().min(0.001).max(3).optional(), height: z.number().min(0.001).max(3).optional(), fill: hex.optional(), fillTo: hex.nullable().optional(), stroke: stroke.optional(), radius: z.number().min(0).max(999).optional(),
      shape: z.enum([...PLAIN, ...DRAWN.map((m) => m.id)] as [ShapeContent['shape'], ...ShapeContent['shape'][]]).optional().describe('Makes it this one, see add_shape and add_mark.'),
      thickness: z.number().min(0.5).max(300).optional(), drawn: z.number().min(0).max(1).optional().describe('1 is the whole mark. Keyframes on shape.drawn let it draw itself at your own pace.'),
      hand: z.number().int().min(1).max(9999).optional().describe('Another number draws the same mark a little differently.'), alive: z.boolean().optional().describe('The line trembles, as in a film drawn picture by picture.'),
    }),
    run(ctx, input) {
      for (const id of input.clipIds) {
        const { clip } = ctx.clip(id);
        if (!clip.shape) throw new CommandError(`${id} is a ${clip.kind} clip, not a shape.`);
        const was = clip.shape.shape;
        if (was === 'route') {
          if (input.shape || input.hand !== undefined || input.alive !== undefined) throw new CommandError('A route stays a route, and no hand has drawn it.', ctx.actor === 'ai' ? 'set_route changes its line and what travels along it.' : 'Delete it, and draw a mark instead.');
          for (const key of ['thickness', 'drawn'] as const) if (input[key] !== undefined) clip.shape[key] = input[key];
        }
        const plain = PLAIN.find((s) => s === (input.shape ?? was));
        if (plain && PEN.some((key) => input[key] !== undefined)) throw new CommandError(`${id} is a plain shape, and only marks drawn by hand have a pen.`, 'Its outline is "stroke". Give "shape" to turn it into a mark.');
        const named = clip.name === SHAPE_NAMES[was] || clip.name === was;
        if (!plain) changeMark(clip.shape, input as Parameters<typeof changeMark>[1], ctx.seq.width / ctx.seq.height);
        else if (plain !== was) {
          clip.shape.shape = plain;
          if (!FULL.has(was) || !FULL.has(plain)) clip.shape.height = heightOf(plain, clip.shape.width, ctx.seq);
          for (const key of PEN) {
            delete clip.shape[key];
            delete clip.keyframes[`shape.${key}`];
          }
          // No pen, so it cannot draw itself any more either.
          for (const key of ['motionIn', 'motionOut'] as const) {
            const def = motionPreset(clip[key]?.id ?? '');
            if (def && !moveFits(def, clip)) delete clip[key];
          }
        }
        // Its name goes along, unless somebody chose one.
        if (named) clip.name = SHAPE_NAMES[clip.shape.shape];
        for (const key of ['width', 'height', 'fill', 'radius'] as const) if (input[key] !== undefined) (clip.shape as unknown as Record<string, unknown>)[key] = input[key];
        if (input.fillTo === null) delete clip.shape.fillTo;
        else if (input.fillTo) clip.shape.fillTo = input.fillTo;
        if (input.stroke) Object.assign(clip.shape.stroke, input.stroke);
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'add_solid', title: 'Add colour card', group: 'text',
    description: 'Adds a full-frame colour, for backgrounds behind cut-out products, end cards and flashes.',
    input: z.object({ color: hex, at, duration: z.number().min(0.03).max(3600).default(3), trackId: z.string().optional(), role: z.enum(['main', 'broll', 'overlay']).default('main'), mode: z.enum(['place', 'append', 'insert', 'overwrite']).default('place'), beat: beat.optional() }),
    run(ctx, input) {
      const clip = makeClip('solid', { id: ctx.clipId(), name: cardName(input.color), start: ctx.frames(input.at), duration: Math.max(1, ctx.frames(input.duration)), fill: input.color, origin: ctx.actor, ...(input.beat ? { beat: input.beat } : {}) });
      putClip(ctx, clip, { role: input.role, mode: input.mode, ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'add_adjustment', title: 'Add adjustment layer', group: 'text',
    description: 'Adds an empty layer whose colour and effects apply to everything beneath it for a stretch of time. With at 0 and toEnd it lies over the whole video, and still does when that gets longer: right for snow, soft lights or one look for all of it.',
    input: z.object({ at, duration: z.number().min(0.03).max(7200).default(3), toEnd }),
    run(ctx, input) {
      const clip = makeClip('adjustment', { id: ctx.clipId(), name: 'Adjustment', start: ctx.frames(input.at), duration: ctx.lasting(input), origin: ctx.actor });
      const { tracks } = ctx.seq;
      // It has to sit above the picture but below text and captions, or it would grade the type as well.
      const free = tracks.find((t) => t.kind === 'video' && t.name.startsWith('Adjustment') && ctx.canEdit(t) && t.clips.every((c) => clipEnd(c) <= clip.start || c.start >= clipEnd(clip)));
      if (free) insertClip(free, clip);
      else {
        const track = ctx.newTrack('video', { name: 'Adjustment', height: 32 });
        const overlay = tracks.findIndex((t) => t.role === 'overlay' || t.role === 'captions');
        tracks.splice(overlay < 0 ? tracks.filter((t) => t.kind === 'video').length : overlay, 0, track);
        insertClip(tracks.find((t) => t.id === track.id)!, clip);
      }
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'add_captions', title: 'Add captions', group: 'text',
    description: `Writes captions for everything spoken on the timeline, timed to each word. Needs a transcript for the speaking media. Running it again replaces the old captions, so do it after the cut is final. Styles: ${captionList}.`,
    input: z.object({
      preset: captionPresetId.optional().describe('Omit to keep the current style.'),
      maxWords: z.number().int().min(1).max(12).optional(),
      emphasize: z.array(z.string()).max(60).optional().describe('Words to pick out in the accent colour, such as numbers and outcomes.'),
      trackIds: z.array(z.string()).optional().describe('Only caption speech on these tracks.'),
    }),
    run(ctx, input) {
      const words = timelineWords(ctx.project, ctx.seq, ctx.transcripts, input.trackIds);
      if (!words.length) throw new CommandError('Nothing spoken was found on the timeline.', 'Transcribe the speaking media first (transcribe tool), and check that those clips are not muted.');
      const track = captionTrack(ctx);
      const style = styleCaptions(ctx, track, input.preset);
      if (input.maxWords) style.maxWords = input.maxWords;
      const { timed, giveBack } = keepWords(track);
      const byHand = track.clips.filter((c) => c.caption?.byHand && !isSpoken(words, c, ctx.fps));
      track.clips = [];
      const ids = layCaptions(ctx, track, timed(words), style.maxWords);
      giveBack();
      for (const clip of byHand) {
        clearRange(track, clip.start, clipEnd(clip), ctx.fps, ctx.clipId);
        insertClip(track, clip);
      }
      if (input.emphasize?.length) {
        const wanted = new Set(input.emphasize.flatMap((w) => w.toLowerCase().split(/\s+/)).map((w) => w.replace(/[^\p{L}\p{N}%$€£]/gu, '')).filter(Boolean));
        for (const clip of track.clips) for (const word of clip.caption!.words) if (wanted.has(word.text.toLowerCase().replace(/[^\p{L}\p{N}%$€£]/gu, ''))) word.emphasis = true;
      }
      seatCaptions(ctx.project, ctx.seq);
      return { trackId: track.id, captions: ids.length, words: words.length, preset: style.preset };
    },
  }),

  command({
    name: 'write_captions', title: 'Write captions', group: 'text',
    description: 'Creates captions from text and times you supply, for footage without speech. For another language use translate_timeline, which keeps the original as well.',
    input: z.object({ lines: z.array(z.object({ text: z.string().min(1), start: z.number().min(0), end: z.number().min(0) })).min(1).max(2000), preset: captionPresetId.optional(), replace: z.boolean().default(true) }),
    run(ctx, input) {
      const track = captionTrack(ctx);
      styleCaptions(ctx, track, input.preset);
      if (input.replace) track.clips = [];
      for (const line of input.lines) {
        const start = ctx.frames(line.start);
        const end = Math.max(start + 1, ctx.frames(line.end));
        clearRange(track, start, end, ctx.fps, ctx.clipId);
        insertClip(track, makeClip('caption', { id: ctx.clipId(), start, duration: end - start, name: line.text, origin: ctx.actor, caption: { words: retimeWords([{ text: '', start: 0, end: line.end - line.start }], line.text), style: {} } }));
      }
      seatCaptions(ctx.project, ctx.seq);
      return { trackId: track.id, captions: track.clips.length };
    },
  }),

  command({
    name: 'set_caption_style', title: 'Caption style', group: 'text',
    description: `Changes the look of all captions, or only some when clipIds is given: font, size, colours, outline, box, height in the frame (y, to move them higher or lower), animation, how many words show at once. With style only what is named changes. Ready-made looks (preset): ${captionList}. Another number of words at once lays the captions out again; corrections, times, emoji and highlighted words stay. Which words are highlighted: pick_out_words.`,
    input: z.object({ preset: captionPresetId.optional(), style: captionStyle.optional(), clipIds: z.array(z.string()).optional(), reset: z.boolean().default(false).describe('With clipIds: these captions drop their own style and follow the others again.'), keepPages: z.boolean().default(false).describe('Leaves the captions divided as they are, also when the style shows another number of words at once. For subtitles out of a file, and for captions divided by hand.') }),
    run(ctx, input) {
      if (input.style?.font) input.style.font = ctx.font(input.style.font);
      if (input.clipIds?.length) {
        for (const id of input.clipIds) {
          const { clip, track } = ctx.clip(id);
          if (!clip.caption) throw new CommandError(`${id} is not a caption.`);
          if (input.reset) clip.caption.style = {};
          if (input.preset) clip.caption.style = brandedCaptions(input.preset, ctx.project.brand);
          if (input.style) {
            const shared = track.captionStyle ?? captionPreset('punch');
            const before = { ...shared, ...clip.caption.style } as CaptionStyle;
            const merged = restyleCaptions(before, input.style);
            const fields = [...Object.keys(input.style), ...FOLLOWING.filter((key) => merged[key] !== before[key])] as (keyof CaptionStyle)[];
            const own: Partial<CaptionStyle> = { ...clip.caption.style, ...Object.fromEntries(fields.map((k) => [k, merged[k]])) };
            if (input.style.fillTo === null) {
              // Leaving the field out would let the gradient of the other captions through again.
              if (shared.fillTo) own.fillTo = merged.fill;
              else delete own.fillTo;
            }
            clip.caption.style = own;
          }
        }
        return { changed: input.clipIds.length };
      }
      const tracks = ctx.seq.tracks.filter((t) => t.role === 'captions' && ctx.canEdit(t));
      if (!tracks.length) throw new CommandError('There is no caption track.', 'Use add_captions first.');
      for (const track of tracks) {
        const most = track.captionStyle?.maxWords ?? captionPreset('punch').maxWords;
        if (input.preset) setTrackPreset(ctx, track, input.preset);
        if (input.style) track.captionStyle = restyleCaptions(track.captionStyle ?? captionPreset('punch'), input.style);
        // A whole-track restyle should be visible everywhere, so one-off overrides of the same fields go.
        for (const clip of track.clips) if (clip.caption) clip.caption.style = input.preset ? {} : Object.fromEntries(Object.entries(clip.caption.style).filter(([k]) => !(k in (input.style ?? {}))));
        if (track.clips.length && track.captionStyle!.maxWords !== most && !input.keepPages) layAgain(ctx, track);
        if (input.style?.y !== undefined) delete track.captionSeat;
      }
      // Another size may reach into a face, or not any more.
      if (input.preset || TALL.some((key) => input.style?.[key] !== undefined)) seatCaptions(ctx.project, ctx.seq);
      return { changed: tracks.reduce((n, t) => n + t.clips.length, 0) };
    },
  }),

  command({
    name: 'place_captions', title: 'Put captions in the clear', group: 'text',
    description: 'Moves all captions of the sequence higher or lower, to the one place at which they cover faces, other words and the buttons of the apps the least, near where they are now. New captions stand there from the start; this is for later, when somebody moved them or the picture changed. For a height of your own choice use set_caption_style.',
    input: z.object({}),
    run(ctx) {
      const track = captionsOf(ctx.seq);
      if (!track) throw new CommandError('There are no captions yet.', 'Make them first with add_captions.');
      ctx.assertEditable(track);
      const was = track.captionStyle!.y;
      putCaptions(track, captionWish(ctx.project, ctx.seq, track) ?? was, was, false);
      for (const { caption } of track.clips) if (caption) delete caption.style.y;
      seatCaptions(ctx.project, ctx.seq);
      const { y } = track.captionStyle!;
      const covers = captionsInTheWay(ctx.project, ctx.seq, track);
      if (covers > 0.15) ctx.note('There is no height at which the captions keep off everything: this is the best one. Smaller letters or a picture that is less close help.');
      else if (Math.abs(y - was) < 0.002) ctx.note('The captions stand in the best place already.');
      return { y, moved: y !== was };
    },
  }),

  command({
    name: 'set_usual_captions', title: 'Look of new captions', group: 'text',
    description: 'Sets the look that captions are made in from now on: in clips cut from a long recording, in ads, and (brand) wherever else they are added. A style changes the preset and so makes a look of its own. Captions that are there already stay as they are: those are for set_caption_style.',
    input: z.object({
      where: z.array(z.enum(['clips', 'ads', 'brand'])).min(1).max(3), preset: captionPresetId.optional(), style: captionStyle.optional(),
      fromTimeline: z.boolean().default(false).describe('Takes the look the captions of the open timeline have now, and changes that with the style.'),
    }),
    run(ctx, input) {
      const { brand, ad, clip } = ctx.project;
      const track = ctx.seq.tracks.find((t) => t.role === 'captions' && t.clips.length && t.captionStyle);
      const worn = input.fromTimeline ? track && wornCaptions(ctx.project, ctx.seq, track) : undefined;
      if (input.fromTimeline && !worn) throw new CommandError('There are no captions on the open timeline.', 'Give a preset or a style instead.');
      if (!worn && !input.preset && !input.style) throw new CommandError('Nothing to set.', 'Give a preset, a style or both, or fromTimeline.');
      if (input.style?.font) input.style.font = ctx.font(input.style.font);
      const was = clone(brand);
      const chosen = input.where.map((where) => ({ clips: clip.recipe, ads: ad, brand })[where]);
      for (const choice of chosen) {
        const base = worn ? clone(worn) : input.preset ? brandedCaptions(input.preset, brand) : captionsFor(choice, brand);
        chooseCaptions(choice, input.style ? restyleCaptions(base, input.style) : base, brand);
      }
      if (input.where.includes('brand')) followBrand(ctx.project, was);
      return { where: input.where, preset: chosen[0]!.captionPreset, own: !!chosen[0]!.captionStyle };
    },
  }),

  command({
    name: 'edit_caption', title: 'Edit caption', group: 'text',
    description: 'Corrects the wording of one caption, or picks out words by position. Timing is kept, and the correction is remembered when captions are made again.',
    input: z.object({ clipId: z.string(), text: z.string().min(1).max(400).optional(), emphasize: z.array(z.number().int().min(0)).optional().describe('Zero-based word positions to highlight; [] clears.') }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      if (!clip.caption) throw new CommandError(`${input.clipId} is a ${clip.kind} clip, not a caption.`);
      if (input.text !== undefined) reword(ctx, clip, input.text);
      if (input.emphasize) clip.caption.words.forEach((w, i) => { if (input.emphasize!.includes(i)) w.emphasis = true; else delete w.emphasis; });
      return { text: wordsText(clip.caption.words) };
    },
  }),

  command({
    name: 'set_word_times', title: 'Time caption words', group: 'text',
    description: 'Corrects the timing of a caption that is out of sync, by moving the moment at which single words light up: where the transcriber was early or late, for lyrics, or for captions nobody speaks. A word cannot pass its neighbours or leave its caption. Kept when the captions are made again.',
    input: z.object({ clipId: z.string(), words: z.array(z.object({ word: z.number().int().min(0).describe('Its position in the caption, from 0, as get_clip shows it.'), start: at })).min(1).max(100) }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      if (!clip.caption) throw new CommandError(`${input.clipId} is a ${clip.kind} clip, not a caption.`);
      const { words } = clip.caption;
      const wished = new Map(input.words.map((w) => [w.word, w.start - clip.start / ctx.fps]));
      const none = [...wished.keys()].find((i) => !words[i]);
      if (none !== undefined) throw new CommandError(`This caption has no word ${none}.`, `Its ${words.length} words are numbered from 0.`);
      const were = words.map((w) => ({ start: w.start, end: w.end, next: false }));
      were.forEach((w, i) => (w.next = !words[i + 1] || words[i + 1]!.start - w.end < TOUCHING));
      let floor = 0;
      let held = 0;
      words.forEach((word, i) => {
        const wish = wished.get(i);
        if (wish !== undefined) {
          // The next one that stays where it is, with room for those that lie between and move as well.
          const wall = words.findIndex((_, j) => j > i && !wished.has(j));
          const ceiling = (wall < 0 ? framesToSeconds(clip.duration, ctx.fps) : words[wall]!.start) - ((wall < 0 ? words.length : wall) - i) * LEAST_WORD;
          word.start = Math.max(floor, Math.min(wish, ceiling));
          if (Math.abs(word.start - wish) > 0.02) held++;
          const moved = Math.round(((word.moved ?? 0) + word.start - were[i]!.start) * 1000) / 1000;
          if (word.ref && moved) word.moved = moved;
          else delete word.moved;
        }
        floor = word.start + LEAST_WORD;
      });
      words.forEach((word, i) => {
        const until = words[i + 1]?.start ?? Math.max(word.end, word.start + LEAST_WORD);
        word.end = were[i]!.next ? until : Math.min(until, word.start + were[i]!.end - were[i]!.start);
      });
      if (held) ctx.note(held === 1 ? 'One word stopped at its neighbour or at the edge of its caption.' : `${held} words stopped at their neighbours or at the edge of their caption.`);
      return { words: words.map((w, i) => ({ word: i, text: w.text, start: Math.round((clip.start / ctx.fps + w.start) * 1000) / 1000 })) };
    },
  }),

  command({
    name: 'merge_captions', title: 'Join captions', group: 'text',
    description: 'Joins captions that follow each other into one. Every word keeps its own timing.',
    input: z.object({ clipIds: z.array(z.string()).min(2).max(20) }),
    run(ctx, input) {
      const found = [...new Set(input.clipIds)].map((id) => ctx.clip(id)).sort((a, b) => a.clip.start - b.clip.start);
      const { track, clip } = found[0]!;
      if (found.length < 2 || found.some((f) => !f.clip.caption || f.track.id !== track.id)) throw new CommandError('Only captions on the same track can be joined.', 'Give at least two caption clips that follow each other.');
      const last = found[found.length - 1]!.clip;
      if (track.clips.filter((c) => c.start >= clip.start && c.start <= last.start).length !== found.length) throw new CommandError('There is another caption between these.', 'Join that one too.');
      for (const { clip: next } of found.slice(1)) {
        const shift = framesToSeconds(next.start - clip.start, ctx.fps);
        clip.caption!.words.push(...next.caption!.words.map((w) => ({ ...w, start: w.start + shift, end: w.end + shift })));
        clip.duration = clipEnd(next) - clip.start;
        removeClip(track, next.id);
      }
      clip.name = wordsText(clip.caption!.words);
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'fix_words', title: 'Correct words', group: 'text',
    description: 'Corrects words the transcriber got wrong, by media id and word number from get_transcript. Counts everywhere in the project: the transcript, captions that exist and captions made later. An empty text joins a word to the one before it.',
    input: z.object({ words: z.array(z.object({ assetId: z.string(), index: z.number().int().min(0), text: z.string().max(100) })).min(1).max(200) }),
    run(ctx, { words }) {
      const { fixes, sequences } = ctx.project;
      const next = new Map(words.map((w) => [`${ctx.asset(w.assetId).id}:${w.index}`, w.text.trim()]));
      const was = new Map([...new Set([...next.keys()].map(fileOf))].flatMap((id) => correctedWords(ctx.project, id, ctx.transcripts[id]?.words ?? []).map((w) => [`${id}:${w.index}`, w.text] as const)));
      for (const [key, text] of next) {
        const at = key.lastIndexOf(':');
        const heard = ctx.transcripts[key.slice(0, at)]?.words[Number(key.slice(at + 1))]?.text;
        if (needsFix(heard, text, ctx.project.brand.spellings)) fixes[key] = text;
        else delete fixes[key];
      }
      for (const track of Object.values(sequences).flatMap((seq) => seq.tracks)) {
        if (!ctx.canEdit(track)) continue;
        for (const clip of [...track.clips]) {
          if (!clip.caption?.words.some((w) => w.ref && next.has(w.ref))) continue;
          const fixed = correctCaption(clip.caption.words, next, was);
          if (fixed.length) Object.assign(clip, { name: wordsText(fixed), caption: { ...clip.caption, words: fixed } });
          else removeClip(track, clip.id);
        }
      }
      return { words: next.size };
    },
  }),

  command({
    name: 'replace_words', title: 'Find and replace', group: 'text',
    description: 'Finds and replaces wording across captions, titles and graphics, for example to fix how a brand name was transcribed.',
    input: z.object({ find: z.string().min(1).max(200), replace: z.string().max(200), captions: z.boolean().default(true), titles: z.boolean().default(true), remember: z.boolean().default(false).describe('Also write it this way in every future transcript and caption of this project. Use it for names.') }),
    run(ctx, input) {
      let count = 0;
      const swap = swapper(input.find, input.replace, () => count++);
      // The words of captions are coloured one by one, without stars.
      const [find, write] = [unstarred(input.find), unstarred(input.replace)];
      const swapSaid = swapper(find, write, () => count++);
      // Both halves of a scene that was cut show the same one.
      const scenes = new Set<string>();
      for (const track of ctx.editableTracks()) {
        for (const clip of track.clips) {
          if (input.titles && clip.text) {
            const next = swap(clip.text.text);
            if (next !== clip.text.text) retitle(ctx, clip, next);
          }
          if (input.titles && clip.card) changeCard(clip, (card) => rewriteCard(card, swap));
          if (input.titles && clip.sequenceId && !scenes.has(clip.sequenceId)) {
            onScenes.rewrite?.(ctx, clip, swap);
            scenes.add(clip.sequenceId);
          }
          if (input.captions && clip.caption) {
            const old = wordsText(clip.caption.words);
            const next = swapSaid(old);
            if (next !== old) {
              clip.caption.words = retimeWords(clip.caption.words, next);
              clip.name = next;
            }
          }
        }
      }
      if (input.remember && write.trim()) ctx.project.brand.spellings = withSpelling(ctx.project.brand.spellings, find, write);
      if (!count && !input.remember) {
        const titles = input.titles && ctx.actor === 'ai' ? ctx.seq.tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? [])) : [];
        throw new CommandError(
          `"${input.find}" does not appear in ${[input.captions && 'captions', input.titles && 'titles'].filter(Boolean).join(' or ')}.`,
          titles.length ? `The titles say: ${titles.slice(0, 12).map((text) => `"${text.replace(/\s+/g, ' ').slice(0, 80)}"`).join(', ')}.` : '',
        );
      }
      return { replaced: count };
    },
  }),
];
