/** Title presets in the brand's own fonts and colours. Whatever the brand kit leaves at its default keeps the preset's character. */
import { DEFAULT_TEXT_STYLE, emptyBrand, nearestWeight, titlePreset, type BrandKit, type CommandInput, type TextStyle } from '@cutroom/core';
import { contrast, readableOn } from './colors';

export type StyleChanges = NonNullable<CommandInput<'add_text'>['style']>;

/** Handwriting, a label typed in the app, a quiet serif: here the typeface is the point, so the brand's does not replace it. */
const FONT_OF: Record<string, 'headingFont' | 'bodyFont'> = {
  headline: 'headingFont', shout: 'headingFont', question: 'headingFont', price: 'headingFont', stat: 'headingFont', versus: 'headingFont', step: 'headingFont',
  button: 'bodyFont', badge: 'bodyFont', quote: 'bodyFont', 'lower-third': 'bodyFont', disclaimer: 'bodyFont',
};

/** The same merge the add_text command does, for showing a style before it is used. */
export function mergeStyle(base: TextStyle, { stroke, shadow, box, ...rest }: StyleChanges): TextStyle {
  const out = { ...base, ...rest, stroke: { ...base.stroke, ...stroke }, shadow: { ...base.shadow, ...shadow }, box: { ...base.box, ...box } } as TextStyle;
  return { ...out, weight: nearestWeight(out.font, out.weight) };
}

const presetStyle = (presetId: string): TextStyle => mergeStyle(DEFAULT_TEXT_STYLE, titlePreset(presetId).style as StyleChanges);

/** What the brand changes about a preset; pass it to add_text as `style`. */
export function brandStyle(presetId: string, brand: BrandKit): StyleChanges {
  const plain = emptyBrand();
  const base = presetStyle(presetId);
  const [text = plain.colors[0]!, background = plain.colors[1]!, accent = plain.colors[2]!] = brand.colors;
  const changes: StyleChanges = {};
  const font = FONT_OF[presetId];
  if (font && brand[font] !== plain[font]) changes.font = brand[font];
  if (presetId === 'price' && (background !== plain.colors[1] || text !== plain.colors[0]) && contrast(text, background) >= 4.5) Object.assign(changes, { fill: text, box: { color: background } });
  if (accent === plain.colors[2]) return changes;
  if (presetId === 'button') return { ...changes, fill: readableOn(accent), accent: readableOn(accent), box: { color: accent } };
  const behind = base.box.mode === 'none' ? null : (changes.box?.color ?? base.box.color);
  return behind && contrast(accent, behind) < 3 ? changes : { ...changes, accent };
}

/** The finished style, for previews. */
export const brandedTitle = (presetId: string, brand: BrandKit): TextStyle => mergeStyle(presetStyle(presetId), brandStyle(presetId, brand));
