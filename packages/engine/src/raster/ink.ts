import type { ShapeContent } from '@cutroom/core';

/** Its colour, or its two colours from top to bottom. A progress bar fills sideways, so its colours run that way too. */
export function inkOf(ctx: OffscreenCanvasRenderingContext2D, { shape, fill, fillTo }: ShapeContent, w: number, h: number): string | CanvasGradient {
  if (!fillTo) return fill;
  const shade = shape === 'progress' ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, fill);
  shade.addColorStop(1, fillTo);
  return shade;
}
