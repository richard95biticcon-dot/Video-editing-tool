/** Marks drawn by hand: put on the picture to point something out. How they are drawn is in drawn.ts. */
import { z } from 'zod';
import { overlap, roughBox } from '../boxes';
import { apart, givenBy, stickerOf } from '../cards';
import { makeClip } from '../defaults';
import { DRAWN, drawingTime, drawnMark, penStrokes, type DrawnMark } from '../drawn';
import { refScale, type Size } from '../layout';
import { clipEnd, isFree } from '../timeline';
import type { Clip, DrawnShape, Sequence, ShapeContent, Track, Transform } from '../types';
import { command, type CommandContext } from './define';
import { putClip } from './edit';
import { motions, textHeight } from './graphics';
import { at, hex, motionIn, motionLoop, stroke } from './schemas';

export interface Spot {
  /** Fractions of the frame from its centre. */
  x: number;
  y: number;
}
/** A thing in the picture: its centre, and its size as fractions of the frame. */
export interface Thing extends Spot, Size {}

type Placed = Pick<ShapeContent, 'width' | 'height'> & { thickness: number } & Pick<Transform, 'x' | 'y' | 'rotation' | 'flipY'>;
type Wanted = { around?: Thing | undefined; from?: Spot | undefined; to?: Spot | undefined; thickness?: number | undefined; hand?: number | undefined };

const limit = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

/** A mark around something small is drawn with a finer pen, but never as much finer as the thing is smaller. */
const penFor = (mark: DrawnMark, size: number): number => Math.round(mark.thickness * limit(Math.sqrt(size / Math.max(mark.width, mark.height)), 0.55, 1.6) * 2) / 2;

/** Where an arrow in a box of this size begins, and where its tip is. */
function ends(shape: DrawnShape, width: number, height: number, thickness: number, hand: number): { tail: Spot; tip: Spot } {
  const { ink } = penStrokes({ shape, thickness, hand }, width, height)[0]!;
  const [tail, tip] = [ink[0]!, ink[ink.length - 1]!].map(([ax, ay, bx, by]) => ({ x: (ax + bx) / 2, y: (ay + by) / 2 }));
  return { tail: tail!, tip: tip! };
}

/** All of this is in reference pixels from the centre of the frame. */
function arrow(mark: DrawnMark, from: Spot, to: Spot, wanted: Wanted): { width: number; height: number; x: number; y: number; rotation: number; flipY: boolean; thickness: number } {
  const long = Math.max(24, Math.hypot(to.x - from.x, to.y - from.y));
  const thickness = wanted.thickness ?? penFor(mark, long);
  const tall = (width: number) => limit((width * mark.height) / mark.width, thickness * 5, mark.id === 'drawn-arrow' ? thickness * 9 : width);
  let width = long * 1.1;
  let span = ends(mark.id, width, tall(width), thickness, wanted.hand ?? 1);
  // The tip does not lie at the very edge of the box, so the box has to be a little longer than the way.
  for (let i = 0; i < 6; i++) {
    width *= long / Math.max(1, Math.hypot(span.tip.x - span.tail.x, span.tip.y - span.tail.y));
    span = ends(mark.id, width, tall(width), thickness, wanted.hand ?? 1);
  }
  const height = tall(width);
  // Drawn towards the left, a bend would hang down instead of swinging up.
  const flipY = to.x < from.x - 1;
  const own = (p: Spot): Spot => ({ x: p.x - width / 2, y: (p.y - height / 2) * (flipY ? -1 : 1) });
  const [tail, tip] = [own(span.tail), own(span.tip)];
  const turn = Math.atan2(to.y - from.y, to.x - from.x) - Math.atan2(tip.y - tail.y, tip.x - tail.x);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { width, height, thickness, flipY, rotation: (turn * 180) / Math.PI, x: from.x - (tail.x * cos - tail.y * sin), y: from.y - (tail.x * sin + tail.y * cos) };
}

/** Centre and length of what is left of a stretch in a frame that long, a little clear of its edges. */
function inside(centre: number, length: number, frame: number): [centre: number, length: number] {
  const edge = frame * 0.485;
  const [from, to] = [Math.max(-edge, centre - length / 2), Math.min(edge, centre + length / 2)];
  // Most of it lies outside. Then the thing itself does too, and the mark goes where it was asked for.
  return to - from < length * 0.5 ? [centre, length] : [(from + to) / 2, to - from];
}

