/** Paints shapes with Canvas2D. */
import type { ShapeContent } from '@cutroom/core';
import { limitScale, sheet, type Painted } from './text';

type Point = [x: number, y: number];

/** A closed outline with every corner rounded by up to `radius`. */
function polygon(ctx: OffscreenCanvasRenderingContext2D, points: Point[], radius: number): void {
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

function outline(ctx: OffscreenCanvasRenderingContext2D, shape: ShapeContent['shape'], w: number, h: number, radius: number): void {
  ctx.beginPath();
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

/** `width` and `height` are the shape's box in reference pixels. The outline is drawn outside it, like the outline of text. */
export function paintShape(shape: ShapeContent, width: number, height: number, wantedScale: number, color = shape.fill): Painted {
  const margin = shape.stroke.width + 2;
  const scale = limitScale(wantedScale, width + margin * 2, height + margin * 2);
  const edge = Math.ceil(margin * scale);
  const [w, h] = [width * scale, height * scale];
  const ctx = sheet(w + edge * 2, h + edge * 2);
  ctx.translate(edge, edge);
  outline(ctx, shape.shape, w, h, shape.radius * scale);
  if (shape.stroke.width > 0) {
    ctx.strokeStyle = shape.stroke.color;
    ctx.lineWidth = shape.stroke.width * 2 * scale;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.fillStyle = color;
  if (shape.fillTo && color === shape.fill) {
    // A progress bar fills sideways, so its colours run that way too.
    const shade = shape.shape === 'progress' ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, shape.fill);
    shade.addColorStop(1, shape.fillTo);
    ctx.fillStyle = shade;
  }
  ctx.fill();
  return { canvas: ctx.canvas, info: { left: edge, top: edge, width, height, scale } };
}
