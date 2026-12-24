/** Clips that lie on something flat in the picture: an app on the screen of a phone, a poster on a wall. */
import { z } from 'zod';
import { CORNERS, foundMoments, isAsSeen, isFollowed, keysFor, overlay, putKeys, seenBetween, shapeSeen, surfaceMoments } from '../follow';
import type { Size } from '../layout';
import { writeProperty } from '../properties';
import { fromSquare, inverted, isSurface, project, quadOf, type Quad } from '../surface';
import type { Clip, FramePoint, Keyframe } from '../types';
import { clone } from '../util';
import { command, CommandError } from './define';
import { naturalOf } from './seeing';

const point = z.object({ x: z.number().min(-3).max(3), y: z.number().min(-3).max(3) });
/** Fractions of the frame. A picture that swims on its screen by a pixel is seen at once. */
const CLOSELY = CORNERS.map(() => 0.0004);
const MOVES: readonly string[] = ['transform.x', 'transform.y', 'transform.scale', 'transform.scaleX', 'transform.scaleY', 'transform.rotation'];

/** What placed a clip in the frame means nothing on a surface, where it is to fill what it lies on. */
function settle(clip: Clip): void {
  Object.assign(clip.transform, { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotation: 0 });
  for (const path of MOVES) delete clip.keyframes[path];
}

const four = z.object({ topLeft: point, topRight: point, bottomRight: point, bottomLeft: point });
const listed = ({ topLeft, topRight, bottomRight, bottomLeft }: z.infer<typeof four>): FramePoint[] => [topLeft, topRight, bottomRight, bottomLeft].map(({ x, y }) => ({ x, y }));

function facing(corners: readonly FramePoint[], canvas: Size): Quad {
  const quad = quadOf(corners, canvas);
  if (!isSurface(quad)) throw new CommandError('These four corners are not a surface that faces the camera.', 'Go around it clockwise from its top left corner. No side may cross another one.');
  return quad;
}