/** From which side an arrow comes to a thing: the one where the frame has more room for it. */
function comingFrom(mark: DrawnMark, thing: Thing, frame: Size): { from: Spot; to: Spot } {
  const [right, below] = [thing.x > 0 ? -1 : 1, thing.y > 0 ? -1 : 1];
  const [halfW, halfH] = [thing.width / 2, thing.height / 2];
  const room = { x: frame.width / 2 - right * thing.x - halfW, y: frame.height / 2 - below * thing.y - halfH };
  const reach = { x: Math.min(mark.width * 0.85, room.x * 0.8), y: Math.min(mark.width * 0.5, room.y * 0.6) };
  const slope = Math.atan2(halfH + reach.y, halfW + reach.x);
  const gap = 0.06 * Math.min(thing.width, thing.height) + 14;
  return {
    from: { x: thing.x + right * (halfW + reach.x), y: thing.y + below * (halfH * 0.5 + reach.y) },
    to: { x: thing.x + right * (halfW * Math.min(1, Math.cos(slope) * 1.15) + gap), y: thing.y + below * (halfH * Math.sin(slope) * 0.75) },
  };
}

/** Where a mark goes and how large it is drawn, for the thing it is about. */
export function placeMark(mark: DrawnMark, seq: Size, wanted: Wanted): Placed {
  const ref = refScale(seq);
  const frame = { width: seq.width / ref, height: seq.height / ref };
  const spot = (p: Spot): Spot => ({ x: p.x * frame.width, y: p.y * frame.height });
  const round = (v: number, digits = 4) => Math.round(v * 10 ** digits) / 10 ** digits;
  const done = (p: { width: number; height: number; x: number; y: number; thickness: number; rotation?: number; flipY?: boolean }): Placed => ({
    width: round(limit(p.width / frame.width, 0.001, 3)), height: round(limit(p.height / frame.height, 0.001, 3)), x: round(limit(p.x / frame.width, -2, 2)), y: round(limit(p.y / frame.height, -2, 2)),
    rotation: round(p.rotation ?? 0, 1), flipY: p.flipY ?? false, thickness: round(p.thickness, 1),
  });
  const thing = wanted.around && { ...spot(wanted.around), width: wanted.around.width * frame.width, height: wanted.around.height * frame.height };
  if (mark.use === 'point' && (thing || wanted.from || wanted.to)) {
    const own = thing ? comingFrom(mark, thing, frame) : undefined;
    const to = wanted.to ? spot(wanted.to) : own?.to ?? { x: spot(wanted.from!).x + mark.width, y: spot(wanted.from!).y };
    // Without a start it comes from the middle of the frame, where there is most room.
    const back = Math.atan2(-to.y, -to.x || 1);
    const from = wanted.from ? spot(wanted.from) : own?.from ?? { x: to.x + Math.cos(back) * mark.width, y: to.y + Math.sin(back) * mark.width * 0.7 };
    return done(arrow(mark, from, to, wanted));
  }
  if (!thing) return done({ ...(wanted.to ?? wanted.from ? spot((wanted.to ?? wanted.from)!) : { x: 0, y: 0 }), width: mark.width, height: mark.height, thickness: wanted.thickness ?? mark.thickness });

  const size = Math.max(thing.width, thing.height);
  const thickness = wanted.thickness ?? penFor(mark, size);
  /** Around the thing, and still in the frame: a ring around something at the edge is cut short there. */
  const grown = (by: number, more: number) => {
    const [x, width] = inside(thing.x, thing.width * by + thickness * more, frame.width);
    const [y, height] = inside(thing.y, thing.height * by + thickness * more, frame.height);
    return { x, y, width, height, thickness };
  };
  switch (mark.id) {
    case 'circled':
      return done(grown(1.24, 4));
    case 'boxed':
      return done(grown(1.04, 4));
    case 'brackets':
      return done(grown(1.04, 6));
    case 'burst':
      return done(grown(1.5, 7));
    case 'highlighter':
      // The tip of the pen is as high as the words.
      return done({ x: thing.x, y: thing.y, width: thing.width + thing.height * 0.3, height: thing.height, thickness: wanted.thickness ?? thing.height });
    case 'cross':
      // On something long and thin it would close to a pair of lines.
      return done({ x: thing.x, y: thing.y, width: Math.min(thing.width, thing.height * 1.7), height: Math.min(thing.height, thing.width * 1.7), thickness });
    case 'tick': {
      const side = Math.min(thing.width, thing.height) * 0.8;
      return done({ x: thing.x, y: thing.y, width: side * 1.25, height: side, thickness: wanted.thickness ?? penFor(mark, side) });
    }
    case 'sparks': {
      const side = limit(Math.min(thing.width, thing.height) * 0.75, 130, mark.width);
      const pen = wanted.thickness ?? penFor(mark, side);
      // Fanned out over the corner at the top right.
      return done({ x: thing.x + thing.width / 2 + side * 0.22, y: thing.y - thing.height / 2 - side * 0.22, width: side, height: (side * mark.height) / mark.width, rotation: 45, thickness: pen });
    }
    case 'underline':
    case 'double-underline':
    case 'squiggle': {
      const pen = wanted.thickness ?? penFor(mark, thing.width);
      const height = (mark.height / mark.thickness) * pen;
      return done({ x: thing.x, y: thing.y + thing.height / 2 + height / 2 + pen * 0.35, width: thing.width * 1.05, height, thickness: pen });
    }
    default:
      return done(grown(1, 0));
  }
}

