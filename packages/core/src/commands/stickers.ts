/** Stickers: putting one on the picture, on the corner of a thing or beside it, and turning one into another. What there is, is in cards/stickers.ts. */
import { z } from 'zod';
import { overlap, roughBox } from '../boxes';
import { STICKERS, STICKER_MOVES, cardName, cardSize, cardTemplate, cardWidth, changeCard, changeSticker, givenBy, startValues, stickerColors, stickerOf, stickerTemplate, type Sticker, type StickerMove } from '../cards';
import { makeClip } from '../defaults';
import type { Size } from '../layout';
import { keepSafe, safeArea, targetPlatforms, type SafeArea } from '../safe';
import { clipEnd } from '../timeline';
import type { CardContent, Clip } from '../types';
import { fields, filled, placeFor } from './cards';
import { command, CommandError, type CommandContext } from './define';
import { putClip } from './edit';
import { motions } from './graphics';
import type { Thing } from './marks';
import { at, beat, clipIds, motionIn } from './schemas';

const limit = (v: number, low: number, high: number): number => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, v)));

/**
 * Where a sticker goes for a thing in the picture, how much larger or smaller than usual it is there, and whether it is
 * mirrored to point at it. `size` is what it usually measures, all as fractions of the frame.
 */
export function placeSticker({ spot, tip = [0.5, 0.5] }: Sticker, size: Size, thing: Thing, frame: Size, area: SafeArea | null): { x: number; y: number; grow: number; flipX: boolean } {
  // Everything is compared in pixels of the frame, because a fraction of its width is not as long as one of its height.
  const [w, h, thingW, thingH] = [size.width * frame.width, size.height * frame.height, thing.width * frame.width, thing.height * frame.height];
  const [cx, cy] = [thing.x * frame.width, thing.y * frame.height];
  const { left, right, top, bottom } = { left: area?.left ?? 0.03, right: area?.right ?? 0.03, top: area?.top ?? 0.03, bottom: area?.bottom ?? 0.03 };
  const done = (x: number, y: number, grow: number, flipX = false, sides = { left, right, top, bottom }) => ({
    x: limit(x, frame.width * (sides.left - 0.5) + (w * grow) / 2, frame.width * (0.5 - sides.right) - (w * grow) / 2) / frame.width,
    y: limit(y, frame.height * (sides.top - 0.5) + (h * grow) / 2, frame.height * (0.5 - sides.bottom) - (h * grow) / 2) / frame.height, grow, flipX,
  });
  const gap = 0.025 * Math.min(frame.width, frame.height);
  const EDGE = { left: 0.01, right: 0.01, top: 0.01, bottom: 0.01 };
  switch (spot) {
    case 'corner': {
      const grow = limit((Math.min(thingW, thingH) * 0.55) / Math.max(w, h), 0.45, 1);
      // At the top right, unless much of it would hang over the edge there and less on the other side.
      const reach = thingW / 2 + w * grow * 0.4;
      const [over, other] = [cx + reach - frame.width * (0.5 - right), frame.width * (left - 0.5) - (cx - reach)];
      const side = over > w * grow * 0.3 && over > other ? -1 : 1;
      return done(cx + side * (thingW / 2 - w * grow * 0.1), cy - thingH / 2 + h * grow * 0.1, grow);
    }
    case 'over':
      return done(cx, cy, limit(Math.min(thingW / w, thingH / h) * 0.7, 0.5, 1));
    case 'around':
      return done(cx, cy, limit((Math.max(thingW, thingH) * 1.3) / Math.max(w, h), 0.4, 1), false, EDGE);
    case 'beside': {
      const [before, after] = [cx - thingW / 2 + frame.width / 2, frame.width / 2 - cx - thingW / 2];
      const from = before >= after ? -1 : 1;
      const grow = limit((Math.max(before, after) - gap) / w, 0.4, 1);
      return done(cx + from * (thingW / 2 + gap + (w * grow) / 2), cy + (0.5 - tip[1]) * h * grow, grow, from === 1, EDGE);
    }
    case 'above': {
      const room = cy - thingH / 2 + frame.height * (0.5 - top);
      const grow = limit((room - gap) / h, 0.4, 1);
      return done(cx + (0.5 - tip[0]) * w * grow, cy - thingH / 2 - gap - (h * grow) / 2, grow, false, { ...EDGE, top });
    }
  }
}

