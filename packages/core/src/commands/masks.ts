/** Clips that show only a part of themselves: inside a layer above, or inside an outline drawn by hand. */
import { z } from 'zod';
import { MASK, momentsOf } from '../follow';
import { boxAround, MOST_POINTS, pointsInMask, seenThrough, windowsOver } from '../inside';
import { clipSize } from '../layout';
import { clipEnd, insertClip, isFree, removeClip } from '../timeline';
import type { Clip, Track } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { clipFromAsset } from './edit';
import { clipIds, fit } from './schemas';
import { naturalOf } from './seeing';

const SHAPES: ReadonlySet<Clip['kind']> = new Set(['text', 'shape', 'image', 'video', 'card', 'sequence']);

/** The track right below a layer, when a picture can lie there and nobody would look for the story on it. Otherwise a new one in between. */
function trackBelow(ctx: CommandContext, track: Track, start: number, end: number): Track {
  const { tracks } = ctx.seq;
  const row = tracks.indexOf(track);
  const below = tracks.slice(0, row).findLast((t) => t.kind === 'video');
  if (below && below.role !== 'main' && below.role !== 'captions' && !below.hidden && ctx.canEdit(below) && isFree(below, start, end)) return below;
  tracks.splice(row, 0, ctx.newTrack('video', { name: 'Inside', height: 36 }));
  return tracks[row]!;
}