/** The track right below another one, where a highlighter lies behind the words it marks. A new one when that is taken. */
function trackBelow(ctx: CommandContext, above: Track, clip: Clip): Track {
  const { tracks } = ctx.seq;
  const index = tracks.indexOf(above);
  const below = tracks[index - 1];
  if (below?.kind === 'video' && below.role === 'overlay' && ctx.canEdit(below) && isFree(below, clip.start, clipEnd(clip))) return below;
  tracks.splice(index, 0, ctx.newTrack('video', { role: 'overlay' }));
  return tracks[index]!;
}

/** The track of the lowest sticker a mark would run over. A ring goes behind it, so that its words can still be read. */
function stickerOver({ project, seq }: CommandContext, clip: Clip): Track | undefined {
  const mine = roughBox(project, seq, clip)!;
  const over = (c: Clip) => !!stickerOf(c.card?.template) && c.start < clipEnd(clip) && clipEnd(c) > clip.start && overlap(roughBox(project, seq, c)!, mine) > 0;
  return seq.tracks.find((t) => t.role === 'overlay' && t.clips.some(over));
}

/** A text marker needs a light colour, or it would hide the words. */
const MARKER = '#ffe14a';

/** About where the words of a title are, for when nobody has looked. */
function wordsBox({ text: title, transform }: Clip, seq: Size): Thing {
  const { text, style, width } = title!;
  const longest = Math.max(...text.replaceAll('*', '').split('\n').map((line) => line.length)) * style.size * (style.uppercase ? 0.66 : 0.54) * refScale(seq);
  const size = transform.scale * transform.scaleX;
  return { x: transform.x, y: transform.y, width: limit((Math.min(width * seq.width, longest) / seq.width) * size, 0.01, 2), height: limit(textHeight({ text: title } as Clip, seq) * size, 0.01, 2) };
}

/** One line of a title takes one pull of the marker, as high as the line. */
function pullFor({ text, transform }: Clip, height: number, seq: Size): number {
  const tall = (height * seq.height) / refScale(seq);
  return tall / Math.max(1, Math.round(tall / (text!.style.size * text!.style.lineHeight * transform.scale)));
}

/** The first colour that the words in front of it can be read on. */
function readableBehind({ text }: Clip, colors: string[]): string {
  const { fill, accent } = text!.style;
  const inks = text!.text.includes('*') ? [fill, accent] : [fill];
  const clear = (color: string) => Math.min(...inks.map((ink) => apart(ink.slice(0, 7), color.slice(0, 7))));
  return colors.find((c) => clear(c) > 0.35) ?? colors.toSorted((a, b) => clear(b) - clear(a))[0]!;
}

/** One pen for the whole video: the colour of the last mark on it. A highlighter is another pen. */
function penColor(seq: Sequence, marker: boolean): string | undefined {
  const marks = seq.tracks.flatMap((t) => t.clips).filter(({ shape }) => drawnMark(shape?.shape) && (shape!.shape === 'highlighter') === marker);
  return marks.toSorted((a, b) => a.start - b.start).at(-1)?.shape?.fill;
}

