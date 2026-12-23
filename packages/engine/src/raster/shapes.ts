/** Paints shapes and marks drawn by hand with Canvas2D. */
import { drawnSoFar, inkReach, penStrokes, type PenStroke, type ShapeContent } from '@cutroom/core';
import { limitScale, sheet, type Painted } from './text';

type Point = [x: number, y: number];
type Context = OffscreenCanvasRenderingContext2D;
type Ink = PenStroke['ink'][number];

/** Where a mark drawn by hand is in its movement: how much of it is there, and which of its drawings is up. */
export interface Drawing {
  drawn: number;
  take: number;
}

/** A closed outline with every corner rounded by up to `radius`. */
function polygon(ctx: Context, points: Point[], radius: number): void {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  ctx.moveTo((first[0] + last[0]) / 2, (first[1] + last[1]) / 2);
  points.forEach((p, i) => {
    const before = points[(i + points.length - 1) % points.length]!;
    const after = points[(i + 1) % points.length]!;
    const room = Math.min(Math.hypot(before[0] - p[0], before[1] - p[1]), Math.hypot(after[0] - p[0], after[1] - p[1])) / 2;
    // The distance from the corner to where the arc starts depends on how sharp the corner is.
    const a = Math.atan2(before[1] - p[1], before[0] - p[0]);
    const b = Math.atan2(after[1] - p[1], after[0] - p[0]);
    const half = Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / 2;
    ctx.arcTo(p[0], p[1], after[0], after[1], Math.min(radius, room * Math.tan(half)));
  });
  ctx.closePath();
}

function outline(ctx: Context, shape: ShapeContent['shape'], w: number, h: number, radius: number): void {
  switch (shape) {
    case 'ellipse':
      return ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    case 'triangle':
      return polygon(ctx, [[w / 2, 0], [w, h], [0, h]], radius);
    case 'arrow': {
      const head = Math.min(w * 0.6, h * 0.9);
      const shaft = h * 0.17;
      return polygon(ctx, [[0, h / 2 - shaft], [w - head, h / 2 - shaft], [w - head, 0], [w, h / 2], [w - head, h], [w - head, h / 2 + shaft], [0, h / 2 + shaft]], radius);
    }
    case 'star': {
      const points = Array.from({ length: 10 }, (_, i): Point => {
        const reach = i % 2 ? 0.47 : 1;
        const angle = (i / 10) * Math.PI * 2;
        return [Math.sin(angle) * reach, -Math.cos(angle) * reach];
      });
      // A five-pointed star is not as tall as it is wide; stretch it so it fills its box and centres well.
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      return polygon(ctx, points.map(([x, y]): Point => [((x - left) / (right - left)) * w, ((y - top) / (bottom - top)) * h]), radius);
    }
    default:
      return ctx.roundRect(0, 0, w, h, Math.min(radius, w / 2, h / 2));
  }
}

/** One stroke of a pen as an outline, so that every part of a mark can be filled in one go and nothing is painted twice. */
function penStroke(ctx: Context, { ink, round }: PenStroke, scale: number): void {
  const tip = ([ax, ay, bx, by]: Ink) => ({ x: ((ax + bx) / 2) * scale, y: ((ay + by) / 2) * scale, reach: (Math.hypot(bx - ax, by - ay) / 2) * scale, turn: Math.atan2(ay - by, ax - bx) });
  // Along the left edge, around the tip, and back along the other one.
  ink.forEach(([x, y], i) => (i ? ctx.lineTo(x * scale, y * scale) : ctx.moveTo(x * scale, y * scale)));
  const end = tip(ink[ink.length - 1]!);
  if (round) ctx.arc(end.x, end.y, end.reach, end.turn, end.turn + Math.PI);
  for (let i = ink.length - 1; i >= 0; i--) ctx.lineTo(ink[i]![2] * scale, ink[i]![3] * scale);
  const start = tip(ink[0]!);
  if (round) ctx.arc(start.x, start.y, start.reach, start.turn + Math.PI, start.turn + Math.PI * 2);
  ctx.closePath();
  if (!round) return;
  // In a turn that is tighter than the line is wide, the inner edge folds back over itself and would leave a hole.
  const folds = (i: number): boolean => {
    const [a, b] = [ink[i], ink[i + 1]];
    if (!a || !b) return false;
    const [ax, ay, bx, by] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], b[3] - a[3]];
    const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
    return Math.min(ax * x + ay * y, bx * x + by * y) < 0.3 * (x * x + y * y);
  };
  ink.forEach((point, i) => {
    if (!folds(i - 1) && !folds(i)) return;
    const { x, y, reach } = tip(point);
    ctx.moveTo(x + reach, y);
    ctx.arc(x, y, reach, 0, Math.PI * 2);
  });
}

/** `width` and `height` are the shape's box in reference pixels. The outline is drawn outside it, like the outline of text. */
export function paintShape(shape: ShapeContent, width: number, height: number, wantedScale: number, drawing: Drawing = { drawn: 1, take: 0 }): Painted {
  const strokes = penStrokes(shape, width, height, drawing.take);
  const margin = shape.stroke.width + 2 + inkReach(strokes, width, height);
  const scale = limitScale(wantedScale, width + margin * 2, height + margin * 2);
  const edge = Math.ceil(margin * scale);
  const [w, h] = [width * scale, height * scale];
  const ctx = sheet(w + edge * 2, h + edge * 2);
  ctx.translate(edge, edge);
  ctx.beginPath();
  if (strokes.length) for (const stroke of drawnSoFar(strokes, drawing.drawn)) penStroke(ctx, stroke, scale);
  else outline(ctx, shape.shape, w, h, shape.radius * scale);
  if (shape.stroke.width > 0) {
    ctx.strokeStyle = shape.stroke.color;
    ctx.lineWidth = shape.stroke.width * 2 * scale;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.fillStyle = shape.fill;
  if (shape.fillTo) {
    // A progress bar fills sideways, so its colours run that way too.
    const shade = shape.shape === 'progress' ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, shape.fill);
    shade.addColorStop(1, shape.fillTo);
    ctx.fillStyle = shade;
  }
  ctx.fill();
  return { canvas: ctx.canvas, info: { left: edge, top: edge, width, height, scale } };
}
