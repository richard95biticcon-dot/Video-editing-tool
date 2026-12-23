/** Ways over a map: where the line runs, and how far along it something is. Only arithmetic; the engine paints it. */
import { bezier, evenly, soft, through, type Point } from './drawn';
import type { RouteContent } from './types';

interface Place {
  x: number;
  y: number;
}

/** How high an arch rises, as a share of the way it spans. */
const RISE = 0.24;
/** Two places in a row would leave a box without a height, and nothing to take hold of. */
const LEAST = 0.03;

/** Bulges upwards, whichever way it leads. */
function arch([ax, ay]: Point, [bx, by]: Point): Point[] {
  const [dx, dy] = [bx - ax, by - ay];
  const up = dx >= 0 ? 1 : -1;
  const [nx, ny] = [dy * up * RISE * 1.33, -dx * up * RISE * 1.33];
  return bezier([ax, ay], [ax + dx * 0.25 + nx, ay + dy * 0.25 + ny], [ax + dx * 0.75 + nx, ay + dy * 0.75 + ny], [bx, by]);
}

export interface RouteLine {
  /** At even distances, in the units of the box. */
  points: Point[];
  length: number;
  /** How far along the line each place lies, 0 to 1. */
  at: number[];
}

/** The line through the places of a route in a box of this size. */
export function routeLine({ places, way }: Pick<RouteContent, 'places' | 'way'>, width: number, height: number): RouteLine {
  const spots = places.map(({ x, y }): Point => [x * width, y * height]);
  const legs = spots.slice(1).map((spot, i): Point[] => {
    if (way === 'straight') return [spots[i]!, spot];
    if (way === 'arch') return arch(spots[i]!, spot);
    // A leg bends with what comes before and after it.
    const from = Math.max(0, i - 1);
    const part = through(spots.slice(from, i + 3));
    return part.slice((i - from) * 48, (i - from + 1) * 48 + 1);
  });
  const lengths = legs.map((leg) => leg.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - leg[i - 1]![0], p[1] - leg[i - 1]![1]) : 0), 0));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let gone = 0;
  const at = [0, ...lengths.map((l) => (gone += l) / total)];
  return { ...evenly([legs[0]![0]!, ...legs.flatMap((leg) => leg.slice(1))], 3), at };
}

/** How far the traveller is when so much of the drawing is done: it sets off and arrives gently. */
export const routeGone = (drawn: number): number => (drawn >= 1 ? 1 : drawn <= 0 ? 0 : 0.55 * drawn + 0.45 * soft(drawn));

/** The other way round: how much of the drawing is done when it is so far along. */
export function routeDrawn(gone: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (routeGone(mid) < gone) low = mid;
    else high = mid;
  }
  return high;
}

/** A place on the line, and the direction the line has there in radians. `reach` is how far it looks ahead and back for that, so that a plane does not twitch in a bend. */
export function alongRoute({ points, length }: RouteLine, gone: number, reach: number): Place & { turn: number } {
  const last = points.length - 1;
  const on = (share: number): Point => {
    const i = Math.min(1, Math.max(0, share)) * last;
    const [a, b] = [points[Math.floor(i)]!, points[Math.min(last, Math.floor(i) + 1)]!];
    return [a[0] + (b[0] - a[0]) * (i % 1), a[1] + (b[1] - a[1]) * (i % 1)];
  };
  const [x, y] = on(gone);
  const away = Math.min(0.5, reach / (length || 1));
  const [a, b] = [on(gone - away), on(gone + away)];
  return { x, y, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

/** The box around places that are given as fractions of the frame from its centre, and the places as fractions of that box. */
export function routeBox(spots: readonly Place[]): Place & { width: number; height: number; places: Place[] } {
  const span = (values: number[]) => {
    const [low, high] = [Math.min(...values), Math.max(...values)];
    return { centre: (low + high) / 2, size: Math.max(LEAST, high - low) };
  };
  const [h, v] = [span(spots.map((s) => s.x)), span(spots.map((s) => s.y))];
  return { x: h.centre, y: v.centre, width: h.size, height: v.size, places: spots.map(({ x, y }) => ({ x: (x - h.centre) / h.size + 0.5, y: (y - v.centre) / v.size + 0.5 })) };
}
