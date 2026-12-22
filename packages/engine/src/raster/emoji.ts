/** Emoji come from the font of the system, so they look the way people know them from their own phone or computer. */
import { sheet } from './text';

const FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const MEASURE = 100;

/** One emoji that fills a square. Fonts leave different amounts of air around their pictures, so it is measured instead of trusted. */
export function paintEmoji(emoji: string, side: number): { canvas: OffscreenCanvas; info: null } {
  const ctx = sheet(side, side);
  const extent = (pixels: number) => {
    ctx.font = `${pixels}px ${FONT}`;
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = ctx.measureText(emoji);
    return { left, up, width: Math.max(1, left + right), height: Math.max(1, up + down) };
  };
  const natural = extent(MEASURE);
  // Half a pixel of room on each side, because the edges are soft.
  const { left, up, width, height } = extent(((side - 1) * MEASURE) / Math.max(natural.width, natural.height));
  // Without a colour font it comes out as a drawing of lines, which has to show on footage.
  ctx.fillStyle = '#ffffff';
  ctx.fillText(emoji, (side - width) / 2 + left, (side - height) / 2 + up);
  return { canvas: ctx.canvas, info: null };
}
