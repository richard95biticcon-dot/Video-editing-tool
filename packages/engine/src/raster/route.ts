/** Paints a way over a map: its line as far as it is drawn, a dot at every place it has reached, and what travels along it. */
import { alongRoute, routeGone, routeLine, type RouteContent, type RouteLine, type ShapeContent } from '@cutroom/core';
import { inkOf } from './ink';
import { limitScale, sheet, type Painted } from './text';

type Context = OffscreenCanvasRenderingContext2D;
type Vehicle = Exclude<RouteContent['traveller'], 'none' | 'dot'>;

/** Each in a square of 100 around the point where it is, facing right. What lies on top of the body has the colour of the outline. */
const VEHICLES: Record<Vehicle, { body: string; on?: string; /** Seen from above it turns with the way. From the side it only tilts, and from the front it stands upright. */ seen: 'above' | 'side' | 'front' }> = {
  plane: { seen: 'above', body: 'M50 0C50-4 44-7 36-7L15-7L-9-46L-20-46L-8-7L-31-6L-41-19L-49-19L-43 0L-49 19L-41 19L-31 6L-8 7L-20 46L-9 46L15 7L36 7C44 7 50 4 50 0Z' },
  car: {
    seen: 'side', body: 'M-47 12L-47-1C-47-7-43-9-37-10L-28-11L-16-26C-14-29-11-30-7-30L12-30C16-30 19-29 22-26L34-10L43-8C47-7 49-4 49 1L49 12L39 12A11 11 0 0 1 17 12L-15 12A11 11 0 0 1-37 12ZM-34 12A8 8 0 1 0-18 12A8 8 0 1 0-34 12ZM20 12A8 8 0 1 0 36 12A8 8 0 1 0 20 12Z',
    on: 'M-18-11L-10-23L0-23L0-11ZM6-11L6-23L13-23L23-11Z',
  },
  train: {
    seen: 'side', body: 'M-49 12L-49-22C-49-26-47-28-43-28L12-28C32-28 49-8 49 6C49 10 47 12 43 12ZM-38 18A6 6 0 1 0-26 18A6 6 0 1 0-38 18ZM-20 18A6 6 0 1 0-8 18A6 6 0 1 0-20 18ZM12 18A6 6 0 1 0 24 18A6 6 0 1 0 12 18ZM29 18A6 6 0 1 0 41 18A6 6 0 1 0 29 18Z',
    on: 'M-41-19L-27-19L-27-6L-41-6ZM-21-19L-7-19L-7-6L-21-6ZM-1-19L10-19C19-19 27-13 32-6L-1-6Z',
  },
  boat: { seen: 'side', body: 'M-42 12L44 12L31 29L-29 29ZM4 5L4-46C18-36 30-16 34 5ZM-3 5L-3-36C-14-26-24-10-28 5Z' },
  pin: { seen: 'front', body: 'M0 0C-7-15-27-29-27-51A27 27 0 1 1 27-51C27-29 7-15 0 0Z', on: 'M-10-51A10 10 0 1 0 10-51A10 10 0 1 0-10-51Z' },
};
/** As far as a car or a boat leans on a steep way, in radians. */
const LEAN = 0.5;

const vehicleSize = (thickness: number): number => 58 + thickness * 4.4;
/** So wide are the dots at the places, in thicknesses. */
const STOP = 1.25;

/** A line from one share of the way to another. */
function trace(ctx: Context, { points }: RouteLine, to: number): void {
  const end = to * (points.length - 1);
  ctx.beginPath();
  points.slice(0, Math.floor(end) + 1).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  const [a, b] = [points[Math.floor(end)]!, points[Math.min(points.length - 1, Math.floor(end) + 1)]!];
  ctx.lineTo(a[0] + (b[0] - a[0]) * (end % 1), a[1] + (b[1] - a[1]) * (end % 1));
}

/** Round ends make every dash longer by the thickness of the line, and a dot is nothing but its ends. */
const DASHES: Record<RouteContent['line'], (thickness: number) => number[]> = { solid: () => [], dashed: (t) => [t * 1.5, t * 2.4], dotted: (t) => [0.01, t * 2] };

