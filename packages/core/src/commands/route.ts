/** Ways over a map or a photo. Where their line runs is in route.ts. */
import { z } from 'zod';
import { apart, givenBy } from '../cards';
import { makeClip } from '../defaults';
import { SHAPE_NAMES } from '../drawn';
import { routeBox, routeDrawn, routeLine } from '../route';
import type { Clip, RouteContent, Sequence, ShapeContent } from '../types';
import { command, CommandError } from './define';
import { putClip } from './edit';
import { motions } from './graphics';
import { at, hex, motionIn, stroke, toEnd } from './schemas';

const places = z.array(z.object({ x: z.number().min(-1).max(1), y: z.number().min(-1).max(1) })).min(2).max(40).describe('In the order they are reached, as fractions of the frame from its centre.');
const look = {
  way: z.enum(['curved', 'straight', 'arch']).optional().describe('Between two places: bent softly through all of them, straight, or an arch as flights are drawn. An arch for two places and curved for more when left out.'),
  line: z.enum(['solid', 'dashed', 'dotted']).optional(),
  stops: z.boolean().optional().describe('A dot at every place the line has reached.'),
  ahead: z.boolean().optional().describe('What is still ahead can be seen faintly from the start.'),
  traveller: z.enum(['none', 'dot', 'plane', 'car', 'train', 'boat', 'pin']).optional().describe('Travels at the head of the line.'),
};

/** When the line reaches each place, in seconds of the timeline. That is the moment for a name to appear. */
function arrivals({ shape, motionIn, start }: Clip, seq: Sequence, seconds: (frames: number) => number): number[] {
  const line = routeLine(shape!.route!, shape!.width * seq.width, shape!.height * seq.height);
  const lasts = motionIn?.id === 'draw' ? motionIn.duration : 0;
  return line.at.map((gone) => Math.round(seconds(start + routeDrawn(gone) * lasts) * 100) / 100);
}

export const routeCommands = [
  command({
    name: 'add_route', title: 'Draw a route', group: 'text',
    description: 'Draws a way over a map or a photo: a line from place to place that draws itself, with something travelling along it, such as a plane. For journeys, deliveries, tours and where something comes from. Look at the frame first, so that the places are right. Names are titles of their own: add_text beside a place, at the second the line arrives there, which the answer says. To zoom into the map together with the route, put both into one with nest_clips first. Change it with set_route, and its colour, thickness and outline with set_shape.',
    input: z.object({
      places, at, duration: z.number().min(0.2).max(3600).default(5), toEnd, ...look,
      color: hex.optional().describe("The brand's accent when left out."),
      thickness: z.number().min(0.5).max(300).default(12).describe('Pixels when the short side of the frame is 1080.'),
      outline: stroke.optional().describe('A line around it, so that it reads on a busy map. White or dark when left out.'),
      in: motionIn.nullable().optional().describe('It draws itself when left out, and is there at once with null.'), out: motionIn.nullable().optional(),
      trackId: z.string().optional(),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const { accent } = givenBy(ctx.project);
      const { places: within, x, y, ...size } = routeBox(input.places);
      const fill = input.color ?? accent;
      const route: RouteContent = { places: within, way: input.way ?? (within.length === 2 ? 'arch' : 'curved'), line: input.line ?? 'dashed', stops: input.stops ?? true, ahead: input.ahead ?? false, traveller: input.traveller ?? 'plane' };
      const edge = { color: apart(fill.slice(0, 7), '#ffffff') > 0.3 ? '#ffffff' : '#17181b', width: Math.round(input.thickness * 0.35 * 2) / 2, ...input.outline };
      const shape: ShapeContent = { shape: 'route', ...size, fill, stroke: edge, radius: 0, thickness: input.thickness, drawn: 1, route };
      const clip = makeClip('shape', { id: ctx.clipId(), name: SHAPE_NAMES.route, start: ctx.frames(input.at), duration: ctx.lasting(input), origin: ctx.actor, shape });
      Object.assign(clip.transform, { x, y });
      const lasts = Math.min(5, 1.4 + (within.length - 1) * 0.8, ctx.seconds(clip.duration) * 0.7);
      motions(ctx, clip, { in: input.in === undefined ? { id: 'draw', seconds: Math.round(lasts * 10) / 10 || 0.1 } : input.in, out: input.out });
      putClip(ctx, clip, { role: 'overlay', mode: 'place', ...(input.trackId ? { track: ctx.track(input.trackId) } : {}) });
      return { ...ctx.describe(clip.id), arrives: arrivals(ctx.clip(clip.id).clip, seq, (f) => ctx.seconds(f)) };
    },
  }),

  command({
    name: 'set_route', title: 'Edit the route', group: 'text',
    description: 'Changes a route made with add_route: its places, how the way between them runs, the kind of line, the dots at the places, and what travels along it.',
    input: z.object({ clipIds: z.array(z.string()).min(1), places: places.optional().describe('All of its places in order, as fractions of the frame from its centre. Only for one route at a time.'), ...look }),
    run(ctx, { clipIds, places: spots, ...changes }) {
      if (spots && clipIds.length > 1) throw new CommandError('Every route has places of its own.', 'Change them one at a time.');
      const routes = clipIds.map((id) => ctx.clip(id).clip);
      for (const clip of routes) {
        const route = clip.shape?.route;
        if (!route) throw new CommandError(`"${clip.name}" is not a route.`, ctx.actor === 'ai' ? 'add_route draws one.' : 'Draw one with "Route" under Elements.');
        for (const [key, value] of Object.entries(changes)) if (value !== undefined) Object.assign(route, { [key]: value });
        if (!spots) continue;
        const moved = Object.keys(clip.keyframes).some((path) => path.startsWith('transform.') || path === 'shape.width' || path === 'shape.height');
        if (moved) throw new CommandError('This route moves by itself, so its places cannot be moved one by one.', ctx.actor === 'ai' ? 'Take its keyframes for place and size off with remove_keyframes first.' : 'Take its keyframes for place and size off first.');
        const { places: within, x, y, ...size } = routeBox(spots);
        const { transform, shape } = clip;
        // It lies where the places are now. What had been scaled up keeps the line it had then.
        shape!.thickness = Math.min(300, (shape!.thickness ?? 12) * transform.scale);
        shape!.stroke.width = Math.min(80, shape!.stroke.width * transform.scale);
        Object.assign(shape!, size);
        Object.assign(transform, { x, y, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, anchorX: 0.5, anchorY: 0.5, flipX: false, flipY: false });
        route.places = within;
      }
      return { changed: clipIds, arrives: arrivals(routes[0]!, ctx.seq, (f) => ctx.seconds(f)) };
    },
  }),
];
