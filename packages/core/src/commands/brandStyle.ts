/** Title presets in the brand's own fonts and colours. */
import { shadeOn } from '../captionLook';
import { contrast, readableOn } from '../contrast';
import { emptyBrand } from '../defaults';
import { DEFAULT_TEXT_STYLE, mergeStyle, titlePreset, type StyleChanges } from '../textStyles';
import type { BrandKit, TextStyle } from '../types';

/** Handwriting, a label typed in the app, a quiet serif: here the typeface is the point, so the brand's does not replace it. */
const FONT_OF: Record<string, 'headingFont' | 'bodyFont'> = {
  headline: 'headingFont', shout: 'headingFont', question: 'headingFont', price: 'headingFont', stat: 'headingFont', versus: 'headingFont', step: 'headingFont',
  button: 'bodyFont', badge: 'bodyFont', quote: 'bodyFont', 'lower-third': 'bodyFont', disclaimer: 'bodyFont',
};

/** The close lines of a preset were set for its own letters. From the tail of a "g" to the top of an "l" Poppins needs 1.08 of its size, more than any other font of the app. */
export const CLEAR_LINES = 1.16;

const presetStyle = (presetId: string): TextStyle => mergeStyle(DEFAULT_TEXT_STYLE, titlePreset(presetId).style as StyleChanges);

/**
 * What the brand changes about a preset; pass it to add_text as `style`. What the brand kit leaves at its default keeps the character of the
 * preset, unless one hand is to be seen in all of them: then they share its two fonts in any case.
 */
export function brandStyle(presetId: string, brand: BrandKit, oneHand = false): StyleChanges {
  const plain = emptyBrand();
  const base = presetStyle(presetId);
  const [text = plain.colors[0]!, background = plain.colors[1]!, accent = plain.colors[2]!] = brand.colors.map((c) => c.slice(0, 7));
  const changes: StyleChanges = {};
  const font = FONT_OF[presetId] ?? (oneHand && presetId === 'native' ? 'bodyFont' : undefined);
  const weight = font === 'headingFont' ? brand.headingWeight : undefined;
  if (font && (oneHand || weight || brand[font] !== plain[font])) {
    changes.font = brand[font];
    if (brand[font] !== base.font) {
      // The heavy fonts among the presets come in one weight, which is the lightest of others.
      if (base.weight === 400) changes.weight = 900;
      if (!base.uppercase) changes.lineHeight = Math.max(base.lineHeight, CLEAR_LINES);
    }
    if (weight) changes.weight = weight;
  }
  if (presetId === 'price' && (background !== plain.colors[1] || text !== plain.colors[0]) && contrast(text, background) >= 4.5) Object.assign(changes, { fill: text, box: { color: background } });
  if (accent === plain.colors[2]) return changes;
  if (presetId === 'button') return { ...changes, fill: readableOn(accent), accent: readableOn(accent), box: { color: accent } };
  const behind = base.box.mode === 'none' ? null : (changes.box?.color ?? base.box.color);
  // Too pale or too dark for the label, it is still theirs in another shade. The colour of the preset belongs to nobody.
  return { ...changes, accent: behind && contrast(accent, behind) < 3 ? shadeOn(accent, behind) : accent };
}

/** The finished style, for previews. */
export const brandedTitle = (presetId: string, brand: BrandKit): TextStyle => mergeStyle(presetStyle(presetId), brandStyle(presetId, brand));
