/** Edits that rest on what was seen in the picture: things that follow something, and shots that are held still. The app looks, these write it down. */
import { z } from 'zod';
import { sampleKeyframes } from '../ease';
import { defaultParams, sanitizeParams } from '../effects';
import { clipSource } from '../faces';
import { ALONG, MASK, PLACE, ROOMY, SIZES, TOLERANCE, TURN, addStretch, alongMoments, grown, keysFor, maskMoments, momentsOf, overlay, putKeys, seenBetween, spotPaths, spotsOf, type Path, type Run } from '../follow';
import type { Size } from '../layout';
import { animatable, readProperty, writeProperty } from '../properties';
import { STEADY_ZOOM, fitSteady } from '../steady';
import { clipEnd } from '../timeline';
import type { Clip } from '../types';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { at, clipIds, grade } from './schemas';

const share = z.number().min(0).max(1);
const sighting = z.object({ t: z.number(), x: z.number(), y: z.number(), width: z.number().min(0), height: z.number().min(0), turn: z.number() });
const runs = z.array(z.array(sighting).min(1)).min(1).max(2000).describe('Where it was in the film: unbroken stretches, each with the seconds in the file and the place as fractions of the picture.');
const grow = z.number().min(0.5).max(4).default(ROOMY).describe('How much larger than the thing itself.');

const PICTURES: ReadonlySet<Clip['kind']> = new Set(['video', 'image', 'sequence']);

/** The size of what a clip shows, before it is fitted into the frame. */
export function naturalOf(ctx: CommandContext, clip: Clip): Size | null {
  if (clip.kind === 'sequence') return ctx.project.sequences[clip.sequenceId ?? ''] ?? null;
  const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
  return asset ? { width: asset.width, height: asset.height } : null;
}

/** A clip that was looked at, copied so that reading it for every frame is quick, and where the thing is in each of its frames. */
function followed(ctx: CommandContext, clipId: string, found: readonly Run[]) {
  const { clip, track } = ctx.clip(clipId);
  if (!PICTURES.has(clip.kind)) throw new CommandError('Only footage and pictures have something to follow.');
  const now = clone(clip);
  const spots = spotsOf(now, found, ctx.fps);
  const seen = seenBetween(spots.map((s) => (s ? [] : null)));
  if (!seen) throw new CommandError('What was followed is not in the part of the film this clip shows.', 'Mark it again at a moment that is in the clip.');
  const span = { from: ctx.seconds(clip.start + seen.first), to: ctx.seconds(clip.start + seen.last + 1) };
  return { clip, now, track: clone(track), spots, natural: naturalOf(ctx, clip), span };
}

/** Nothing moves in a still picture, so a place in it needs no points in time. */
const place = (clip: Clip, paths: readonly string[], path: Path): void => putKeys(clip, paths, clip.kind === 'image' ? { ...path, keys: paths.map(() => []) } : path);

/** What can be changed in one place only. */
export const correction = grade.pick({ exposure: true, contrast: true, highlights: true, shadows: true, temperature: true, tint: true, saturation: true });

const going = {
  clipId: z.string(), runs, grow, effectId: z.string().optional().describe('Goes on with this one: the new stretches replace what it did in those frames.'),
  shape: z.enum(['oval', 'box']).optional(), softness: share.optional(),
};

/** Lets an effect that works on one place go along with what was found. */
function goAlong(ctx: CommandContext, type: string, { clipId, runs: found, grow: by, effectId, ...look }: { clipId: string; runs: Run[]; grow: number; effectId?: string | undefined; [setting: string]: unknown }) {
  const { clip, now, spots, span } = followed(ctx, clipId, found);
  const before = effectId ? now.effects.find((e) => e.id === effectId) : undefined;
  if (effectId && before?.type !== type) throw new CommandError('The effect that should go on is no longer there.', 'Follow it without going on from an earlier one.');
  const id = effectId ?? ctx.newId('fx');
  if (!before) clip.effects.push({ id, type, enabled: true, params: { ...defaultParams(type), ...sanitizeParams(type, look) } });
  const paths = spotPaths(id);
  const moments = spots.map((spot) => spot && [spot.x, spot.y, spot.width * by, spot.height * by, spot.turn]);
  place(clip, paths, before ? addStretch(now, paths, moments) : keysFor(moments, TOLERANCE, SIZES));
  return { clipId, effectId: id, ...span, points: clip.keyframes[paths[0]!]?.length ?? 0 };
}

