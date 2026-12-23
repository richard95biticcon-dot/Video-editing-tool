/** The ready-made graphics as things to click or drag. What they are is a table in packages/core/src/cards. */
import { CARDS, CardFields, startValues } from '@cutroom/core';
import type { Element } from './build';

/** Most are at their best once everything on them has happened. This one has only its last word left then. */
const REST: Record<string, number> = { countdown: 0.3 };

const CHART = 'chart graph diagram statistics stats data numbers table spreadsheet percent percentage survey results infographic';
/** Other words people look for them with. */
const WORDS: Record<string, string> = {
  number: `${CHART} count up counter odometer ticker statistic figure amount total milestone`, bars: `${CHART} bar column columns histogram compare comparison ranking poll`,
  line: `${CHART} curve trend growth increase over time timeline progress sales`, ring: `${CHART} pie donut doughnut circle share proportion part of a whole`,
};

export const GRAPHICS: Element[] = CARDS.map(({ id, name, use, fields, whole, seconds }) => ({
  id: `card ${id}`, name, about: use, seconds: seconds(new CardFields(fields, startValues(fields))), rest: REST[id] ?? 0.9, ...(WORDS[id] ? { words: WORDS[id] } : {}), ...(whole ? { whole } : {}), ...(id === 'wave' ? { sound: true } : {}),
  build: (act, { at, seconds: duration, trackId }) => [act('add_card', { template: id, at, duration, ...(trackId ? { trackId } : {}) }).clipId],
}));
