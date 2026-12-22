/** The ready-made graphics as things to click or drag. What they are is a table in packages/core/src/cards. */
import { CARDS, CardFields, startValues } from '@cutroom/core';
import type { Element } from './build';

/** Most are at their best once everything on them has happened. This one has only its last word left then. */
const REST: Record<string, number> = { countdown: 0.3 };

export const GRAPHICS: Element[] = CARDS.map(({ id, name, use, fields, whole, seconds }) => ({
  id: `card ${id}`, name, about: use, seconds: seconds(new CardFields(fields, startValues(fields))), rest: REST[id] ?? 0.9, ...(whole ? { whole } : {}), ...(id === 'wave' ? { sound: true } : {}),
  build: (act, { at, seconds: duration, trackId }) => [act('add_card', { template: id, at, duration, ...(trackId ? { trackId } : {}) }).clipId],
}));
