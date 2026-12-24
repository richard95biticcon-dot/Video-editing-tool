/** Which look new captions get, and the ready-made looks in the brand's own colours and type. */
import { captionPreset } from './captions';
import { tonesOfBrand } from './cards';
import { contrast, readableOn, whiteOf } from './contrast';
import { emptyBrand } from './defaults';
import { fontFamily } from './fonts';
import { hexOfLab, labOf, rgbOf } from './kept';
import type { BrandKit, CaptionChoice, CaptionStyle, Project, Sequence, TextStyle } from './types';
import { clone } from './util';

/** Looks in which the typeface is the point. */
const OWN_TYPE: ReadonlySet<string> = new Set(['slab', 'one-word', 'editorial', 'comic', 'marker', 'terminal']);
/** Looks that are set like body text. */
const QUIET: ReadonlySet<string> = new Set(['native', 'calm', 'clean', 'broadcast']);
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

/** With less colour than this, in OKLab, something is black, grey or cream, and says nothing among white words. */
const COLOURLESS = 0.03;
/** A dull colour is made no stronger than this, and one that is strong already by no more than this part. */
const [LIVELY, STRONGER] = [0.14, 1.25];

/**
 * A colour for single words among white ones, on the picture and held together by a black outline. That it can be read is not enough there: a dull and dark
 * word looks like the one that is not being said. So the duller a colour is, the lighter it has to be, in its own hue, while a vivid one stays as it is.
 * Null for what is hardly a colour.
 */
export function shadeAmongWhite(color: string): string | null {
  const hex = color.slice(0, 7);
  const [l, a, b] = labOf(rgbOf(hex));
  const chroma = Math.hypot(a, b);
  if (chroma < COLOURLESS) return null;
  const least = 0.8 - 0.9 * chroma;
  if (l >= least && contrast(hex, '#000000') >= READABLE) return hex;
  const wanted = Math.min(Math.max(LIVELY, chroma * STRONGER), (chroma * Math.max(l, least)) / l);
  for (let light = Math.max(l, least); light < 1; light += 0.01) {
    for (let strength = wanted; strength > 0; strength -= 0.002) {
      const shade = hexOfLab([light, (a * strength) / chroma, (b * strength) / chroma]);
      if (!shade) continue;
      if (contrast(shade, '#000000') >= READABLE) return shade;
      break;
    }
  }
  return null;
}

/** A colour for words that are picked out: one that can be read on their label, or that stands out from the others where they have none. Null when it cannot. */
export const pickedOut = (color: string, { mode, color: label }: TextStyle['box']): string | null => (mode === 'none' ? shadeAmongWhite(color) : shadeOn(color, label.slice(0, 7)));

/**
 * What changes with a label behind the letters, or without one: it comes in the first colour of the brand they can be read on, and takes over from the
 * outline. Letters without a label are light, with an outline that holds them together on a white shirt.
 */
export function captionLabel({ box, fill, size, activeColor, accent, animation, shadow }: CaptionStyle, mode: TextStyle['box']['mode'], brand: BrandKit): Partial<CaptionStyle> {
  if (mode === box.mode) return {};
  if (mode !== 'none' && box.mode !== 'none') return { box: { ...box, mode } };
  const { light, dark } = tonesOfBrand(brand);
  if (mode === 'none') {
    const letters = contrast(fill, '#000000') >= READABLE ? fill : whiteOf(light);
    const loose = animation === 'box' ? {} : { activeColor: activeColor === fill ? letters : (shadeAmongWhite(activeColor) ?? letters) };
    return { box: { ...box, mode }, fill: letters, ...loose, accent: shadeAmongWhite(accent) ?? letters, stroke: { color: '#000000', width: Math.max(3, Math.round(size * 0.06)) } };
  }
  const color = [dark, light].find((c) => contrast(fill, c) >= READABLE) ?? readableOn(fill);
  const label = { ...box, mode, color };
  const spoken = animation === 'box' || activeColor === fill ? {} : { activeColor: shadeOn(activeColor, color) };
  return { box: label, ...spoken, accent: shadeOn(accent, color), stroke: { color: '#000000', width: 0 }, shadow: { ...shadow, enabled: false } };
}

