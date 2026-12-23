/** Flat things in the picture, seen at an angle: where every point of them is shown. */
import type { Size } from './layout';
import type { FramePoint, Surface } from './types';

/** Three rows of three. A point (x, y) goes to (row1, row2) / row3, each row times (x, y, 1). */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
export type Quad = readonly [Pair, Pair, Pair, Pair];
export type Pair = readonly [x: number, y: number];

export function project([a, b, c, d, e, f, g, h, i]: Mat3, x: number, y: number): [x: number, y: number] {
  const w = g * x + h * y + i;
  return [(a * x + b * y + c) / w, (d * x + e * y + f) / w];
}

/** From a square of size 1 to four corners, the way a camera shows it. */
export function fromSquare([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Quad): Mat3 {
  const [dx1, dx2, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const area = dx1 * dy2 - dx2 * dy1 || 1e-12;
  const g = (sx * dy2 - dx2 * sy) / area;
  const h = (dx1 * sy - sx * dy1) / area;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

export function inverted([a, b, c, d, e, f, g, h, i]: Mat3): Mat3 {
  const out = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d] as const;
  const size = a * out[0] + b * out[3] + c * out[6] || 1e-12;
  return out.map((v) => v / size) as unknown as Mat3;
}

export const quadOf = (corners: readonly FramePoint[], canvas: Size): Quad => corners.map((p) => [(p.x + 0.5) * canvas.width, (p.y + 0.5) * canvas.height]) as unknown as Quad;

/** How far a point is to the right of the way from a to b, times the length of that way. Positive is inside for corners that go clockwise. */
const beside = (a: Pair, b: Pair, x: number, y: number): number => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

/** Four corners that go clockwise around an area without crossing. Nothing else can be a surface that faces the camera. */
export const isSurface = (quad: Quad): boolean => quad.every((a, i) => {
  const [b, c] = [quad[(i + 1) % 4]!, quad[(i + 2) % 4]!];
  return beside(a, b, ...c) > 1e-6 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]);
});

export const insideQuad = (quad: Quad, x: number, y: number): boolean => quad.every((a, i) => beside(a, quad[(i + 1) % 4]!, x, y) >= 0);

const side = (a: Pair, b: Pair): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Its size when it lay flat, taken from its longer sides: the shorter ones are farther away. */
export const flatSize = ([a, b, c, d]: Quad): Size => ({ width: Math.max(side(a, b), side(d, c)), height: Math.max(side(a, d), side(b, c)) });

/** For each side the line it lies on: times (x, y, 1) it gives how many pixels a point is inside of it. */
export const sideLines = (quad: Quad): number[] => quad.flatMap((a, i) => {
  const b = quad[(i + 1) % 4]!;
  const length = side(a, b) || 1;
  const [nx, ny] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  return [nx, ny, -(nx * a[0] + ny * a[1])];
});

export const onSurface = ({ corners }: Surface, canvas: Size): Mat3 => fromSquare(quadOf(corners, canvas));

/** With a lens of this strength: how far the two directions of a rectangle are from being square to each other, and its width for one unit of height, as a power of e. */
function through([a, b, , d, e, , g, h]: Mat3, lens: number): [askew: number, shape: number] {
  const [wide, tall] = [Math.hypot(a / lens, d / lens, g), Math.hypot(b / lens, e / lens, h)];
  return [((a * b + d * e) / lens ** 2 + g * h) / (wide * tall), Math.log(wide / tall)];
}

/** What most lenses are, as times the longer side of the picture, and how far they are from that. Both as a power of e. */
const USUAL = 0.05;
const SPREAD = 0.45;

/**
 * Width for one unit of height, seen straight from the front, from the corners at one moment or at several. How strong the lens was follows
 * from the two directions being square to each other, and from the shape being the same every time. How much that says depends on how
 * the thing is turned, so each view counts for what it would change if its corners were a little off, against what lenses usually are.
 */
export function aspectSeen(quads: readonly Quad[], canvas: Size): number {
  const long = Math.max(canvas.width, canvas.height);
  const views = quads.map((quad) => Array.from({ length: 9 }, (_, moved) => fromSquare(quad.map((p, i) => p.map((v, axis) => v - (axis ? canvas.height : canvas.width) / 2 + (moved === i * 2 + axis + 1 ? long / 1000 : 0))) as unknown as Quad)));
  const look = (power: number): [cost: number, shape: number] => {
    const seen = views.map((view) => {
      const [first, ...moved] = view.map((mat) => through(mat, long * Math.exp(power)));
      const [askew, shape] = first!;
      const doubts = moved.reduce(([p, q], [a, s]) => [p + (a - askew) ** 2, q + (s - shape) ** 2], [1e-4, 1e-4]) as [number, number];
      return { askew: askew ** 2 / doubts[0], shape, doubt: doubts[1] };
    }).sort((a, b) => a.shape - b.shape);
    let left = seen.reduce((sum, { doubt }) => sum + 1 / doubt, 0) / 2;
    const { shape } = seen.find(({ doubt }) => (left -= 1 / doubt) <= 0) ?? seen.at(-1)!;
    return [seen.reduce((sum, one) => sum + Math.log1p(one.askew) + Math.log1p((one.shape - shape) ** 2 / one.doubt), ((power - USUAL) / SPREAD) ** 2), shape];
  };
  const best = (from: number, step: number, count: number): number => Array.from({ length: count }, (_, i) => from + i * step).reduce((a, b) => (look(b)[0] < look(a)[0] ? b : a));
  const near = best(-0.9, 0.1, 27);
  const [, shape] = look(best(near - 0.09, 0.01, 19));
  return Math.exp(shape);
}