/** A place pops up when the line gets there: from nothing to a little too large, and back. */
const popped = (p: number): number => (p >= 1 ? 1 : p <= 0 ? 0 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2);

export function paintRoute(shape: ShapeContent, route: RouteContent, width: number, height: number, wantedScale: number, drawn: number): Painted {
  const thickness = shape.thickness ?? 12;
  const { color, width: edge } = shape.stroke;
  const line = routeLine(route, width, height);
  const size = route.traveller === 'none' ? 0 : route.traveller === 'dot' ? thickness * 3 : vehicleSize(thickness);
  // Arches rise out of the box, and a pin stands above its place.
  const beyond = Math.max(...line.points.map(([x, y]) => Math.max(-x, -y, x - width, y - height)));
  const margin = beyond + Math.max(size * (route.traveller === 'pin' ? 0.8 : 0.72), thickness * STOP * 1.3) + edge + 2;
  const scale = limitScale(wantedScale, width + margin * 2, height + margin * 2);
  const space = Math.ceil(margin * scale);
  const ctx = sheet(width * scale + space * 2, height * scale + space * 2);
  ctx.translate(space, space);
  ctx.scale(scale, scale);
  ctx.lineCap = ctx.lineJoin = 'round';
  const ink = inkOf(ctx, shape, width, height);
  const gone = routeGone(drawn);

  const pull = (to: number) => {
    ctx.setLineDash(DASHES[route.line](thickness));
    trace(ctx, line, to);
    if (edge > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness + edge * 2;
      ctx.stroke();
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = thickness;
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const stop = (i: number, by: number) => {
    const [x, y] = line.points[Math.round(line.at[i]! * (line.points.length - 1))]!;
    ctx.beginPath();
    ctx.arc(x, y, thickness * STOP * by, 0, Math.PI * 2);
    if (edge > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = (edge * 2 + thickness * 0.5) * by;
      ctx.stroke();
    }
    ctx.fillStyle = ink;
    ctx.fill();
  };

  if (route.ahead && gone < 1) {
    pull(1);
    if (route.stops) line.at.forEach((_, i) => stop(i, 1));
    // Thinned out in one go: line by line, what lies on top of each other would be seen through itself.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgb(0 0 0 / 0.6)';
    ctx.fillRect(-margin, -margin, width + margin * 2, height + margin * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (gone > 0) pull(gone);
  if (route.stops) line.at.forEach((at, i) => (i && gone < at ? undefined : stop(i, i ? popped((gone - at) * line.length / (thickness * 6) + (at >= 1 ? 1 : 0)) : popped(drawn * 12 + 0.4))));
  if (route.traveller !== 'none') travel(ctx, shape, route.traveller, alongRoute(line, gone, size * 0.45), size, ink);
  return { canvas: ctx.canvas, info: { left: space, top: space, width, height, scale } };
}

function travel(ctx: Context, { stroke }: ShapeContent, traveller: Vehicle | 'dot', { x, y, turn }: { x: number; y: number; turn: number }, size: number, ink: string | CanvasGradient): void {
  ctx.save();
  ctx.translate(x, y);
  if (traveller === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width * 2 + size * 0.12;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.restore();
    return;
  }
  const { body, on, seen } = VEHICLES[traveller];
  const k = size / 100;
  if (seen === 'above') ctx.rotate(turn);
  else if (seen === 'side') {
    const back = Math.cos(turn) < -0.02;
    const slope = Math.atan(Math.tan(turn));
    ctx.rotate(Math.max(-LEAN, Math.min(LEAN, slope)));
    if (back) ctx.scale(-1, 1);
  }
  ctx.scale(k, k);
  const shape = new Path2D(body);
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = (stroke.width * 2 + 3) / k;
  ctx.stroke(shape);
  // A gradient belongs to the line. On a small thing its first colour is enough.
  ctx.fillStyle = ink;
  ctx.fill(shape);
  if (on) {
    ctx.fillStyle = stroke.color;
    ctx.fill(new Path2D(on));
  }
  ctx.restore();
}