export const surfaceCommands = [
  command({
    name: 'put_on_surface', title: 'Lay on a surface', group: 'clip',
    description: 'Lays a clip on something flat in the picture, seen at an angle: an app on the screen of a phone, a poster on a wall, words on a table. That surface then takes the place of the frame: fit, scale, position and round corners count inside of it. Name the corners as somebody would who holds the thing upright, as fractions of the frame from its centre. The clip stays there while the picture moves; lay_on_thing finds the exact edges and follows them. To change only its corners, call it again. "off" puts the clip back into the frame.',
    input: z.object({
      clipId: z.string(),
      corners: four.optional(),
      aspect: z.number().min(0.1).max(10).optional().describe('Width for one unit of height of the thing itself: 0.46 for most phones, 1.6 for a laptop. Worked out from the corners when it is left out.'),
      off: z.boolean().default(false),
    }),
    run(ctx, { clipId, corners, aspect, off }) {
      const { clip } = ctx.clip(clipId);
      if (clip.kind === 'audio' || clip.kind === 'adjustment' || clip.kind === 'caption') throw new CommandError(`"${clip.name}" cannot lie on something.`, 'It takes a video, a picture, a title, a shape or a graphic.');
      if (off) {
        delete clip.surface;
        for (const path of CORNERS) delete clip.keyframes[path];
        return { clipId, aspect: null };
      }
      const old = clip.surface;
      const now = corners ? listed(corners) : old?.corners.map((p) => ({ ...p }));
      if (!now) throw new CommandError('Nobody said where the surface is.', 'Give its four corners.');
      facing(now, ctx.seq);
      if (!old) settle(clip);
      if (corners) for (const path of CORNERS) delete clip.keyframes[path];
      clip.surface = { corners: now, aspect: aspect ?? old?.aspect ?? 1 };
      if (corners && !aspect) clip.surface.aspect = shapeSeen(clip, ctx.seq);
      return { clipId, aspect: clip.surface.aspect };
    },
  }),

  command({
    name: 'move_corners', title: 'Move the corners', group: 'clip', ai: false,
    description: 'Puts the corners of what a clip lies on somewhere else at one moment. Where they follow something, that is put right for every other moment as well.',
    input: z.object({
      clipId: z.string(), at: z.number().describe('Seconds on the timeline.'), corners: four,
      onwards: z.boolean().default(false).describe('Leaves what was found before that moment as it is.'),
      forget: z.boolean().default(false).describe('With onwards: what was found from that moment on was wrong, and is not kept.'),
    }),
    run(ctx, { clipId, at, corners, onwards, forget }) {
      const { clip } = ctx.clip(clipId);
      const { surface } = clip;
      if (!surface) throw new CommandError(`"${clip.name}" does not lie on anything yet.`, 'Lay it on the thing first.');
      const next = listed(corners);
      const quad = facing(next, ctx.seq);
      const asSeen = isAsSeen(clip, ctx.seq);
      const values = next.flatMap(({ x, y }) => [x, y]);
      const frame = Math.min(clip.duration - 1, Math.max(0, ctx.frames(at) - clip.start));
      if (CORNERS.some((path) => isFollowed(clip.keyframes[path]))) {
        const moments = foundMoments(clip, CORNERS);
        const here = forget ? null : moments[frame];
        if (here) {
          // What is off by some part of the thing is off by the same part of it wherever that goes, near or far.
          const across = (values: readonly number[]) => fromSquare(quadOf([0, 2, 4, 6].map((i) => ({ x: values[i]!, y: values[i + 1]! })), ctx.seq));
          const back = inverted(across(here));
          const places = quad.map(([x, y]) => project(back, x, y));
          putKeys(clip, CORNERS, keysFor(moments.map((now, i) => (onwards && i < frame ? now : now && places.flatMap(([u, v]) => {
            const [x, y] = project(across(now), u, v);
            return [x / ctx.seq.width - 0.5, y / ctx.seq.height - 0.5];
          }))), CLOSELY));
        } else {
          // Nothing was seen there, so it only stays where it is put now until something is.
          const from = onwards ? frame : moments.findLastIndex((m, i) => m !== null && i < frame) + 1;
          const next = forget ? -1 : moments.findIndex((m, i) => m !== null && i > frame);
          const to = next < 0 ? clip.duration : next;
          putKeys(clip, CORNERS, keysFor(moments.map((m, i) => (i >= from && i < to ? values : m)), CLOSELY));
          for (const path of CORNERS) {
            const keys = clip.keyframes[path];
            if (keys) clip.keyframes[path] = keys.flatMap(({ t, v, seen, ease }): Keyframe[] => (t < from || t >= to ? [{ t, v, ease, ...(seen ? { seen } : {}) }] : t === from ? [{ t, v, ease: 'hold' }] : []));
          }
        }
      } else if (CORNERS.some((path) => clip.keyframes[path]?.length)) {
        CORNERS.forEach((path, c) => {
          const keys = clip.keyframes[path];
          const here = keys?.find((k) => k.t === frame);
          if (here) here.v = values[c]!;
          else if (keys?.length) clip.keyframes[path] = [...keys, { t: frame, v: values[c]!, ease: 'inOut' as const }].sort((a, b) => a.t - b.t);
          else writeProperty(clip, path, values[c]!);
        });
      } else {
        surface.corners = next;
      }
      if (asSeen) surface.aspect = shapeSeen(clip, ctx.seq);
      return { clipId };
    },
  }),

  command({
    name: 'follow_surface', title: 'Follow a surface', group: 'clip', ai: false,
    description: 'Keeps a clip on something flat in the footage.',
    input: z.object({
      clipId: z.string().describe('The footage.'),
      onto: z.string().describe('The clip that lies on it.'),
      runs: z.array(z.array(z.object({ t: z.number(), at: z.array(z.number()).length(8) })).min(1)).min(1).max(500),
      goOn: z.boolean().default(false).describe('Keeps it where it was in frames without a new place.'),
    }),
    run(ctx, { clipId, onto, runs, goOn }) {
      const film = ctx.clip(clipId);
      const { clip } = ctx.clip(onto);
      if (!clip.surface) throw new CommandError(`"${clip.name}" does not lie on anything yet.`, 'Lay it on the thing first.');
      const target = clone(clip);
      const moments = surfaceMoments(target, { clip: clone(film.clip), track: clone(film.track), runs, natural: naturalOf(ctx, film.clip) }, ctx.seq, ctx.fps);
      const seen = seenBetween(moments);
      if (!seen) throw new CommandError(`"${clip.name}" is not on screen while the surface is.`, 'Move it to where the surface can be seen.');
      const known = goOn ? foundMoments(target, CORNERS) : [];
      const asSeen = isAsSeen(clip, ctx.seq);
      putKeys(clip, CORNERS, keysFor(overlay(known, moments), CLOSELY));
      if (asSeen) clip.surface.aspect = shapeSeen(clip, ctx.seq);
      return { clipId: onto, from: ctx.seconds(clip.start + seen.first), to: ctx.seconds(clip.start + seen.last + 1) };
    },
  }),
];
