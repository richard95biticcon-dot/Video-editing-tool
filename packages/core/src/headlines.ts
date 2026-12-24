/** The headline of a clip that was cut from a recording: the looks it can have, in the colours and type of the brand, and which of them one wears. */
import { sizeInRoom } from './boxes';
import { heavy, shadeAmongWhite, shadeOn } from './captionLook';
import { readable, tonesOfBrand } from './cards';
import { contrast, whiteOf } from './contrast';
import { emptyBrand } from './defaults';
import { refScale, type Size } from './layout';
import type { SavedTitle } from './shelf';
import { DEFAULT_TEXT_STYLE, mergeStyle, titlePreset, type StyleChanges } from './textStyles';
import { changedSettings } from './titleStyles';
import type { BrandKit, Clip, HeadlineLook, Sequence, TextStyle } from './types';
import { clone } from './util';

/** Seconds a headline is shown unless somebody chose another time. */
export const HEADLINE_SECONDS = 4;
/** Reference pixels. Words that need more height than this are set smaller. In a wide frame it is this part of the height at most. */
const [TALLEST, SHARE] = [330, 0.24];

interface Colours {
  light: string;
  dark: string;
  accent: string;
  /** For letters straight on the picture. */
  white: string;
  heading: string;
  /** How heavy the brand sets its headings, when it says so. */
  bold: number | undefined;
}

export interface HeadlineKind {
  id: string;
  name: string;
  use: string;
  width: number;
  style: (colours: Colours) => StyleChanges;
}

const FLAT = { enabled: false, color: '#00000000', blur: 0, x: 0, y: 0 };
const label = { ...titlePreset('native').style, size: 62 } as StyleChanges;

export const HEADLINE_LOOKS: readonly HeadlineKind[] = [
  { id: 'label', name: 'Label', use: 'White, as if it was typed in the app', width: 0.8, style: () => label },
  {
    id: 'dark', name: 'Dark label', use: 'The dark colour of the brand behind every line', width: 0.8,
    style: ({ light, dark, accent, heading, bold }) => {
      const fill = readable(dark, { light, dark });
      return { font: heading, weight: bold ?? 800, size: 62, lineHeight: 1.36, tracking: -8, fill, accent: contrast(accent, dark) >= 3 ? accent : fill, shadow: FLAT, box: { mode: 'line', color: dark, padX: 24, padY: 11, radius: 12 } };
    },
  },
  {
    id: 'accent', name: 'Bright label', use: 'The accent colour of the brand behind every line', width: 0.8,
    style: ({ light, dark, accent, heading, bold }) => {
      const fill = readable(accent, { light, dark });
      return { font: heading, weight: bold ?? 800, size: 62, lineHeight: 1.36, tracking: -8, fill, accent: fill, shadow: FLAT, box: { mode: 'line', color: accent, padX: 24, padY: 11, radius: 12 } };
    },
  },
  {
    id: 'card', name: 'Card', use: 'All lines on one light card', width: 0.8,
    style: ({ light, dark, accent, heading, bold }) => ({
      font: heading, weight: bold ?? 800, size: 64, lineHeight: 1.14, tracking: -8, fill: readable(light, { light, dark }), accent: shadeOn(accent, light, 3),
      shadow: { enabled: true, color: '#00000059', blur: 44, x: 0, y: 14 }, box: { mode: 'block', color: light, padX: 42, padY: 30, radius: 26 },
    }),
  },
  {
    id: 'loud', name: 'Loud', use: 'Large capitals with an outline', width: 0.88,
    style: ({ white, accent, heading }) => ({
      font: heavy(heading) ? heading : 'Archivo Black', weight: 900, size: 98, uppercase: true, lineHeight: 1.02, tracking: -10, fill: white, accent: shadeAmongWhite(accent) ?? white, stroke: { color: '#000000', width: 12 },
    }),
  },
  {
    id: 'quiet', name: 'Quiet', use: 'A calm serif without a label', width: 0.84,
    style: ({ white, accent }) => ({
      font: 'DM Serif Display', weight: 400, size: 90, lineHeight: 1.06, tracking: -5, fill: white, accent: shadeAmongWhite(accent) ?? white, shadow: { enabled: true, color: '#000000d9', blur: 24, x: 0, y: 3 },
    }),
  },
];

const coloursOf = (brand: BrandKit): Colours => {
  const { light, dark, accent } = tonesOfBrand(brand);
  return { light, dark, accent, white: whiteOf(light), heading: brand.headingFont, bold: brand.headingWeight };
};

/** Whether the brand kit has colours, or a font for headings, that somebody chose. */
export function brandHasLook(brand: BrandKit): boolean {
  const plain = emptyBrand();
  return brand.headingFont !== plain.headingFont || brand.headingWeight !== undefined || plain.colors.some((color, i) => (brand.colors[i] ?? color).slice(0, 7) !== color);
}

/** The look a headline has until somebody chooses one: in the colours of the brand as soon as it has some. */
export const usualHeadline = (brand: BrandKit): string => (brandHasLook(brand) ? 'dark' : 'label');

const kindOf = (id: string | undefined, brand: BrandKit): HeadlineKind => HEADLINE_LOOKS.find((k) => k.id === (id ?? usualHeadline(brand))) ?? HEADLINE_LOOKS[0]!;
const styleOf = (kind: HeadlineKind, brand: BrandKit): TextStyle => mergeStyle(DEFAULT_TEXT_STYLE, kind.style(coloursOf(brand)));

/** The letters of a look, as large as they are for short words, how wide the words may run, and how it moves. */
export function headlineStyle({ look, own, size }: HeadlineLook, brand: BrandKit): Pick<SavedTitle, 'width' | 'style' | 'in' | 'out' | 'loop'> {
  const kind = kindOf(look, brand);
  const found = own ?? { width: kind.width, style: styleOf(kind, brand) };
  return size === undefined ? found : { ...found, style: { ...found.style, size } };
}

/** The title that says what a clip is about. */
export const headlineOf = (seq: Pick<Sequence, 'tracks'>): Clip | undefined => seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips : [])).find((c) => c.text && c.beat === 'hook' && !c.seat);

/** Gives a headline its letters. Many words are set smaller, so that they never take up more of the picture than a few. */
export function dressHeadline(clip: Clip, look: HeadlineLook, brand: BrandKit, canvas: Size): void {
  const { width, style } = headlineStyle(look, brand);
  const text = clip.text!;
  Object.assign(text, { width, style: clone(style), room: { size: style.size, height: Math.min(SHARE, (TALLEST * refScale(canvas)) / canvas.height) } });
  delete text.follows;
  for (const path of Object.keys(clip.keyframes)) if (path.startsWith('text.style.')) delete clip.keyframes[path];
  text.style.size = sizeInRoom(text, canvas);
}

/** Letters without a label are given another colour or an outline where they could not be read. That makes them no other look. */
const INK = /^(fill|accent|stroke|shadow)\b/;

/** The ready-made look a headline wears, whatever its size. Null when its letters are of its own. */
export function lettersOf({ text }: Pick<Clip, 'text'>, brand: BrandKit): string | null {
  const { style, width } = text!;
  const { light, dark, white } = coloursOf(brand);
  const inks = new Set([light, dark, white, '#ffffff', '#101010']);
  return HEADLINE_LOOKS.find((kind) => {
    const ready = styleOf(kind, brand);
    const changed = changedSettings({ style }, { style: ready });
    return Math.abs(width - kind.width) < 0.005 && (!changed.length || (ready.box.mode === 'none' && inks.has(style.fill) && changed.every((path) => INK.test(path))));
  })?.id ?? null;
}
