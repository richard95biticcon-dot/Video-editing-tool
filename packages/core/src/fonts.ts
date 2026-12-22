export interface FontFamily {
  family: string;
  weights: number[];
  italic: boolean;
  mood: 'clean' | 'loud' | 'elegant' | 'playful' | 'technical';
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

/** Browsers fake missing weights by smearing the outline; snapping to a real one keeps type crisp. */
export function nearestWeight(family: string, weight: number): number {
  const font = FONTS.find((f) => f.family === family);
  if (!font) return weight;
  return font.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));
}