/** Whether a font can be set bold enough to be read on footage. */
export const heavy = (font: string): boolean => {
  const known = fontFamily(font);
  return !known || known.mood === 'loud' || known.weights.some((w) => w >= 700);
};

/** A ready-made look in the brand's colours and type. What the brand kit leaves at its default keeps the character of the look. */
export function brandedCaptions(id: string, brand: BrandKit): CaptionStyle {
  const [style, plain] = [captionPreset(id), emptyBrand()];
  const { light, accent } = tonesOfBrand(brand);
  for (const letters of ['activeColor', 'fill'] as const) if (style[letters] === '#ffffff') style[letters] = whiteOf(light);
  if (accent !== plain.colors[2]) {
    const shade = pickedOut(accent, style.box);
    if (shade && style.activeColor !== style.fill) style.activeColor = shade;
    if (style.animation === 'box') Object.assign(style, { activeBox: accent, activeColor: readableOn(accent) });
    if (shade) style.accent = shade;
  }
  if (OWN_TYPE.has(style.preset)) return style;
  const own = (['headingFont', 'bodyFont'] as const).slice(QUIET.has(style.preset) ? 1 : 0).find((which) => brand[which] !== plain[which] && heavy(brand[which]));
  if (own) style.font = brand[own];
  return style;
}

/** Whose look new captions on a timeline have: that of the clips on one that was cut from a recording, that of the ads on an ad, else the brand's. */
export function captionChoice({ clip, ad, brand }: Pick<Project, 'clip' | 'ad' | 'brand'>, { id, madeFrom }: Pick<Sequence, 'id' | 'madeFrom'>): CaptionChoice {
  const made = ({ sequenceId }: { sequenceId?: string | null }) => !!sequenceId && (sequenceId === id || sequenceId === madeFrom);
  return clip.candidates.some(made) ? clip.recipe : ad.variants.some(made) ? ad : brand;
}

/** What captions that are made now look like. */
export const captionsFor = ({ captionPreset: id, captionStyle }: CaptionChoice, brand: BrandKit): CaptionStyle => (captionStyle ? clone(captionStyle) : brandedCaptions(id, brand));

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** In which settings two looks differ. */
const differs = (a: CaptionStyle, b: CaptionStyle): (keyof CaptionStyle)[] => (Object.keys({ ...a, ...b }) as (keyof CaptionStyle)[]).filter((key) => !same(a[key], b[key]));

/** Makes new captions look like this. A look that is nothing but the ready-made one is not kept as one of its own, so it goes on following the brand kit. */
export function chooseCaptions(choice: CaptionChoice, style: CaptionStyle, brand: BrandKit): void {
  choice.captionPreset = style.preset;
  if (differs(style, brandedCaptions(style.preset, brand)).length) choice.captionStyle = style;
  else delete choice.captionStyle;
}

/** After a change of the brand kit: whoever had its captions gets them as they are now, and in a look of its own goes along what came from the kit. What somebody chose for that look stays. */
export function followBrand({ brand, ad, clip: { recipe } }: Pick<Project, 'brand' | 'ad' | 'clip'>, was: BrandKit): void {
  for (const choice of [brand, ad, recipe]) {
    const { captionPreset, captionStyle: own } = choice;
    if (choice !== brand && captionPreset === was.captionPreset && same(own, was.captionStyle)) chooseCaptions(choice, captionsFor(brand, brand), brand);
    else if (own) {
      const [before, now] = [brandedCaptions(own.preset, was), brandedCaptions(own.preset, brand)];
      Object.assign(own, Object.fromEntries(differs(before, now).flatMap((key) => (same(own[key], before[key]) ? [[key, now[key]]] : []))));
    }
  }
}
