/** What the cards of the effects panel show. Every one is a tiny project with a single clip that carries the effect, the look or the move. */
import { DEFAULT_TEXT_STYLE, defaultParams, makeClip, makeTrack, neutralGrade, type Asset, type Clip, type ColorGrade, type EffectDef, type MotionPreset, type TextStyle } from '@cutroom/core';
import type { Lut } from '@cutroom/engine';
import { RATE, sceneOf, type Scene, type Still } from '../stage';

export interface Shown {
  scene: Scene;
  /** Seconds, see LivePicture. */
  rest: number;
  length: number;
}

const picture = (duration: number, fields: Partial<Clip> = {}): Clip => makeClip('image', { id: 'clip', assetId: 'still', start: 0, duration, fit: 'cover', ...fields });
const one = (clip: Clip, still: Still, more: Parameters<typeof sceneOf>[2] = {}): Scene => sceneOf([makeTrack('video', { id: 'track', clips: [clip] })], { still }, more);

/** A look on top of the corrections the clip has already, as it would come out. */
export const lookScene = (still: Still, grade: ColorGrade = neutralGrade(), id: string | null = null, lut?: { asset: Asset; table: Lut }): Shown => ({
  scene: one(picture(1, { color: { ...grade, enabled: true, lut: id, lutMix: 1 } }), still, lut ? { lut } : {}), rest: 0, length: 0,
});

interface Demo {
  /** Strong enough to be seen on a card; the clip gets the default. */
  params?: Record<string, number | string | boolean>;
  /** The setting that comes up from nothing while the pointer is on the card. */
  sweep?: readonly [key: string, from: number, to: number];
  /** For effects that move by themselves: how long to play, and the moment that shows them best. */
  seconds?: number;
  rest?: number;
  /** Closer to the picture and only on its right half, for effects that live in the detail. */
  zoom?: number;
  /** What is wrong with the picture, for effects that take it out. */
  fault?: { type: string; params: Record<string, number | string | boolean> };
}

export const DEMOS: Record<string, Demo> = {
  blur: { sweep: ['amount', 0, 55] },
  'motion-blur': { sweep: ['amount', 0, 190] },
  'zoom-blur': { sweep: ['amount', 0, 0.5] },
  'tilt-shift': { params: { size: 0.2, y: 0.46 }, sweep: ['amount', 0, 90] },
  sharpen: { sweep: ['amount', 0, 3], zoom: 3 },
  denoise: { params: { amount: 0.9 }, zoom: 3, sweep: ['amount', 0, 0.9], fault: { type: 'grain', params: { amount: 0.5, size: 1.5 } } },
  skin: { params: { size: 24 }, sweep: ['amount', 0, 1], zoom: 3 },
  lens: { sweep: ['amount', 0, 0.9] },
  spot: { params: { style: 'pixels', width: 0.5, height: 0.6 }, sweep: ['strength', 0, 0.9] },
  'local-color': { params: { outside: true, saturation: -0.6, x: 0.5, y: 0.45, width: 0.4, height: 0.5 }, sweep: ['exposure', 0, -1.8] },
  glow: { params: { radius: 110, threshold: 0.55 }, sweep: ['amount', 0, 1.5] },
  vignette: { params: { size: 0.5 }, sweep: ['amount', 0, 0.95] },
  'light-leak': { params: { amount: 1.1, speed: 0.8 }, seconds: 5, rest: 1.2 },
  flash: { params: { amount: 0.9, period: 1 }, seconds: 3, rest: 0.1 },
  snow: { params: { amount: 0.8, size: 2 }, seconds: 5, rest: 1 },
  rain: { params: { amount: 1 }, seconds: 3, rest: 0.6 },
  mist: { params: { amount: 1, height: 1, speed: 3 }, seconds: 6, rest: 1 },
  confetti: { params: { amount: 0.8, size: 2 }, seconds: 5, rest: 1.2 },
  sparkle: { params: { amount: 0.7, size: 2.2 }, seconds: 5, rest: 1.4 },
  lights: { params: { amount: 0.8, size: 1.3, speed: 2 }, seconds: 6, rest: 1 },
  embers: { params: { amount: 1, size: 2.6 }, seconds: 5, rest: 1 },
  dust: { params: { amount: 1, size: 2.4, speed: 2 }, seconds: 6, rest: 1 },
  mono: { sweep: ['amount', 0, 1] },
  duotone: { sweep: ['amount', 0, 1] },
  posterize: { sweep: ['levels', 24, 4] },
  halftone: { params: { size: 44 }, sweep: ['amount', 0, 1] },
  invert: { sweep: ['amount', 0, 1] },
  pixelate: { sweep: ['size', 2, 90] },
  'rgb-split': { sweep: ['amount', 0, 45] },
  glitch: { params: { amount: 0.9, speed: 1.4 }, seconds: 4, rest: 0.4 },
  wave: { params: { amount: 48, length: 420 }, seconds: 4, rest: 0.3 },
  bulge: { sweep: ['amount', 0, 0.75] },
  mirror: {},
  kaleidoscope: { sweep: ['angle', 0, 60] },
  grain: { params: { amount: 1, size: 6 }, seconds: 3, rest: 0 },
  vhs: { params: { amount: 1 }, seconds: 4, rest: 0.5 },
  'old-film': { params: { amount: 1 }, seconds: 4, rest: 0.7 },
  shake: { params: { amount: 60, speed: 8 }, seconds: 2, rest: 0 },
  handheld: { params: { amount: 60 }, seconds: 8, rest: 0 },
  letterbox: { sweep: ['size', 0, 0.14] },
  rounded: { params: { radius: 120 }, sweep: ['inset', 0, 110] },
};

