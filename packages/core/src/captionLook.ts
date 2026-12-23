/** Which look new captions get, and the ready-made looks in the brand's own colour and type. */
import { captionPreset } from './captions';
import { contrast, readableOn } from './contrast';
import { emptyBrand } from './defaults';
import { fontFamily } from './fonts';
import type { BrandKit, CaptionChoice, CaptionStyle } from './types';
import { clone } from './util';

/** Looks in which the typeface is the point. */
const OWN_TYPE: ReadonlySet<string> = new Set(['slab', 'one-word', 'editorial', 'comic', 'marker', 'terminal']);
/** Looks that are set like body text. */
const QUIET: ReadonlySet<string> = new Set(['native', 'clean', 'broadcast']);
/** What letters of this size need to be told from their outline or label. */
const READABLE = 4.5;

function hslOf(hex: string): [hue: number, saturation: number, lightness: number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [l, d] = [(most + least) / 2, most - least];
  if (!d) return [0, 0, l];
  const hue = most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

function hexOf(hue: number, saturation: number, lightness: number): string {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round((lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** The colour itself when it can be read there, else the nearest lighter or darker one of the same hue that can. */
export function shadeOn(color: string, ground: string, least = READABLE): string {
  const hex = color.slice(0, 7);
  if (contrast(hex, ground) >= least) return hex;
  const [hue, saturation, lightness] = hslOf(hex);
  const step = contrast('#ffffff', ground) > contrast('#000000', ground) ? 0.02 : -0.02;
  for (let l = lightness + step; l > 0 && l < 1; l += step) {
    const shade = hexOf(hue, saturation, l);
    if (contrast(shade, ground) >= least) return shade;
  }
  return step > 0 ? '#ffffff' : '#000000';
}

const heavy = (font: string): boolean => {
  const known = fontFamily(font);
  return !known || known.mood === 'loud' || known.weights.some((w) => w >= 700);
};

/** A ready-made look in the brand's colour and type. What the brand kit leaves at its default keeps the character of the look. */
export function brandedCaptions(id: string, brand: BrandKit): CaptionStyle {
  const [style, plain] = [captionPreset(id), emptyBrand()];
  const accent = (brand.colors[2] ?? plain.colors[2]!).slice(0, 7);
  if (accent !== plain.colors[2]) {
    // Without a label the letters are held together by their outline or shadow, which is black.
    const shade = shadeOn(accent, style.box.mode === 'none' ? '#000000' : style.box.color.slice(0, 7));
    if (style.activeColor !== style.fill) style.activeColor = shade;
    if (style.animation === 'box') Object.assign(style, { activeBox: accent, activeColor: readableOn(accent) });
    style.accent = shade;
  }
  if (OWN_TYPE.has(style.preset)) return style;
  const own = (['headingFont', 'bodyFont'] as const).slice(QUIET.has(style.preset) ? 1 : 0).find((which) => brand[which] !== plain[which] && heavy(brand[which]));
  if (own) style.font = brand[own];
  return style;
}

/** What captions that are made now look like. */
export const captionsFor = ({ captionPreset: id, captionStyle }: CaptionChoice, brand: BrandKit): CaptionStyle => (captionStyle ? clone(captionStyle) : brandedCaptions(id, brand));
