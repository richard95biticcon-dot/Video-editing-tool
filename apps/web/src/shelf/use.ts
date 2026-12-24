/**
 * What it takes to put something from the shelf to use, written as ordinary edits, so that undo and everything after it work as always. The
 * buttons and the copilot both go through here, each with its own way to run an edit.
 */
import { clone, emptyProduct, type BrandKit, type CaptionStyle, type Clip, type ColorGrade, type CommandInput, type Effect, type HeadlineLook, type Product, type SavedEffect, type SavedMotion, type SavedPiece, type SavedTitle } from '@cutroom/core';
import type { Act } from '../editor/panels/elements/build';
import { secondsFor } from '../editor/panels/text/words';

export interface Place {
  /** Seconds on the timeline. */
  at: number;
  trackId?: string;
  mode?: 'place' | 'insert' | 'overwrite';
}

/** Left out, the second colour of a gradient would stay. */
const whole = <T extends { fillTo?: string }>({ fillTo, ...style }: T) => ({ ...style, fillTo: fillTo ?? null });

/** The look of all captions. Where it shows another number of words at once, they are laid out again. */
export function wearCaptions(act: Act, { preset, speakerColors: _people, ...style }: CaptionStyle, keepPages = false): void {
  act('set_caption_style', { preset, style: whole(style), keepPages });
}
export type CaptionPlace = CommandInput<'set_usual_captions'>['where'][number];
/** Captions that are made from now on look like this. */
export const wearUsual = (act: Act, { preset, speakerColors: _people, ...style }: CaptionStyle, where: CaptionPlace): void => void act('set_usual_captions', { where: [where], preset, style: whole(style) });

const within = (n: number, least: number, most: number): number => Math.min(most, Math.max(least, n));
const move = (motion: SavedMotion | undefined, least: number, most: number) => motion ? { id: motion.id, seconds: within(motion.seconds, least, most), strength: motion.strength } : null;
const lookOf = (title: SavedTitle) => ({ width: title.width, style: whole(title.style) });
const movesOf = (title: SavedTitle) => ({ in: move(title.in, 0.05, 5), out: move(title.out, 0.05, 5), loop: move(title.loop, 0.1, 20) });

function pose(act: Act, clipIds: string[], { scale, rotation }: SavedTitle): void {
  if (scale !== undefined || rotation !== undefined) act('set_clip', { clipIds, ...(scale === undefined ? {} : { scale }), ...(rotation === undefined ? {} : { rotation }) });
}

/** A new title in this style. Without words of its own it says what the saved one said. Returns the clip. */
export function putTitle(act: Act, title: SavedTitle, { at, trackId }: Place, text = title.text, seconds = secondsFor(text)): string {
  const { clipId } = act('add_text', { text, at, duration: seconds, x: within(title.x, -1, 1), y: within(title.y, -1, 1), ...lookOf(title), ...movesOf(title), ...(trackId ? { trackId } : {}) } as CommandInput<'add_text'>);
  pose(act, [clipId], title);
  return clipId;
}

/** Titles that are there already keep their words, their place and their length. */
export function wearTitle(act: Act, clipIds: string[], title: SavedTitle): void {
  act('set_text', { clipIds, ...lookOf(title) });
  act('set_motion', { clipIds, ...movesOf(title) } as CommandInput<'set_motion'>);
  pose(act, clipIds, title);
}

/** The headline of the open clip, or of every new one, in the letters and with the movement of a saved title. Its place belongs to the picture it was made for. */
export type HeadlinePlace = 'clip' | 'clips';
export function wearHeadline(act: Act, title: SavedTitle, where: HeadlinePlace): void {
  const { style, width } = lookOf(title);
  const own = { width, style: { ...style, size: sizeOf(title) }, ...movesOf(title) } as CommandInput<'set_headline'>['own'];
  if (where === 'clip') act('set_headline', { own });
  else act('set_clip_settings', { recipe: { headlineLook: { own } } });
}
const sizeOf = ({ style, scale = 1 }: SavedTitle): number => within(Math.round(style.size * scale), 16, 260);