export const maskCommands = [
  command({
    name: 'show_inside', title: 'Show inside the layer above', group: 'clip',
    description: 'Shows clips only through the layer on the track right above them: a video inside the letters of a title, a face inside a star. That layer is not seen by itself any more, only its outline and movement count. "around" is the opposite: the letters are punched out of the clip and what lies below it shows through them. "bright" and "dark" go by the light of the layer above, for ink, smoke and light leaks. "off" ends it. Where nothing lies above, all of the clip shows, so a title that grows out of the frame opens the whole picture. To bring a picture into letters in one step use fill_letters.',
    input: z.object({ clipIds, by: z.enum(['shape', 'around', 'bright', 'dark', 'off']) }),
    run(ctx, { clipIds: ids, by }) {
      const through = ids.map((id) => {
        const { clip, track } = ctx.clip(id);
        if (clip.kind === 'audio') throw new CommandError(`"${clip.name}" is sound and has no picture.`);
        if (by === 'off') delete clip.inside;
        else clip.inside = by;
        const above = windowsOver(ctx.seq, clip, track);
        if (by !== 'off' && !above.length) ctx.note(`Nothing lies on the track right above "${clip.name}" at that time, so all of it still shows. Put a title, a shape or a picture there.`);
        return { clipId: id, seenThrough: above.map((c) => ({ clipId: c.id, name: c.name, start: ctx.seconds(c.start), end: ctx.seconds(clipEnd(c)) })) };
      });
      return { changed: through };
    },
  }),

  command({
    name: 'fill_letters', title: 'Picture inside letters', group: 'clip',
    description: 'Shows a video or a picture inside the letters of a title, a shape, a logo or any other see-through layer, for exactly its time. It is laid on the track right below and linked, so both move and are trimmed together. Thick, large letters work best: weight 800 or more, a size of 200 or more, one or two words. A box or shadow behind the words is taken away, because it would be filled as well. What was inside before is replaced.',
    input: z.object({
      clipId: z.string().describe('The title or shape.'),
      assetId: z.string().describe('The video or picture to show in it.'),
      from: z.number().min(0).default(0).describe('Seconds into the video.'),
      fit: fit.default('cover'),
    }),
    run(ctx, input) {
      const { clip: shape, track } = ctx.clip(input.clipId);
      const asset = ctx.asset(input.assetId);
      if (!SHAPES.has(shape.kind)) throw new CommandError(`Nothing can be shown inside "${shape.name}".`, 'It takes a title, a shape or a picture with transparency.');
      if (asset.kind !== 'video' && asset.kind !== 'image') throw new CommandError(`"${asset.name}" is not a picture.`, 'Choose a video or an image.');
      for (const { clip, on } of ctx.seq.tracks.flatMap((on) => on.clips.map((clip) => ({ clip, on })))) {
        const mine = clip.linkId !== undefined && clip.linkId === shape.linkId && seenThrough(ctx.seq, shape, track).some((c) => c.id === clip.id);
        if (mine && ctx.canEdit(on)) removeClip(on, clip.id);
      }
      const seconds = ctx.seconds(shape.duration);
      const from = asset.kind === 'video' ? Math.min(input.from, Math.max(0, (asset.duration ?? 0) - 0.1)) : 0;
      const length = asset.kind === 'video' ? Math.min(seconds, (asset.duration ?? seconds) - from) : seconds;
      if (length < seconds - 0.05) ctx.note(`"${asset.name}" is over after ${length.toFixed(1)} s. From there on the ${shape.kind === 'text' ? 'words show' : 'layer shows'} as before.`);
      const inside = clipFromAsset(ctx, asset, shape.start, { from, seconds: length }, 'picture');
      inside.duration = Math.min(inside.duration, shape.duration);
      Object.assign(inside, { fit: input.fit, inside: 'shape' });
      shape.linkId ??= ctx.newId('lnk');
      inside.linkId = shape.linkId;
      insertClip(trackBelow(ctx, track, inside.start, clipEnd(inside)), inside);
      const style = shape.text?.style;
      if (style && (style.box.mode !== 'none' || style.shadow.enabled)) {
        style.box.mode = 'none';
        style.shadow.enabled = false;
      }
      if (shape.shadow.enabled) shape.shadow.enabled = false;
      return { ...ctx.describe(inside.id), inside: shape.id };
    },
  }),

  command({
    name: 'draw_mask', title: 'Draw a mask', group: 'clip',
    description: 'Cuts a clip out along an outline of any shape, for things that are neither boxes nor ovals. Points go around the thing in order, as fractions of the clip\'s own picture from the top left. A round point is passed in a curve, the others are corners. A mask that follows something keeps following and only gets the new outline.',
    input: z.object({
      clipId: z.string(),
      points: z.array(z.object({ x: z.number().min(-1).max(2), y: z.number().min(-1).max(2), round: z.boolean().optional() })).min(3).max(MOST_POINTS),
      at: z.number().min(0).optional().describe('Timeline seconds at which the points are right. Only needed when the mask moves.'),
      feather: z.number().min(0).max(1).optional().describe('0 is a hard edge.'),
      invert: z.boolean().optional().describe('Hides what is inside instead.'),
    }),
    run(ctx, { clipId, points, at, feather, invert }) {
      const { clip } = ctx.clip(clipId);
      if (clip.kind === 'audio') throw new CommandError(`"${clip.name}" is sound and has no picture.`);
      const outline = points.map(({ x, y, round }) => ({ x, y, ...(round && { round }) }));
      const frame = Math.min(clip.duration - 1, Math.max(0, at === undefined ? 0 : ctx.frames(at) - clip.start));
      const [x, y, width, height, rotation, wide, tall] = momentsOf(clip, [...MASK, 'transform.scaleX', 'transform.scaleY'], undefined, [frame])[0]! as [number, number, number, number, number, number, number];
      const known = clipSize(clip, naturalOf(ctx, clip), ctx.seq);
      // How large a title is only shows when it is drawn. It has about the shape of the frame then, which is close enough for how a curve bends.
      const size = known.width && known.height ? known : ctx.seq;
      const seen = { width: size.width * wide * (1 - clip.crop.left - clip.crop.right), height: size.height * tall * (1 - clip.crop.top - clip.crop.bottom) };
      const moves = clip.mask.shape === 'path' && MASK.some((path) => clip.keyframes[path]?.length);
      const around = boxAround(outline.map((p) => ({ ...p, x: p.x * seen.width, y: p.y * seen.height })));
      const box = moves ? { x, y, width, height, rotation } : { x: around.x / seen.width, y: around.y / seen.height, width: around.width / seen.width, height: around.height / seen.height, rotation: 0 };
      if (!moves) for (const path of MASK) delete clip.keyframes[path];
      Object.assign(clip.mask, moves ? {} : box, { path: pointsInMask(outline, box, seen) });
      Object.assign(clip.mask, { shape: 'path', ...(feather === undefined ? {} : { feather }), ...(invert === undefined ? {} : { invert }) });
      return { clipId, points: outline.length };
    },
  }),
];
