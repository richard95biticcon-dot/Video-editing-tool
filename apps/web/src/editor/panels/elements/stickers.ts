/** Stickers as things to click or drag. What there is, is a table in packages/core/src/cards/stickers.ts. */
import { STICKERS, cardSize, cardTemplate, givenBy, makeProject, startValues, stickerTemplate, type Sticker } from '@cutroom/core';
import type { Element } from './build';
import type { Dress } from './store';

/** As large as its card allows, whatever is written on it. */
function zoomOf({ id, width }: Sticker): number {
  const template = cardTemplate(stickerTemplate(id))!;
  const size = cardSize({ template: template.id, fields: startValues(template.fields, givenBy(makeProject('', 'edit'))), width: width / 1080 }, { width: 1080, height: 1080 });
  return 860 / Math.max(size.width, size.height);
}

const ZOOM = new Map(STICKERS.map((sticker) => [sticker.id, zoomOf(sticker)]));

const element = (sticker: Sticker, { style, colors }: Dress): Element => ({
  id: `sticker ${sticker.id}`, name: sticker.name, about: sticker.about, words: `sticker ${sticker.words}`, seconds: 2.5, on: true, zoom: ZOOM.get(sticker.id)!, ground: '#33363e', rest: 0.62,
  build: (act, { at, seconds, trackId, thing }) => [act('add_sticker', { sticker: sticker.id, at, duration: seconds, colors, fields: { style }, ...(trackId ? { trackId } : {}), ...(thing ? { on: thing.box } : {}) }).clipId],
});

const GROUPS: [Sticker['group'], string][] = [['words', 'With your words'], ['buttons', 'Buttons and taps'], ['pointing', 'Pointing'], ['signs', 'Signs']];

export const stickerGroups = (dress: Dress): { id: string; title: string; all: Element[] }[] => GROUPS.map(([id, title]) => ({ id, title, all: STICKERS.filter((s) => s.group === id).map((s) => element(s, dress)) }));
