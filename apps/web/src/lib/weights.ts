/** The weights of a typeface, by the names people know. */
import { fontFamily } from '@cutroom/core';

const NAMES: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };

export const weightName = (weight: number): string => NAMES[weight] ?? String(weight);

/** What a font can be set in. One that nobody knows may have any of them. */
export const weightOptions = (font: string | null): { value: string; label: string }[] =>
  ((font === null ? undefined : fontFamily(font))?.weights ?? Object.keys(NAMES).map(Number)).map((weight) => ({ value: String(weight), label: weightName(weight) }));
