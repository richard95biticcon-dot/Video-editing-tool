/** How well one colour can be told from another. */

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);

/** As the accessibility guidelines measure it: 1 (none) to 21 (black on white). */
export function contrast(one: string, other: string): number {
  const [a, b] = [one, other].map((hex) => {
    const [r, g, blue] = channels(hex).map(linear) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  }) as [number, number];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** What the brand writes with in place of white, or white itself when its light colour would look dull on footage. */
export const whiteOf = (light: string): string => (contrast(light, '#000000') >= 14 ? light : '#ffffff');

/** Black or white, whichever reads better on this colour. */
export const readableOn = (background: string): string => (contrast('#101010', background) >= contrast('#ffffff', background) ? '#101010' : '#ffffff');

/** Two names for what everybody would call the same colour. */
export const sameTone = (a: string | undefined, b: string | undefined): boolean =>
  !!a && !!b && [1, 3, 5].reduce((sum, i) => sum + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) <= 12;
