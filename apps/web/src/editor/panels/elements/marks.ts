/** Marks drawn by hand as things to click or drag. How each of them is drawn is in packages/core/src/drawn.ts. */
import { DRAWN, type CommandInput, type DrawnMark } from '@cutroom/core';
import type { Element, Spot } from './build';

/** A picture almost as large as the frame is no thing to go around: something on it is, and only the person knows what. */
function placeFor({ id, use }: DrawnMark, { clipId, words, box }: Spot['thing'] & object): Partial<CommandInput<'add_mark'>> {
  if (use !== 'under' && (box.width > 0.8 || box.height > 0.8)) return { to: { x: box.x, y: box.y } };
  return { around: box, ...(words && id === 'highlighter' ? { behind: clipId } : {}) };
}

export const MARKS: Element[] = DRAWN.map((mark) => ({
  id: mark.id, name: mark.name, about: mark.about, words: mark.words, seconds: 2.5, on: true, zoom: Math.min(2.2, 880 / Math.max(mark.width, mark.height)), ...(mark.id === 'highlighter' ? { page: true } : {}),
  build: (act, { at, seconds, trackId, thing }) => [act('add_mark', { mark: mark.id, at, duration: seconds, ...(trackId ? { trackId } : {}), ...(thing ? placeFor(mark, thing) : {}) }).clipId],
}));
