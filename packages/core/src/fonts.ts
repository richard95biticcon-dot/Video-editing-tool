import type { Asset, FontFile } from './types';

export interface FontFamily {
  family: string;
  weights: number[];
  italic: boolean;
  mood: 'clean' | 'loud' | 'elegant' | 'playful' | 'technical';
  /** Added by the person instead of shipped with the app. */
  own?: boolean;
}

/** Fonts shipped with the app (all open licensed), so titles render the same on every machine and offline. */
export const FONTS: FontFamily[] = [
  { family: 'Inter', weights: [400, 500, 600, 700, 800, 900], italic: false, mood: 'clean' },
  { family: 'Montserrat', weights: [500, 700, 800, 900], italic: true, mood: 'clean' },
  { family: 'Poppins', weights: [400, 600, 700, 800, 900], italic: true, mood: 'clean' },
  { family: 'Roboto', weights: [400, 500, 700, 900], italic: false, mood: 'clean' },
  { family: 'Space Grotesk', weights: [500, 700], italic: false, mood: 'technical' },
  { family: 'Anton', weights: [400], italic: false, mood: 'loud' },
  { family: 'Bebas Neue', weights: [400], italic: false, mood: 'loud' },
  { family: 'Archivo Black', weights: [400], italic: false, mood: 'loud' },
  { family: 'Oswald', weights: [500, 700], italic: false, mood: 'loud' },
  { family: 'Bangers', weights: [400], italic: false, mood: 'playful' },
  { family: 'Luckiest Guy', weights: [400], italic: false, mood: 'playful' },
  { family: 'Permanent Marker', weights: [400], italic: false, mood: 'playful' },
  { family: 'Caveat', weights: [700], italic: false, mood: 'playful' },
  { family: 'Playfair Display', weights: [600, 800], italic: true, mood: 'elegant' },
  { family: 'DM Serif Display', weights: [400], italic: true, mood: 'elegant' },
  { family: 'JetBrains Mono', weights: [500, 700], italic: false, mood: 'technical' },
];

export const FONT_NAMES = FONTS.map((f) => f.family);

function weightsOf({ weight, maxWeight = weight }: FontFile): number[] {
  const covered = [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((w) => w >= weight && w <= maxWeight);
  return covered.length ? covered : [weight];
}

/** The font files a project brought along, as families. Files of a built-in font add their weights to that one. */
export function ownFonts(assets: Record<string, Asset>): FontFamily[] {
  const families = new Map<string, FontFamily>();
  for (const { font } of Object.values(assets)) {
    if (!font) continue;
    const known = families.get(font.family) ?? FONTS.find((f) => f.family === font.family) ?? { family: font.family, weights: [], italic: false, mood: 'clean' };
    families.set(font.family, { ...known, own: true, italic: known.italic || font.italic, weights: [...new Set([...known.weights, ...weightsOf(font)])].sort((x, y) => x - y) });
  }
  return [...families.values()].sort((x, y) => x.family.localeCompare(y.family));
}

/** Every font a project can use, its own first. */
export function fontsOf(assets: Record<string, Asset>): FontFamily[] {
  const own = ownFonts(assets);
  return [...own, ...FONTS.filter((f) => !own.some((o) => o.family === f.family))];
}

let fonts = FONTS;
/** Fonts are registered with a browser page as a whole, so what is known about them is kept the same way. */
export function registerFonts(list: FontFamily[]): void {
  fonts = list;
}
export const fontFamily = (family: string): FontFamily | undefined => fonts.find((f) => f.family === family);

/** Browsers fake missing weights by smearing the outline; snapping to a real one keeps type crisp. */
export function nearestWeight(family: string, weight: number): number {
  const font = fontFamily(family);
  if (!font) return weight;
  return font.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));
}
