/** Can the logo and the product be seen, and does nothing on a card lie on something else? Words have rules of their own. */
import { clipEnd, isLogo, logoOn, overlap, shotAt, showsOn, type Box, type Clip, type StagedShot } from '@cutroom/core';
import { arrangeCard, cardOf, drawnThere, hidesFace, putRight } from '../clear';
import type { Context, Placed, Rule } from '../context';
import type { Finding } from '../finding';
import { boxOf } from '../layers';
import { listed, quote } from '../say';

/** How much of a logo or a product may be missing before people notice. */
const MISSING = { logo: 0.12, product: 0.06 };
/** How much of the outline of a logo has to be clear. */
const CLEAR = 0.6;

/** The part of a box that lies outside of these edges, 0 to 1, and whether most of that is at the bottom. */
function outside({ cx, cy, width, height }: Box, edges: { left: number; right: number; top: number; bottom: number }): { share: number; below: boolean } {
  const [over, under] = [Math.max(0, edges.top - (cy - height / 2)), Math.max(0, cy + height / 2 - edges.bottom)];
  const beside = Math.max(0, edges.left - (cx - width / 2)) + Math.max(0, cx + width / 2 - edges.right);
  const [tall, wide] = [Math.max(0, height - over - under) / height, Math.max(0, width - beside) / width];
  return { share: 1 - tall * wide, below: under > over };
}

/** A few moments between two frames, for things that move or grow. */
const looksBetween = (from: number, to: number): number[] => [0.25, 0.5, 0.75, 1].map((part) => Math.round(from + part * (to - 1 - from)));
/** The most that lies outside at any of these moments. */
const mostOutside = (c: Context, clip: Clip, edges: Parameters<typeof outside>[1]): number =>
  Math.max(0, ...looksBetween(clip.start, clipEnd(clip)).map((frame) => boxOf(c, clip, frame)).map((box) => (box ? outside(box, edges).share : 0)));

const logos = (c: Context): Placed[] => c.shown.filter(({ clip }) => isLogo(clip, c.project));

const colorOf = ({ ground }: StagedShot): string => (ground.fill ?? '#000000').slice(0, 7);
/** Its outline cannot be told from the card. One that somebody painted has other colours than its file. */
function vanishes({ project }: Context, { assetId, effects }: Clip, card: StagedShot): boolean {
  const tones = project.assets[assetId ?? '']?.tones;
  return !!tones && !tones.ground && !effects.some((e) => e.enabled) && showsOn(tones, colorOf(card)) < CLEAR;
}

const hiddenLogos: Rule = (c) => logos(c).flatMap(({ clip, track }): Finding[] => {
  const box = boxOf(c, clip);
  if (!box) return [];
  const { width, height } = c.seq;
  const base = { severity: 'problem' as const, area: 'picture' as const, at: c.seconds(clip.start), clipIds: [clip.id] };
  if (outside(box, { left: 0, right: width, top: 0, bottom: height }).share > MISSING.logo) {
    return [{ ...base, id: `logo-off-frame:${clip.id}`, title: 'The logo is cut off', detail: 'A part of it lies outside the picture.', ...putRight(c, { clip, track }) }];
  }
  const card = cardOf(c, clip);
  if (card && vanishes(c, clip, card)) {
    const other = logoOn(c.project, colorOf(card));
    return [{
      ...base, id: `logo-lost:${clip.id}`, title: 'The logo can hardly be seen', detail: 'It has nearly the colour of the card it stands on, so nobody would see who this is from.',
      ...(other && other.id !== clip.assetId && !vanishes(c, { ...clip, assetId: other.id }, card) ? c.fix('Use the version for this colour', [{ name: 'replace_media', input: { clipIds: [clip.id], assetId: other.id } }], [track]) : arrangeCard(c, card)),
    }];
  }
  if (!c.area?.placements.length || !(c.short || c.seq.placement)) return [];
  const { share, below } = outside(box, { left: 0, right: width, top: c.area.top * height, bottom: (1 - c.area.bottom) * height });
  if (share <= MISSING.logo) return [];
  return [{ ...base, id: `logo-covered:${clip.id}`, title: 'The logo sits under the app\'s own buttons', detail: `${drawnThere(c, below)} Nobody would see who this is from.`, ...putRight(c, { clip, track }) }];
});

