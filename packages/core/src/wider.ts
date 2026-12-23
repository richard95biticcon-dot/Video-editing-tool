/** Painting more of a scene around a picture until it fills the frame: which shape to ask for, what is painted, and how the result has to lie. */
import { PLACED } from './effects';
import type { Clip } from './types';

interface Size {
  width: number;
  height: number;
}

const shapeOf = ({ width, height }: Size): number => width / height;
/** How far one shape is from another. Twice as wide is as far as half as wide. */
const between = (a: number, b: number): number => Math.abs(Math.log(a / b));

/** What is missing at the edges is too little to be painted. */
const FULL = 0.02;
/** Small enough that nobody sees a line of the background beside the picture. */
const EXACT = 0.001;

export interface Beyond {
  sides: 'above and below' | 'left and right';
  /** How much of the frame it is. */
  share: number;
}

/** What stays empty in the frame when all of a picture is shown. Null when it has the shape of the frame. */
export function beyond(picture: Size, frame: Size): Beyond | null {
  const [own, whole] = [shapeOf(picture), shapeOf(frame)];
  if (!own || !Number.isFinite(own) || between(own, whole) < FULL) return null;
  return own > whole ? { sides: 'above and below', share: 1 - whole / own } : { sides: 'left and right', share: 1 - own / whole };
}

const read = (name: string): number => {
  const [w, h] = name.split(':').map(Number);
  return w && h ? w / h : NaN;
};

/**
 * Which of the shapes on offer to ask for. Often none is exactly that of the frame, and what is too much is cut off when the frame is filled. That
 * has to be something that was painted: around a wide picture the shape has to be at least as upright as the frame, and the other way round.
 */
export function shapeAround(offered: readonly string[], picture: Size, frame: Size): string | null {
  const [own, whole] = [shapeOf(picture), shapeOf(frame)];
  const nearest = offered.filter((name) => read(name)).sort((a, b) => between(read(a), whole) - between(read(b), whole));
  return nearest.find((name) => between(read(name), whole) < EXACT || read(name) < whole === own > whole) ?? nearest[0] ?? null;
}

export interface Lying extends Pick<Clip['transform'], 'x' | 'y' | 'scale' | 'scaleX' | 'scaleY' | 'rotation'>, Pick<Clip, 'fit' | 'crop'> {}

/** How a clip has to lie so that a picture that was painted for the frame fills it, and all that was filmed is seen: in the middle, neither enlarged nor cut. */
export function lieFull({ fit }: Pick<Clip, 'fit'>, picture: Size, frame: Size): Lying {
  // With the exact shape every fit shows the same, so the way the clip had stays for its other takes.
  const exact = between(shapeOf(picture), shapeOf(frame)) < EXACT;
  return { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, crop: { left: 0, top: 0, right: 0, bottom: 0 }, fit: !exact ? 'cover' : fit === 'none' ? 'contain' : fit };
}

/** Whether something is hidden, corrected or shown at one place of the picture. In a wider one that place shows something else. */
export const hasPlaces = ({ mask, effects }: Pick<Clip, 'mask' | 'effects'>): boolean => mask.shape !== 'none' || effects.some((e) => PLACED.has(e.type));
