/** Ready-made graphics, and two pictures shown against each other. */
import { z } from 'zod';
import { CARDS, cardFields, cardName, cardSeconds, cardSize, cardTemplate, cardWidth, cardY, changeCard, givenBy, startValues, type CardField, type CardTemplate } from '../cards';
import { makeClip } from '../defaults';
import { fitSize, refScale } from '../layout';
import { captionHeight, keepSafe, safeArea, targetPlatforms, type SafeArea } from '../safe';
import { clipEnd, sequenceDuration } from '../timeline';
import type { Asset, CaptionStyle, CardContent, CardValue, Clip, Sequence } from '../types';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands, putClip } from './edit';
import { graphicsCommands, motions } from './graphics';
import { lookCommands } from './look';
import { at, beat, clipIds, hex, motionIn, motionLoop } from './schemas';

const LOOKS = new Set(['background', 'ink', 'accent', 'font']);
/** One field as the AI reads it: its key, and what may be written there when that is not plain text. */
function described(field: CardField): string {
  const what = {
    text: () => field.hint, number: () => field.type === 'number' && `${field.min} to ${field.max}${field.unit ? ` ${field.unit}` : ''}${field.hint ? `, ${field.hint.replace(/\.$/, '').toLowerCase()}` : ''}`, switch: () => 'true or false',
    choice: () => field.type === 'choice' && field.options.map((o) => o.value).join(', '), picture: () => 'media id of an image, or null', color: () => 'hex', font: () => 'font',
  }[field.type]();
  return what ? `${field.key} (${what})` : field.key;
}
const list = CARDS.map((c) => `${c.id}: ${c.use} Fields: ${c.fields.filter((f) => !LOOKS.has(f.key)).map(described).join(', ')}.`).join('\n');

const templateId = z.enum(CARDS.map((c) => c.id) as [string, ...string[]]);
const fields = z.record(z.string(), z.union([z.string().max(4000), z.number().finite(), z.boolean(), z.null()]));
const cardWide = z.number().min(0.05).max(1).describe('Fraction of the frame. The height follows from what is written.');

function checked(ctx: CommandContext, field: CardField, value: CardValue): CardValue {
  const refuse = (wanted: string): never => {
    throw new CommandError(`"${field.name}" (${field.key}) cannot be ${JSON.stringify(value)?.slice(0, 60)}.`, `It takes ${wanted}.`);
  };
  switch (field.type) {
    case 'text': {
      const text = typeof value === 'number' ? String(value) : (value ?? '');
      return typeof text === 'string' && text.length <= field.max ? text : refuse(`text of up to ${field.max} characters`);
    }
    case 'number':
      return typeof value === 'number' ? Math.min(field.max, Math.max(field.min, value)) : refuse(`a number from ${field.min} to ${field.max}`);
    case 'switch':
      return typeof value === 'boolean' ? value : refuse('true or false');
    case 'choice':
      return field.options.some((o) => o.value === value) ? value : refuse(field.options.map((o) => `${o.value} (${o.name.toLowerCase()})`).join(', '));
    case 'color':
      return hex.safeParse(value).success ? value : refuse('a colour as #rrggbb or #rrggbbaa');
    case 'font':
      return typeof value === 'string' ? ctx.font(value) : refuse('the name of a font');
    case 'picture': {
      if (!value) return null;
      const asset = ctx.asset(String(value));
      return asset.kind === 'image' ? asset.id : refuse(`an image, and "${asset.name}" is not one`);
    }
  }
}

function filled(ctx: CommandContext, template: CardTemplate, values: Record<string, CardValue>): Record<string, CardValue> {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => {
    const field = template.fields.find((f) => f.key === key);
    if (!field) throw new CommandError(`"${template.name}" has no field "${key}".`, `It has ${template.fields.map((f) => f.key).join(', ')}.`);
    return [key, checked(ctx, field, value)];
  }));
}