/** Product shots and closing cards on a plain colour. */
const cards = (c: Context): { shot: StagedShot; clip: Clip }[] => c.shown.flatMap(({ clip }) => {
  const shot = clip.kind === 'solid' ? shotAt(c.project, c.seq, clip.start + Math.floor(clip.duration / 2)) : null;
  return shot?.ground.id === clip.id ? [{ shot, clip }] : [];
});

/** Of the smaller of two things, this much may lie on the other one. */
const TOUCHING = 0.1;

const crowded: Rule = (c) => cards(c).flatMap(({ shot, clip }): Finding[] => {
  const { product, logo, lines, button } = shot;
  const things = [
    ...(product ? [{ name: 'the product', clip: product }] : []), ...(logo ? [{ name: 'the logo', clip: logo }] : []),
    ...[...lines, ...(button ? [button] : [])].map((words) => ({ name: quote(words.text?.text ?? words.name, 32), clip: words })),
  ];
  const touch = (one: Clip, other: Clip, frame: number) => {
    const [a, b] = [boxOf(c, one, frame), boxOf(c, other, frame)];
    return !!a && !!b && overlap(a, b) > TOUCHING;
  };
  // Two texts on each other are a finding of their own.
  const pairs = things.flatMap((upper, i) => things.slice(0, i).flatMap((lower) => {
    const [from, to] = [Math.max(upper.clip.start, lower.clip.start), Math.min(clipEnd(upper.clip), clipEnd(lower.clip))];
    const checked = !(upper.clip.text && lower.clip.text) && to - from > c.rate / 3;
    return checked && looksBetween(from, to).some((frame) => touch(upper.clip, lower.clip, frame)) ? [`${upper.name} and ${lower.name}`] : [];
  }));
  if (!pairs.length) return [];
  const said = listed(pairs);
  return [{
    id: `crowded:${clip.id}`, severity: 'problem', area: 'picture', title: 'Things lie on each other', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `On this card ${said} are in the same place.`, ...arrangeCard(c, shot),
  }];
});

const cutProducts: Rule = (c) => cards(c).flatMap(({ shot, clip }): Finding[] => {
  if (!shot.product) return [];
  const { width, height } = c.seq;
  const base = { severity: 'tip' as const, area: 'picture' as const, at: c.seconds(clip.start), clipIds: [shot.product.id] };
  if (mostOutside(c, shot.product, { left: 0, right: width, top: 0, bottom: height }) > MISSING.product) {
    return [{ ...base, id: `product-off-frame:${clip.id}`, title: 'The product is cut off', detail: 'A part of it lies outside the picture. That is fine for a close-up, and a pity on a card that is meant to show it.', ...arrangeCard(c, shot) }];
  }
  if (!c.area?.placements.length || !(c.short || c.seq.placement)) return [];
  // At the bottom the apps may lie on its foot: its name is mostly in the middle.
  if (mostOutside(c, shot.product, { left: 0, right: width, top: c.area.top * height, bottom: height }) <= MISSING.product) return [];
  return [{ ...base, id: `product-covered:${clip.id}`, title: 'The top of the product sits under the app\'s own buttons', detail: drawnThere(c, false), ...arrangeCard(c, shot) }];
});

/** A logo on somebody's face. */
const onFaces: Rule = (c) => logos(c).flatMap(({ clip, track }): Finding[] => {
  if (cardOf(c, clip) || !hidesFace(c, clip)) return [];
  return [{ id: `logo-on-face:${clip.id}`, severity: 'tip', area: 'picture', title: 'The logo lies on a face', at: c.seconds(clip.start), clipIds: [clip.id], detail: 'People look at faces first, so keep them free.', ...putRight(c, { clip, track }) }];
});

export const placeRules: Rule[] = [hiddenLogos, crowded, cutProducts, onFaces];