const spot = z.object({ x: z.number().min(-1).max(1), y: z.number().min(-1).max(1) });
const list = DRAWN.map((m) => `${m.id} (${m.about.replace(/\.$/, '')})`).join('; ');

export const markCommands = [
  command({
    name: 'add_mark', title: 'Draw a mark', group: 'text',
    description: `Draws a mark by hand on the picture, to point something out: an arrow, a circle around a thing, a line under a word. The line draws itself. Say where: "around" is the thing it is about, and the mark is laid around, under or over it, or an arrow comes to it from the side with more room; "from" and "to" place an arrow exactly. Look at the frame first, so that the place is right. One mark at a time is enough. Change it with set_shape and set_clip. Marks: ${list}.`,
    input: z.object({
      mark: z.enum(DRAWN.map((m) => m.id) as [DrawnShape, ...DrawnShape[]]),
      at, duration: z.number().min(0.1).max(3600).default(2.5),
      around: spot.extend({ width: z.number().min(0.01).max(2), height: z.number().min(0.01).max(2) }).optional().describe('The thing in the picture: its centre from the centre of the frame, and its size, as fractions of the frame.'),
      from: spot.optional().describe('Where an arrow starts, as fractions of the frame from its centre.'),
      to: spot.optional().describe('Where the tip of an arrow is, or the middle of any other mark.'),
      color: hex.optional().describe("The colour of the other marks in the video when left out, or the brand's accent for the first one."),
      thickness: z.number().min(0.5).max(300).optional().describe('Pixels when the short side of the frame is 1080. Fits the size when left out.'),
      outline: stroke.optional().describe('A line around the line, so that it reads on a busy picture.'),
      hand: z.number().int().min(1).max(9999).default(1).describe('Another number draws the same mark a little differently.'),
      alive: z.boolean().default(false).describe('The line trembles, as in a film drawn picture by picture.'),
      behind: z.string().optional().describe('Id of a clip it lies behind, such as the title whose words a highlighter marks. A title needs no "around": all of its words are marked.'),
      in: motionIn.nullable().optional().describe('It draws itself when left out.'), out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional(),
      trackId: z.string().optional(),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const mark = drawnMark(input.mark)!;
      const marker = mark.id === 'highlighter';
      const behind = input.behind ? ctx.clip(input.behind) : undefined;
      const words = behind?.clip.text && behind.clip;
      const around = input.around ?? (words && !input.from && !input.to ? wordsBox(words, seq) : undefined);
      const pull = marker && words && around ? pullFor(words, around.height, seq) : undefined;
      const { thickness, x, y, rotation, flipY, ...size } = placeMark(mark, seq, { ...input, around, thickness: input.thickness ?? pull });
      const { accent, dark, light } = givenBy(ctx.project);
      const pen = penColor(seq, marker) ?? (marker && apart(accent, '#000000') < 0.5 ? MARKER : accent);
      const fill = input.color ?? (marker && words ? readableBehind(words, [pen, accent, MARKER, dark, light]) : pen);
      const shape: ShapeContent = { shape: mark.id, ...size, fill, stroke: { color: '#ffffff', width: 0, ...input.outline }, radius: 0, thickness, drawn: 1, hand: input.hand, ...(input.alive ? { alive: true } : {}) };
      const clip = makeClip('shape', { id: ctx.clipId(), name: mark.name, start: ctx.frames(input.at), duration: Math.max(1, ctx.frames(input.duration)), origin: ctx.actor, shape, ...(marker && !behind ? { blend: 'multiply' as const } : {}) });
      Object.assign(clip.transform, { x, y, rotation, flipY });
      const ref = refScale(seq);
      const seconds = drawingTime(penStrokes(shape, (shape.width * seq.width) / ref, (shape.height * seq.height) / ref));
      motions(ctx, clip, { in: input.in === undefined ? { id: 'draw', seconds } : input.in, out: input.out, loop: input.loop });
      const above = behind?.track ?? (input.trackId || mark.use !== 'around' ? undefined : stickerOver(ctx, clip));
      const track = above ? trackBelow(ctx, above, clip) : input.trackId ? ctx.track(input.trackId) : undefined;
      putClip(ctx, clip, { role: 'overlay', mode: 'place', ...(track ? { track } : {}) });
      return ctx.describe(clip.id);
    },
  }),
];