/** How far from its usual place a sticker looks for room, in widths and heights of its own. The nearest comes first. */
const STEPS = Array.from({ length: 13 }, (_, i) => (i - 6) * 0.36);
const ELSEWHERE = STEPS.flatMap((y) => STEPS.map((x) => ({ x, y }))).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));

/** Where a sticker goes when nobody says where: its usual place, or the nearest one that titles and other graphics leave free meanwhile. */
function freePlace(ctx: CommandContext, clip: Clip, area: SafeArea | null): { x: number; y: number } {
  const { seq } = ctx;
  const usual = placeFor(seq, clip, area);
  const mine = roughBox(ctx.project, seq, clip)!;
  const taken = seq.tracks.filter((t) => !t.hidden).flatMap((t) => t.clips).filter((c) => (c.text || c.card) && c.start < clipEnd(clip) && clipEnd(c) > clip.start).flatMap((c) => roughBox(ctx.project, seq, c) ?? []);
  const [w, h] = [mine.width / seq.width, mine.height / seq.height];
  const most = Math.max(0, 0.48 - w / 2);
  const places = ELSEWHERE.map(({ x, y }) => ({ x: limit(x * w, -most, most), y: limit(keepSafe(usual + y * h, h, area), h / 2 - 0.48, 0.48 - h / 2) }));
  const lies = ({ x, y }: { x: number; y: number }) => taken.reduce((sum, box) => sum + Math.max(0, overlap({ ...mine, cx: seq.width * (0.5 + x), cy: seq.height * (0.5 + y) }, box) - 0.05), 0);
  const [best] = places.map((place) => ({ place, on: lies(place) })).sort((a, b) => a.on - b.on);
  return best!.place;
}

const id = z.enum(STICKERS.map((s) => s.id) as [string, ...string[]]);
const move = z.enum(Object.keys(STICKER_MOVES) as [StickerMove, ...StickerMove[]]).describe('A small movement while it stands. Many also move by themselves; the field "alive" turns that off.');
const list = STICKERS.map((s) => `${s.id}${s.says === undefined ? '' : ' (words)'}: ${s.about}`).join(' ');

/** The sticker a clip is, for an edit that only works on stickers. */
function ofClip(ctx: CommandContext, clipId: string): { clip: Clip; sticker: Sticker } {
  const { clip } = ctx.clip(clipId);
  const sticker = stickerOf(clip.card?.template);
  if (!sticker) throw new CommandError(`"${clip.name}" is not a sticker.`, clip.card ? 'Change what is on it with set_card.' : 'Stickers are put on the picture with add_sticker.');
  return { clip, sticker };
}