// ---------------------------------------------------------------------------------------------------------------------
// Before and after

const named = <T extends { name: string }, N extends T['name']>(from: readonly T[], name: N) => from.find((c) => c.name === name) as Extract<T, { name: N }>;
const addClip = named(editCommands, 'add_clip');
const group = named(editCommands, 'link_clips');
const setClip = named(lookCommands, 'set_clip');
const setKeyframes = named(lookCommands, 'set_keyframes');
const addShape = named(graphicsCommands, 'add_shape');
const addText = named(graphicsCommands, 'add_text');

/**
 * Where the line is: it waits, crosses to the middle, lets both pictures be compared, and crosses the rest. It starts
 * and ends just outside the frame. Fractions of the length, and of the way across.
 */
const CROSSING = [[0, -0.01], [0.12, -0.01], [0.4, 0.5], [0.6, 0.5], [0.88, 1.01], [1, 1.01]] as const;
/** When the line passes the middle of each half, which is where the labels are. */
const PASSES = { first: 0.26, second: 0.74 };

/** For each way the line can go: whether it moves sideways, whether it starts at the left or the top, and the turn of the mask that keeps what lies ahead of it. */
const WAYS = {
  right: { sideways: true, forwards: true, turn: 90 }, left: { sideways: true, forwards: false, turn: -90 },
  down: { sideways: false, forwards: true, turn: 180 }, up: { sideways: false, forwards: false, turn: 0 },
} as const;

/** What to show on one side, from a file or from a clip that is on the timeline. */
function sideOf(ctx: CommandContext, id: string): { asset: Asset; from: number } {
  const placed = ctx.project.assets[id] ? null : ctx.seq.tracks.flatMap((t) => t.clips).find((c) => c.id === id);
  if (placed && !placed.assetId) throw new CommandError(`"${placed.name}" is not a picture or a video.`, 'Choose two pictures or videos.');
  const asset = ctx.asset(placed?.assetId ?? id);
  if (asset.kind !== 'image' && asset.kind !== 'video') throw new CommandError(`"${asset.name}" is not a picture or a video.`, 'Choose two pictures or videos.');
  if (!asset.width || !asset.height) throw new CommandError(`The size of "${asset.name}" is not known yet.`, 'It is still being prepared. Try again in a moment.');
  return { asset, from: placed?.sourceIn ?? 0 };
}

/** The style of the captions that are on screen at the same time. */
const captionsWith = (seq: Sequence, { start, duration }: Pick<Clip, 'start' | 'duration'>): CaptionStyle | undefined =>
  seq.tracks.find((t) => !t.hidden && t.clips.some((c) => c.caption && c.start < start + duration && clipEnd(c) > start))?.captionStyle;

/** Between a new graphic and the captions below it. It grows while it is written on, and this has room for two more lines. */
const GAP = 0.04;

/** Where the middle of a new graphic goes: clear of the apps' buttons, and above the captions that are on screen with it. */
function placeFor(seq: Sequence, clip: Clip, area: SafeArea | null): number {
  const tall = cardSize(clip.card!, seq).height / seq.height;
  const y = keepSafe(cardY(cardTemplate(clip.card!.template)!, seq), tall, area);
  const captions = captionsWith(seq, clip);
  if (!captions || y >= captions.y) return y;
  return Math.max(Math.min(y, captions.y - captionHeight(captions, seq) / 2 - GAP - tall / 2), keepSafe(-1, tall, area));
}