export const seeingCommands = [
  command({
    name: 'hide_spot', title: 'Hide and follow', group: 'clip', ai: false,
    description: 'Blurs, pixelates or covers something and moves along with it.',
    input: z.object({ ...going, style: z.enum(['blur', 'pixels', 'solid']).optional(), strength: share.optional() }),
    run: (ctx, input) => goAlong(ctx, 'spot', input),
  }),

  command({
    name: 'correct_spot', title: 'Correct and follow', group: 'clip', ai: false,
    description: 'Changes light and colour in one place of the picture, or everywhere but there, and moves along with it.',
    input: z.object({ ...going, outside: z.boolean().optional(), ...correction.shape }),
    run: (ctx, input) => goAlong(ctx, 'local-color', input),
  }),

  command({
    name: 'follow_with_mask', title: 'Mask follows', group: 'clip', ai: false,
    description: 'Shows only what was followed, or everything but it.',
    input: z.object({ clipId: z.string(), runs, grow, shape: z.enum(['rect', 'ellipse', 'path']).optional().describe('"path" keeps the outline that was drawn.'), feather: share.optional(), invert: z.boolean().optional(), goOn: z.boolean().default(false).describe('Keeps the mask where it was in frames without a new place.') }),
    run(ctx, { clipId, runs: found, grow: by, shape, feather, invert, goOn }) {
      const { clip, now, track, spots, natural, span } = followed(ctx, clipId, found);
      if (shape === 'path' && !now.mask.path) throw new CommandError('No outline was drawn on this clip yet.', 'Draw one first.');
      Object.assign(clip.mask, { shape: shape ?? (goOn && now.mask.shape !== 'none' ? now.mask.shape : 'ellipse'), ...(feather === undefined ? {} : { feather }), ...(invert === undefined ? {} : { invert }) });
      const moments = maskMoments(now, track, spots.map((s) => s && grown(s, by)), natural, ctx.seq, ctx.fps);
      const known = goOn && now.mask.shape !== 'none' ? momentsOf(now, MASK) : [];
      place(clip, MASK, keysFor(overlay(known, moments), TOLERANCE));
      return { clipId, ...span, points: clip.keyframes[MASK[0]]?.length ?? 0 };
    },
  }),

  command({
    name: 'pin_clips', title: 'Pin to the picture', group: 'clip', ai: false,
    description: 'Moves titles, stickers and pictures along with something in the footage below them.',
    input: z.object({
      clipId: z.string().describe('The footage.'), runs, clipIds: clipIds.describe('What goes along.'), at: at.describe('Timeline seconds at which they are in the right place.'),
      size: z.boolean().default(false).describe('Grow and shrink with it.'), turn: z.boolean().default(false).describe('Turn with it.'), goOn: z.boolean().default(false).describe('Keeps their movement in frames without a new place.'),
    }),
    run(ctx, input) {
      const { now, track, spots, natural, span } = followed(ctx, input.clipId, input.runs);
      for (const id of input.clipIds) {
        const { clip } = ctx.clip(id);
        if (id === input.clipId || clip.kind === 'audio' || clip.kind === 'adjustment') throw new CommandError('Only titles, shapes, stickers and pictures can be pinned to something.');
        const target = clone(clip);
        const moments = alongMoments(target, { clip: now, track, spots, natural }, ctx.frames(input.at), { size: input.size, turn: input.turn }, ctx.seq, ctx.fps);
        if (!moments.some(Boolean)) throw new CommandError(`"${clip.name}" is not on screen while the thing is.`, 'Move it to where the thing can be seen.');
        const known = input.goOn ? momentsOf(target, ALONG) : [];
        // A word that trembles by a pixel is seen at once, so these lie closer than a blur has to.
        putKeys(clip, ALONG, keysFor(overlay(known, moments), [PLACE / 2, PLACE / 2, 0.004 * Math.max(0.05, target.transform.scale), TURN / 3]));
      }
      const along = input.clipIds.map((id) => ctx.clip(id).clip);
      return { clipIds: input.clipIds, from: Math.max(span.from, ctx.seconds(Math.min(...along.map((c) => c.start)))), to: Math.min(span.to, ctx.seconds(Math.max(...along.map(clipEnd)))) };
    },
  }),

  command({
    name: 'shift_path', title: 'Move whole path', group: 'clip',
    description: 'Moves a whole animation so that a property has the value v at the time t (seconds from the start of the clip). All its other points go along: positions and angles by the same amount, sizes and scale by the same factor. Use it when something follows its target but sits too high or is too small. set_keyframes would only change one moment.',
    input: z.object({
      clipId: z.string(), path: z.string().describe('As in set_keyframes.'), t: z.number(), v: z.number(),
      onwards: z.boolean().default(false).describe('Leaves everything before that moment as it is, for something that slipped there.'),
    }),
    run(ctx, { clipId, path, t, v, onwards }) {
      const { clip } = ctx.clip(clipId);
      const property = animatable(clip, path);
      const keys = clip.keyframes[path] ?? [];
      if (!property || (!onwards && !keys.length)) throw new CommandError(`"${path}" is not animated on ${clip.id}.`, `Animated on it now: ${Object.keys(clip.keyframes).join(', ') || 'nothing'}.`);
      const frame = ctx.frames(t);
      const rest = readProperty(clip, path) ?? 0;
      const now = sampleKeyframes(keys, frame, rest);
      const grows = /\.(scale|width|height)$/.test(path);
      if (grows && !now) throw new CommandError(`"${clip.name}" has nothing to resize at that moment.`, 'Choose a time at which it can be seen.');
      const moved = (old: number) => Math.min(property.max, Math.max(property.min, grows ? (old * v) / now : old + v - now));
      if (onwards && frame > 0) {
        // It jumps between the frame before and this one. What stood still until now gets the two points that say so.
        const more = !keys.length || keys.some((k) => k.seen) ? { seen: true as const } : {};
        clip.keyframes[path] = [
          ...keys.filter((k) => k.t < frame - 1), { t: frame - 1, v: sampleKeyframes(keys, frame - 1, rest), ease: 'hold', ...more },
          { t: frame, v: moved(now), ease: keys.findLast((k) => k.t <= frame)?.ease ?? 'linear', ...more }, ...keys.filter((k) => k.t > frame).map((k) => ({ ...k, v: moved(k.v) })),
        ];
      } else {
        writeProperty(clip, path, moved(rest));
        for (const key of keys) key.v = moved(key.v);
      }
      return { clipId, path };
    },
  }),

  command({
    name: 'set_steady', title: 'Steady the shot', group: 'clip', ai: false,
    description: 'Holds a shaky shot still by placing every frame a little differently.',
    input: z.object({
      clipIds,
      shake: z.object({ aspect: z.number().positive(), times: z.array(z.number()).min(2), x: z.array(z.number().int()), y: z.array(z.number().int()), turn: z.array(z.number().int()), cuts: z.array(z.number().int()) }).optional().describe('What was measured on the file these clips show.'),
      strength: share.optional(), enabled: z.boolean().optional(),
      remove: z.boolean().default(false),
    }),
    run(ctx, { clipIds: ids, shake, strength, enabled, remove }) {
      const done: { clipId: string; strength: number; zoom: number }[] = [];
      for (const id of ids) {
        const { clip } = ctx.clip(id);
        if (remove) { delete clip.steady; continue; }
        if (clip.kind !== 'video' || !clip.assetId) throw new CommandError('Only video clips can be steadied.');
        const old = clip.steady?.assetId === clip.assetId ? clone(clip.steady) : undefined;
        const measured = shake ?? old?.shake;
        if (!measured) throw new CommandError(`"${clip.name}" was not measured yet.`, 'Measure how it shakes first.');
        const wanted = strength ?? old?.strength ?? 0.5;
        const fit = fitSteady(measured, wanted, clipSource(clip, ctx.fps));
        if (fit.strength < wanted) ctx.note(`"${clip.name}" shakes too much for ${Math.round(wanted * 100)}%. It is steadied by ${Math.round(fit.strength * 100)}%, which already shows it ${Math.round((fit.zoom - 1) * 100)}% closer. The limit is ${Math.round((STEADY_ZOOM - 1) * 100)}%.`);
        clip.steady = { enabled: enabled ?? old?.enabled ?? true, ...fit, assetId: clip.assetId, shake: measured };
        done.push({ clipId: id, ...fit });
      }
      return { steadied: done };
    },
  }),
];
