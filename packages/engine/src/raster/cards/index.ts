/** Draws the ready-made graphics. What they are and what can be written on them is in packages/core/src/cards. */
import { TALLEST_CARD, cardFields, stickerOf, type CardContent, type CardFields } from '@cutroom/core';
import { layoutSticker } from '../stickers';
import { bars, line, number, ring } from './charts';
import type { Plan } from './kit';
import { checklist, poll, search, steps } from './lists';
import { countdown, price } from './numbers';
import { chat, comment, notification, review } from './people';
import { wave } from './wave';

const LAYOUTS: Record<string, (card: CardFields, width: number) => Plan> = { comment, review, chat, notification, search, countdown, price, checklist, poll, steps, number, bars, line, ring, wave };

/**
 * `width` and the height of the frame are in reference pixels. More text than the frame has room for makes everything on
 * the card smaller, so that nothing is cut off. Null for a card that only a newer version of the app knows.
 */
export function layoutCard(card: CardContent, width: number, frame: number): Plan | null {
  const sticker = stickerOf(card.template);
  if (sticker) return layoutSticker(sticker, cardFields(card), width);
  const make = LAYOUTS[card.template];
  if (!make) return null;
  for (let shrink = 1; ; shrink *= 0.92) {
    const plan = make(cardFields(card), width / shrink);
    if (plan.height * shrink <= frame * TALLEST_CARD || shrink < 0.4) return { ...plan, shrink };
  }
}

export { paintPlan, type Hear, type Images, type Plan } from './kit';
