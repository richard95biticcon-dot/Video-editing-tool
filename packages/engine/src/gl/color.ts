export type Rgba = [r: number, g: number, b: number, a: number];

/** "#rrggbb" or "#rrggbbaa" to 0..1. Anything else is opaque black, because a render must never fail over a colour. */
export function parseColor(hex: string | undefined): Rgba {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex ?? '');
  if (!m) return [0, 0, 0, 1];
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, m[2] ? parseInt(m[2], 16) / 255 : 1];
}

export const premultiplied = ([r, g, b, a]: Rgba): Rgba => [r * a, g * a, b * a, a];