export const wearLook = (act: Act, clipIds: string[], grade: ColorGrade): void => void act('set_color', { clipIds, reset: true, ...clone(grade), enabled: true });

/** On top of the effects the clips have already. */
export function wearEffects(act: Act, clipIds: string[], effects: SavedEffect[]): void {
  for (const { type, enabled, params, keys = {} } of effects) {
    const { added } = act('add_effect', { clipIds, type, params });
    for (const { clipId, effectId } of added) {
      if (!enabled) act('set_effect', { clipId, effectId, enabled });
      for (const [param, list] of Object.entries(keys)) act('set_keyframes', { clipId, path: `effects.${effectId}.${param}`, keys: list });
    }
  }
}

/** Returns its clips. */
export const putPiece = (act: Act, { from, sequences }: SavedPiece, { at, mode = 'place' }: Place): string[] => act('add_piece', { from, sequences, at, mode }).newClipIds;

/** Its logo and fonts have to be in the project. */
export function wearBrand(act: Act, { name, logoAssetId, colors, headingFont, headingWeight, bodyFont, tone, avoid, spellings, website, captionPreset, captionStyle, voiceId, show, learned = [] }: BrandKit): void {
  act('set_brand', clone({ name, logoAssetId, colors, headingFont, headingWeight: headingWeight ?? null, bodyFont, tone, avoid, spellings, website, captionPreset, voiceId, show: show ?? null }));
  if (captionStyle) wearUsual(act, captionStyle, 'brand');
  act('set_learned', { learned: clone(learned) });
}

/** Every field, so that nothing of another product is left in between. Its pictures have to be in the project. */
export const wearProduct = (act: Act, product: Product): void => void act('set_product', { ...emptyProduct(), ...clone(product) });

// ---------------------------------------------------------------------------------------------------------------------
// Whether it is in use

/** The same settings, in whatever order they were written. One that is missing is the same as one that is not set. */
export function alike(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [one, other] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(one), ...Object.keys(other)])].every((key) => alike(one[key], other[key]));
}

/** Every project numbers its people and its proof anew. */
const unnumbered = ({ proof, audiences, ...rest }: Product) => ({ ...rest, proof: proof.map(({ id: _id, ...p }) => p), audiences: audiences.map(({ id: _id, ...a }) => a) });
export const wearsProduct = (now: Product, saved: Product): boolean => alike(unnumbered(now), unnumbered(saved));
export const wearsCaptions = (now: CaptionStyle | undefined, saved: CaptionStyle): boolean => !!now && alike({ ...now, speakerColors: undefined }, { ...saved, speakerColors: undefined });
/** In whatever size and place it is shown. */
export const wearsHeadline = ({ own }: HeadlineLook, title: SavedTitle): boolean =>
  !!own && alike({ ...own, style: { ...own.style, size: 0 } }, { width: title.width, style: { ...title.style, size: 0 }, in: title.in, out: title.out, loop: title.loop });
export const wearsLook = (clips: Clip[], grade: ColorGrade): boolean => clips.length > 0 && clips.every((c) => alike({ ...c.color, enabled: true }, { ...grade, enabled: true }));

/** Where on a clip these effects are, one after the other. -1 when they are not. */
function placeOf(clip: Clip, saved: SavedEffect[]): number {
  const same = (effect: Effect | undefined, { type, enabled, params }: SavedEffect) => effect?.type === type && effect.enabled === enabled && alike(effect.params, params);
  return clip.effects.findIndex((_, start) => saved.every((effect, i) => same(clip.effects[start + i], effect)));
}
export const wearsEffects = (clips: Clip[], saved: SavedEffect[]): boolean => clips.length > 0 && clips.every((c) => placeOf(c, saved) >= 0);
export function takeOffEffects(act: Act, clips: Clip[], saved: SavedEffect[]): void {
  for (const clip of clips) for (const { id } of clip.effects.slice(placeOf(clip, saved)).slice(0, saved.length)) act('remove_effects', { clipIds: [clip.id], effectId: id });
}
