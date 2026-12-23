/** Draws the stickers. What they are and what can be written on them is in packages/core/src/cards/stickers.ts. */
import type { CardFields, Sticker } from '@cutroom/core';
import type { Plan } from '../cards/kit';
import { Brush } from './brush';
import { BUTTONS } from './buttons';
import { HANDS } from './hands';
import { LABELS, type Draw } from './labels';
import { SIGNS } from './signs';

const DRAWINGS: Record<string, Draw> = { ...LABELS, ...BUTTONS, ...HANDS, ...SIGNS };

/** Pictures a second of what moves on a sticker. */
const RATE = 30;

export function layoutSticker(sticker: Sticker, card: CardFields, width: number): Plan<number> | null {
  const make = DRAWINGS[sticker.id];
  if (!make) return null;
  const made = make({ sticker, words: card.text('words'), small: card.text('small'), main: card.text('color'), second: card.text('second'), ink: card.text('ink'), font: card.text('font') });
  const { period, ends = 0, rest = 0, reach = 0 } = made;
  const moves = card.on('alive') && (period ?? ends) > 0;
  const unit = width / sticker.width;
  const edge = card.number('edge') / unit;
  const inked = card.text('style') === 'inked';
  return {
    width: made.width * unit, height: made.height * unit, reach: card.number('edge') + (reach + (inked ? 14 : 4)) * unit,
    // Rounded to whole pictures, so that what comes round again is not painted again.
    at: (t) => (moves ? Math.round((period ? t % period : Math.min(ends, Math.max(0, t))) * RATE) / RATE : rest),
    draw: (pen, t) => pen.freely((ctx) => {
      ctx.scale(unit, unit);
      if (edge > 0) made.draw(new Brush(ctx, inked, { width: edge, color: card.text('edgeColor') }), t);
      made.draw(new Brush(ctx, inked, null), t);
    }),
  };
}