export const stickerCommands = [
  command({
    name: 'add_sticker', title: 'Add sticker', group: 'text',
    description: `Puts a sticker on the picture, drawn as a vector, so it is sharp at any size and takes any colour. With "on" it goes to the corner of a thing, or beside it and points at it: look at the frame first. One or two in a video are plenty. Those marked (words) take words of your own; keep them to one to three. Never write a price, an end date or a claim that is not true. Change what it says and its colours with set_card, make it another one with set_sticker, move or resize it with set_clip.\n${list}`,
    input: z.object({
      sticker: id, at, duration: z.number().min(0.1).max(3600).default(2.5),
      words: z.string().max(40).optional(), small: z.string().max(24).optional().describe('A smaller line above the words, for the seal, the badge, the price tag, the coupon and the calendar.'),
      on: z.object({ x: z.number().min(-1).max(1), y: z.number().min(-1).max(1), width: z.number().min(0).max(2), height: z.number().min(0).max(2) }).optional().describe('The thing in the picture it belongs to: its centre from the centre of the frame, and its size, as fractions of the frame.'),
      x: z.number().min(-1).max(1).optional(), y: z.number().min(-1).max(1).optional().describe('Its middle, as fractions of the frame from the centre, when there is no "on".'),
      width: z.number().min(0.03).max(1).optional().describe('Fraction of the frame. Everything on it grows along.'),
      colors: z.enum(['own', 'brand']).default('own').describe('"own": a heart is red, and labels and buttons have the colour of the brand. "brand": all of it has the colours of the brand.'),
      fields: fields.default({}).describe('Anything else set_card can change: color, second, ink, edgeColor (hex), edge (0 to 40 px), style (clean, inked), font, alive.'),
      move: move.optional(), in: motionIn.nullable().optional(), out: motionIn.nullable().optional(),
      trackId: z.string().optional(), beat: beat.optional(),
    }),
    run(ctx, input) {
      const sticker = stickerOf(stickerTemplate(input.sticker))!;
      const template = cardTemplate(stickerTemplate(sticker.id))!;
      const { seq } = ctx;
      const given = givenBy(ctx.project);
      const area = safeArea(seq, targetPlatforms(ctx.project));
      const said = { ...(input.words === undefined ? {} : { words: input.words }), ...(input.small === undefined ? {} : { small: input.small }) };
      const card: CardContent = {
        template: template.id, fields: { ...startValues(template.fields, given), ...(input.colors === 'brand' ? stickerColors(sticker, given, 'brand') : {}), ...filled(ctx, template, { ...said, ...input.fields }) },
        width: input.width ?? cardWidth(template, seq),
      };
      const clip = makeClip('card', {
        id: ctx.clipId(), name: cardName(card), start: ctx.frames(input.at), duration: Math.max(1, ctx.frames(input.duration)), origin: ctx.actor, card,
        shadow: { enabled: true, color: '#00000050', blur: 26, x: 0, y: 10 }, ...(input.beat ? { beat: input.beat } : {}),
      });
      const size = cardSize(card, seq);
      const place = input.on && placeSticker(sticker, { width: size.width / seq.width, height: size.height / seq.height }, input.on, seq, area);
      if (place && input.width === undefined) card.width = Math.round(card.width * place.grow * 1000) / 1000;
      const round = (v: number) => Math.round(v * 10000) / 10000;
      const { x, y } = place ?? (input.x === undefined && input.y === undefined ? freePlace(ctx, clip, area) : { x: input.x ?? 0, y: input.y ?? placeFor(seq, clip, area) });
      Object.assign(clip.transform, { x: round(x), y: round(y), rotation: sticker.tilt ?? 0, flipX: place?.flipX ?? false });
      motions(ctx, clip, { in: input.in === undefined ? { id: template.motionIn! } : input.in, out: input.out, loop: STICKER_MOVES[input.move ?? sticker.move] });
      putClip(ctx, clip, { role: 'overlay', mode: 'place', ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'set_sticker', title: 'Change sticker', group: 'text',
    description: 'Makes stickers another sticker (words and chosen colours go along), dresses them in the colours of the brand or in their own, or gives them another small movement while they stand. For the ids see add_sticker. Words and single colours are changed with set_card.',
    input: z.object({ clipIds, sticker: id.optional(), colors: z.enum(['own', 'brand']).optional(), move: move.optional() }),
    run(ctx, input) {
      const given = givenBy(ctx.project);
      for (const clipId of input.clipIds) {
        const { clip, sticker } = ofClip(ctx, clipId);
        const next = input.sticker ? stickerOf(stickerTemplate(input.sticker))! : sticker;
        changeCard(clip, (old) => {
          const made = next === sticker ? old : changeSticker(old, sticker, next, given);
          return input.colors ? { ...made, fields: { ...made.fields, ...stickerColors(next, given, input.colors) } } : made;
        });
        // What stood askew because that suits the one does not suit every other one.
        if (clip.transform.rotation === (sticker.tilt ?? 0)) clip.transform.rotation = next.tilt ?? 0;
        const moved = input.move ?? (next !== sticker && isUsual(clip, sticker, ctx) ? next.move : undefined);
        if (moved) motions(ctx, clip, { loop: STICKER_MOVES[moved] });
      }
      return { changed: input.clipIds };
    },
  }),
];

/** Whether it still has the movement a new one of its kind has. */
function isUsual({ motionLoop: loop }: Clip, { move }: Sticker, ctx: CommandContext): boolean {
  const usual = STICKER_MOVES[move];
  return usual ? loop?.id === usual.id && loop.duration === ctx.frames(usual.seconds) : !loop;
}