export const cardCommands = [
  command({
    name: 'add_card', title: 'Add graphic', group: 'text',
    description: `Adds a ready-made graphic in the brand's colours and font: a comment to reply to, a review, a chat, a countdown. Prefer it to building one from shapes and texts. Everything on it stays editable with set_card. Fields you leave out keep a start value; texts in [square brackets] are blanks that must be filled in. Never invent a review, a comment, a price or a result: use what the user or the product data gives you, and write where it comes from into source. Every card also takes background, ink and accent (hex) and font. Move, turn or resize it with set_clip.\n${list}`,
    input: z.object({
      template: templateId,
      at,
      duration: z.number().min(0.1).max(3600).optional().describe('Seconds. Omit it for as long as the card needs to play out and be read. A sound wave then stays to the end.'),
      fields: fields.default({}),
      x: z.number().min(-1).max(1).default(0),
      y: z.number().min(-1).max(1).optional().describe('Fraction of the frame from its centre, down is positive. Omit it to keep clear of the captions and of the buttons the apps draw.'),
      width: cardWide.optional(),
      in: motionIn.nullable().optional(), out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional(),
      trackId: z.string().optional(),
      beat: beat.optional(),
    }),
    run(ctx, input) {
      const template = cardTemplate(input.template)!;
      const { seq } = ctx;
      const area = safeArea(seq, targetPlatforms(ctx.project));
      const card: CardContent = {
        template: template.id, fields: { ...startValues(template.fields, givenBy(ctx.project)), ...filled(ctx, template, input.fields) },
        width: input.width ?? Math.round(Math.min(cardWidth(template, seq), area ? 1 - 2 * Math.max(area.left, area.right) : 1) * 1000) / 1000,
      };
      const start = ctx.frames(input.at);
      const rest = template.whole ? sequenceDuration(seq) - start : 0;
      const clip = makeClip('card', {
        id: ctx.clipId(), name: cardName(card), start, duration: Math.max(1, input.duration === undefined && rest > 0 ? rest : ctx.frames(input.duration ?? template.seconds(cardFields(card)))), origin: ctx.actor, card,
        ...(template.lifted ? { shadow: { enabled: true, color: '#00000055', blur: 44, x: 0, y: 16 } } : {}), ...(input.beat ? { beat: input.beat } : {}),
      });
      clip.transform.x = input.x;
      clip.transform.y = input.y ?? placeFor(seq, clip, area);
      motions(ctx, clip, { in: input.in === undefined && template.motionIn ? { id: template.motionIn } : input.in, out: input.out, loop: input.loop });
      putClip(ctx, clip, { role: 'overlay', mode: 'place', ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return ctx.describe(clip.id);
    },
  }),

  command({
    name: 'set_card', title: 'Edit graphic', group: 'text',
    description: 'Changes what a ready-made graphic says, shows and looks like. Only the fields you give change; add_card lists them for every template. Move, turn or resize it with set_clip.',
    input: z.object({ clipIds, fields: fields.default({}), width: cardWide.optional() }),
    run(ctx, input) {
      for (const id of input.clipIds) {
        const { clip } = ctx.clip(id);
        const template = clip.card && cardTemplate(clip.card.template);
        if (!clip.card || !template) throw new CommandError(`${id} is a ${clip.kind} clip, not a ready-made graphic.`, clip.kind === 'text' ? 'Use set_text for titles.' : '');
        const values = filled(ctx, template, input.fields);
        const before = cardSeconds(clip.card);
        changeCard(clip, (card) => ({ ...card, fields: { ...card.fields, ...values }, width: input.width ?? card.width }));
        const [needs, lasts] = [cardSeconds(clip.card), ctx.seconds(clip.duration)];
        if (needs > before && needs > lasts + 0.25) ctx.note(`"${clip.name}" lasts ${lasts} seconds and needs ${needs} to play out. Make it longer.`);
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'before_after', title: 'Before and after', group: 'text',
    description: 'Shows two pictures or videos against each other: a line moves across the frame and uncovers "after" where "before" was, stopping in the middle so both can be compared. Made of ordinary clips: two pictures, a mask, a line and two labels. Only for a real difference, filmed or photographed in the same way.',
    input: z.object({
      before: z.string().describe('Media id, or the id of a clip on the timeline to take the picture from.'),
      after: z.string().describe('The same, for the picture that is uncovered.'),
      at,
      duration: z.number().min(1.5).max(60).default(4),
      direction: z.enum(['right', 'left', 'down', 'up']).default('right').describe('Which way the line moves.'),
      labels: z.tuple([z.string().max(40), z.string().max(40)]).default(['Before', 'After']).describe('Empty texts leave the labels out.'),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const said = ctx.notes.length;
      const [before, after] = [sideOf(ctx, input.before), sideOf(ctx, input.after)];
      const room = Math.min(...[before, after].map(({ asset, from }) => (asset.kind === 'video' && asset.duration ? asset.duration - from : Infinity)));
      if (room < 1.5) throw new CommandError('One of the videos is too short to compare.', 'Both need to go on for a second and a half from where they start.');
      const duration = Math.min(input.duration, room);
      const { sideways, forwards, turn } = WAYS[input.direction];
      const time = { at: input.at, duration };
      const picture = ({ asset, from }: ReturnType<typeof sideOf>, role: 'main' | 'broll') =>
        invoke(ctx, addClip, { assetId: asset.id, ...time, role, fit: 'cover', ...(asset.kind === 'video' ? { from, part: 'picture' } : {}) }).clipId;
      const keys = (value: (crossed: number) => number) => CROSSING.map(([t, c]) => ({ t: t * duration, v: value(forwards ? c : 1 - c), ease: 'inOut' as const }));

      const under = picture(after, 'main');
      const over = picture(before, 'broll');
      const { asset } = before;
      const size = fitSize('cover', asset, seq);
      // A mask is measured on the picture, which reaches out of the frame where it does not have the same shape.
      const reach = sideways ? size.width / seq.width : size.height / seq.height;
      invoke(ctx, setClip, { clipIds: [over], mask: { shape: 'linear', x: 0.5, y: 0.5, rotation: turn, feather: 0 } });
      invoke(ctx, setKeyframes, { clipId: over, path: sideways ? 'mask.x' : 'mask.y', keys: keys((c) => 0.5 + (c - 0.5) / reach) });

      const thick = 8 * refScale(seq);
      const line = invoke(ctx, addShape, { shape: 'rect', ...time, fill: givenBy(ctx.project).light, ...(sideways ? { width: thick / seq.width, height: 1 } : { width: 1, height: thick / seq.height }) }).clipId;
      invoke(ctx, setKeyframes, { clipId: line, path: sideways ? 'transform.x' : 'transform.y', keys: keys((c) => c - 0.5) });
      const divider = ctx.clip(line).clip;
      divider.name = 'Line';

      const level = keepSafe(captionsWith(seq, divider) ? -0.3 : 0.3, 0.06, safeArea(seq, targetPlatforms(ctx.project)));
      const label = (text: string, ahead: boolean, from: number, to: number): string[] => {
        const half = ahead === forwards ? 0.25 : -0.25;
        return text.trim() ? [invoke(ctx, addText, { text, at: input.at + from * duration, duration: (to - from) * duration, preset: 'badge', style: { size: 46 }, ...(sideways ? { x: half, y: level } : { x: 0, y: half }), in: { id: 'fade', seconds: 0.2 }, out: { id: 'fade', seconds: 0.2 }, loop: null }).clipId] : [];
      };
      const made = [under, over, line, ...label(input.labels[0], true, 0, PASSES.second), ...label(input.labels[1], false, PASSES.first, 1)];
      invoke(ctx, group, { clipIds: made, action: 'group' });
      // Which track each part went on means nothing to somebody who asked for a comparison.
      ctx.notes.length = said;
      if (duration < input.duration - 0.05) ctx.note(`It is ${ctx.seconds(ctx.frames(duration))} seconds long, all that the shorter video has.`);
      return { clipIds: made, start: input.at, end: ctx.seconds(ctx.frames(input.at) + ctx.frames(duration)) };
    },
  }),
];