/** Seconds the setting takes to come up, and how long it stays. */
const UP = 0.7;
const STAY = 1.1;

export function effectScene({ id }: EffectDef, still: Still): Shown {
  const { params, sweep, seconds, rest = 0, zoom, fault } = DEMOS[id] ?? {};
  const length = sweep ? UP + STAY : (seconds ?? 0);
  const frames = Math.max(1, Math.round(length * RATE));
  const wrong = fault ? [{ id: 'fault', enabled: true, ...fault }] : [];
  const clip = picture(frames, {
    effects: [...wrong, { id: 'fx', type: id, enabled: true, params: { ...defaultParams(id), ...params } }],
    ...(sweep ? { keyframes: { [`effects.fx.${sweep[0]}`]: [{ t: 0, v: sweep[1], ease: 'inOut' }, { t: Math.round(UP * RATE), v: sweep[2], ease: 'linear' }] } } : {}),
  });
  const shown = { rest: sweep ? UP : rest, length };
  if (!zoom) return { scene: one(clip, still), ...shown };
  const plain = picture(frames, { id: 'plain', effects: wrong });
  plain.transform.scale = zoom;
  clip.transform.scale = zoom;
  clip.crop.left = 0.5;
  return { scene: sceneOf([makeTrack('video', { id: 'under', clips: [plain] }), makeTrack('video', { id: 'track', clips: [clip] })], { still }), ...shown };
}

export type Slot = 'in' | 'out' | 'loop' | 'camera';
/** Seconds the picture rests between two rounds. */
const PAUSE = 0.9;
const BACKGROUND = '#25272d';

/** Two words of a title in its own style, as large as the card allows. */
export function wordsOf(text: string, style: TextStyle = DEFAULT_TEXT_STYLE): NonNullable<Clip['text']> {
  const lines = text.replaceAll('*', '').split(/\s+/).filter(Boolean).slice(0, 2);
  const longest = Math.max(1, ...lines.map((line) => line.length));
  return { text: lines.join('\n'), width: 1, style: { ...style, size: Math.min(300, 1900 / longest), align: 'center' } };
}

function mover(preset: MotionPreset, duration: number, title: Clip | undefined): Clip {
  if (preset.needs === 'mark') return makeClip('shape', { id: 'clip', start: 0, duration, shape: { shape: 'curved-arrow', width: 0.62, height: 0.46, thickness: 44, drawn: 1, fill: '#f2f3f5', stroke: { color: '#000000', width: 0 }, radius: 0 } });
  if (title?.text || preset.needs === 'letters') return makeClip('text', { id: 'clip', start: 0, duration, text: title?.text ? wordsOf(title.text.text, title.text.style) : wordsOf('like this') });
  const clip = picture(duration, { radius: 70, fit: 'contain' });
  clip.transform.scale = 0.64;
  return clip;
}

/** Camera moves on a card are twice as strong as on a clip, or nobody would see them at this size. */
function cameraScene(preset: MotionPreset, still: Still): Shown {
  const move = (seconds: number, start = 0) => picture(seconds * RATE, { id: 'moved', start: start * RATE, motionLoop: { id: preset.id, duration: seconds * RATE, strength: 2 } });
  const track = (clips: Clip[], rest: number, length: number): Shown => ({ scene: sceneOf([makeTrack('video', { id: 'track', clips })], { still }), rest, length });
  // A punch in happens on a cut, so the wider shot has to come first.
  if (preset.id === 'punch-in') return track([picture(0.8 * RATE, { id: 'before' }), move(1, 0.8)], 0.8, 1.8);
  return track([move(2.4)], preset.id === 'pull-out' ? 0 : 2.4 - 1 / RATE, 2.4);
}

/** `title` is the clip to be moved when that is text. */
export function motionScene(preset: MotionPreset, slot: Slot, still: Still, title?: Clip): Shown {
  if (slot === 'camera') return cameraScene(preset, still);
  const { id, seconds } = preset;
  const length = slot === 'loop' ? seconds * Math.max(1, Math.ceil(2 / seconds)) : seconds + PAUSE;
  const move = { id, duration: Math.round(seconds * RATE), strength: slot === 'loop' ? 2 : 1 };
  const clip = { ...mover(preset, Math.round(length * RATE), title), ...(slot === 'loop' ? { motionLoop: move } : slot === 'in' ? { motionIn: move } : { motionOut: move }) };
  const rest = slot === 'loop' ? seconds * 0.2 : slot === 'in' ? seconds * 0.35 : length - seconds * 0.4;
  return { scene: one(clip, still, { sequence: { background: BACKGROUND } }), rest, length };
}
