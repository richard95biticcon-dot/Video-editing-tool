/** Geometry between the canvas and a clip's own space, whose origin is the middle of the clip and which turns with it. */
import type { Box, Size } from '@cutroom/core';
import type { Rect } from './gpu';

export const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, width: r.width + by * 2, height: r.height + by * 2 });

/** From two edges on each axis. Null when nothing is left between them. */
const between = (left: number, top: number, right: number, bottom: number): Rect | null => (right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null);

export const overlap = (a: Rect, b: Rect): Rect | null =>
  between(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.min(a.x + a.width, b.x + b.width), Math.min(a.y + a.height, b.y + b.height));

export function join(a: Rect, b: Rect): Rect {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

/** The smallest upright rectangle around these points. */
function around(points: [x: number, y: number][]): Rect {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const cornersOf = (r: Rect): [number, number][] => [[r.x, r.y], [r.x + r.width, r.y], [r.x, r.y + r.height], [r.x + r.width, r.y + r.height]];

/** What the canvas covers, seen from the clip. */
export function canvasSeenFrom(box: Box, canvas: Size): Rect {
  const angle = (box.rotation * Math.PI) / 180;
  const [k, s] = [Math.cos(angle), Math.sin(angle)];
  return around(cornersOf({ x: -box.cx, y: -box.cy, width: canvas.width, height: canvas.height }).map(([x, y]) => [x * k + y * s, y * k - x * s]));
}

/** What a part of the clip covers on the canvas. */
export function onCanvas(box: Box, part: Rect): Rect {
  const angle = (box.rotation * Math.PI) / 180;
  const [k, s] = [Math.cos(angle), Math.sin(angle)];
  return around(cornersOf(part).map(([x, y]) => [box.cx + x * k - y * s, box.cy + x * s + y * k]));
}

export type Sides = readonly [left: number, top: number, right: number, bottom: number];

/** 1 for every side of `part` that can be seen on the canvas, 0 for those at or beyond its border. */
export const visibleSides = (part: Rect, view: Rect): Sides => [
  part.x > view.x + 0.5 ? 1 : 0,
  part.y > view.y + 0.5 ? 1 : 0,
  part.x + part.width < view.x + view.width - 0.5 ? 1 : 0,
  part.y + part.height < view.y + view.height - 0.5 ? 1 : 0,
];

/**
 * The rectangle a viewer takes for the clip's frame. A picture that runs past both sides of the canvas is framed by the
 * canvas there, so a vignette or rounded corners on a cropped-to-fill video sit where they can be seen.
 */
export function visibleFrame(box: Rect, view: Rect, rotation: number): { frame: Rect; locked: boolean } {
  const [left, top, right, bottom] = visibleSides(box, view);
  const across = !left && !right && rotation === 0;
  const down = !top && !bottom && rotation === 0;
  return {
    frame: { x: across ? view.x : box.x, width: across ? view.width : box.width, y: down ? view.y : box.y, height: down ? view.height : box.height },
    locked: across && down,
  };
}

/** Sizes in steps, so a clip that grows a little on every frame does not need new targets on every frame. */
export const inSteps = (size: number): number => Math.ceil(size / 64) * 64;
