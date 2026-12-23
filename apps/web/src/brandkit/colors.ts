/** Colour sums for the brand kit: reading a logo's colours on this computer, and keeping type readable on them. */
import type { Asset } from '@cutroom/core';
import { mediaUrl } from '../lib/api';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

interface Lab {
  l: number;
  a: number;
  b: number;
}

const channels = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (rgb: number[]): string => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const linear = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);

/** OKLab, where equal distances look equally different. */
function lab([red, green, blue]: [number, number, number]): Lab {
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}

const distance = (x: Lab, y: Lab): number => Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);
const chroma = (hex: string): number => {
  const { a, b } = lab(channels(hex));
  return Math.hypot(a, b);
};
const lightness = (hex: string): number => lab(channels(hex)).l;

/** Contrast as the accessibility guidelines measure it: 1 (none) to 21 (black on white). */
export function contrast(one: string, other: string): number {
  const [a, b] = [one, other].map((hex) => {
    const [r, g, blue] = channels(hex).map(linear) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  }) as [number, number];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Black or white, whichever reads better on this colour. */
export const readableOn = (background: string): string => (contrast('#101010', background) >= contrast('#ffffff', background) ? '#101010' : '#ffffff');

/** Closer than this and two colours are the same one, give or take compression and shading. */
const SAME = 0.09;
/** A colour that covers less of the logo than this is an edge or a speck. */
const SPECK = 0.015;

/** The colours a picture is made of, most used first. A plain backdrop behind the logo does not count. */
export function mainColors({ data, width, height }: Pixels): string[] {
  const at = (x: number, y: number) => (y * width + x) * 4;
  const alike = (i: number, j: number) => data[j + 3]! > 200 && Math.abs(data[i]! - data[j]!) + Math.abs(data[i + 1]! - data[j + 1]!) + Math.abs(data[i + 2]! - data[j + 2]!) < 24;
  const collect = (flatOnly: boolean) => {
    const buckets = new Map<number, [number, number, number, number]>();
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const i = at(x, y);
        if (data[i + 3]! <= 200) continue;
        // Smoothed edges blend neighbouring colours into ones the brand does not have.
        if (flatOnly && !(alike(i, at(x + 1, y)) && alike(i, at(x, y + 1)))) continue;
        const key = ((data[i]! >> 4) << 8) | ((data[i + 1]! >> 4) << 4) | (data[i + 2]! >> 4);
        const bucket = buckets.get(key) ?? [0, 0, 0, 0];
        bucket[0] += data[i]!;
        bucket[1] += data[i + 1]!;
        bucket[2] += data[i + 2]!;
        bucket[3]++;
        buckets.set(key, bucket);
      }
    }
    return [...buckets.values()].sort((a, b) => b[3] - a[3]);
  };
  let buckets = collect(true);
  // Thin line art has no flat areas to speak of.
  if (buckets.reduce((n, b) => n + b[3], 0) < width * height * 0.004) buckets = collect(false);

  const groups: { hex: string; lab: Lab; count: number }[] = [];
  for (const [r, g, b, count] of buckets) {
    const rgb: [number, number, number] = [r / count, g / count, b / count];
    const colour = lab(rgb);
    const near = groups.find((group) => distance(group.lab, colour) < SAME);
    if (near) near.count += count;
    else groups.push({ hex: toHex(rgb), lab: colour, count });
  }

  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)];
  const backdrop = corners.every((i) => data[i + 3]! > 200 && alike(corners[0]!, i)) ? lab([data[0]!, data[1]!, data[2]!]) : null;
  const own = backdrop ? groups.filter((group) => distance(group.lab, backdrop) >= SAME) : groups;
  const kept = own.length ? own : groups;
  const total = kept.reduce((n, group) => n + group.count, 0);
  return kept.filter((group) => group.count >= total * SPECK).sort((a, b) => b.count - a.count).slice(0, 6).map((group) => group.hex);
}

/**
 * Puts a logo's colours into the order the brand kit uses: text, background, accent, then the rest. What the logo does
 * not have (a light one, a dark one, a colourful one) is kept from the current kit or filled in so that text stays readable.
 */
export function brandPalette(found: string[], current: string[]): string[] {
  if (!found.length) return current;
  const colourful = [...found].sort((a, b) => chroma(b) - chroma(a))[0]!;
  const accent = chroma(colourful) > 0.045 ? colourful : (current[2] ?? found[0]!);
  const text = found.find((hex) => hex !== accent && lightness(hex) > 0.93) ?? '#ffffff';
  const background = [...found].filter((hex) => hex !== accent && lightness(hex) < 0.36).sort((a, b) => lightness(a) - lightness(b))[0] ?? '#111111';
  const rest = found.filter((hex) => hex !== accent && hex !== text && hex !== background);
  return [text, background, accent, ...rest].slice(0, 8);
}

/** Draws the logo small and reads its colours. Nothing leaves this computer. */
export const readLogoColors = async (asset: Asset): Promise<string[]> => mainColors(await logoPixels(asset));

export async function logoPixels(asset: Asset): Promise<Pixels> {
  const url = mediaUrl(asset, 'original') ?? mediaUrl(asset, 'proxy') ?? mediaUrl(asset, 'poster');
  if (!url) throw new Error('The logo is still being read. Try again in a moment.');
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error('This browser cannot open that logo. Save it as a PNG and add it again.');
  }
  // Drawings without a size of their own, as some SVG files are, report zero.
  const [w, h] = [image.naturalWidth || 320, image.naturalHeight || 320];
  const scale = Math.min(1, 320 / Math.max(w, h));
  const [width, height] = [Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale))];
  const canvas = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  canvas.drawImage(image, 0, 0, width, height);
  return { data: canvas.getImageData(0, 0, width, height).data, width, height };
}
