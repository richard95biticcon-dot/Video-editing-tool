/**
 * Colours that have to stay what they are while a look changes everything around them, such as that of a product. All sums are in
 * OKLab, where equal distances look equally different. The compositor does the same with every pixel (`gl/grade.ts` in the engine).
 */
import { neutralGrade } from './defaults';
import type { ColorGrade, KeptColor } from './types';

/** Lightness, green to red, blue to yellow. */
export type Lab = readonly [l: number, a: number, b: number];
type Rgb = readonly [r: number, g: number, b: number];

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Red, green and blue from 0 to 1. */
export const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb;

export function labOf(rgb: Rgb): Lab {
  const [r, g, b] = rgb.map(linear) as unknown as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** The way back, as #rrggbb. Null for a colour that no screen can show. */
export function hexOfLab([light, a, b]: Lab): string | null {
  const [l, m, s] = ([[0.3963377774, 0.2158037573], [-0.1055613458, -0.0638541728], [-0.0894841775, -1.291485548]] as const).map(([red, yellow]) => (light + red * a + yellow * b) ** 3) as unknown as Rgb;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  if (rgb.some((v) => v < -0.002 || v > 1.002)) return null;
  const channel = (v: number) => Math.round(255 * (v <= 0.0031308 ? Math.max(0, v) * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
  return `#${rgb.map((v) => channel(v).toString(16).padStart(2, '0')).join('')}`;
}

/** On one clip. More would leave little for the look to change. */
export const MOST_KEPT = 4;
export const KEPT = { range: 0.35, softness: 0.5 };
/** Keeps a lean from running away where it is almost black. */
export const LEAN_FLOOR = 0.05;

/** How far a colour leans to red and to yellow for how light it is. A thing in light and in shade has the same lean. */
export const leanOf = ([l, a, b]: Lab): readonly [number, number] => [a / (l + LEAN_FLOOR), b / (l + LEAN_FLOOR)];

/** What the compositor needs to know of a kept colour. */
export interface KeptReach {
  lightness: number;
  lean: readonly [number, number];
  /** What a difference in lightness counts for. Greys have nothing else to be told apart by. */
  weight: number;
  /** Closer than the first it stays altogether, further than the second not at all. */
  inner: number;
  outer: number;
}

export function reachOf({ color, range, softness }: KeptColor): KeptReach {
  const lab = labOf(rgbOf(color));
  const lean = leanOf(lab);
  const strong = Math.min(1, Math.hypot(...lean) / 0.16);
  const reach = 0.015 + 0.3 * range ** 1.3;
  return { lightness: lab[0], lean, weight: 0.7 - 0.6 * strong, inner: reach * (1 - 0.85 * softness), outer: reach * (1 + 0.7 * softness) + 0.004 };
}

/** 0 to 1: how much of a colour stays because of this one. */
export function keptShare(rgb: Rgb, { lightness, lean, weight, inner, outer }: KeptReach): number {
  const lab = labOf(rgb);
  const [a, b] = leanOf(lab);
  const t = Math.min(1, Math.max(0, (Math.hypot(a - lean[0], b - lean[1], (lab[0] - lightness) * weight) - inner) / (outer - inner)));
  return 1 - t * t * (3 - 2 * t);
}

const LIGHT = ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'temperature', 'tint'] as const;

/** The part of a grade that kept colours take part in: light and white balance as somebody set them, without the look. */
export const lightOf = (grade: ColorGrade): ColorGrade => ({ ...neutralGrade(), ...Object.fromEntries(LIGHT.map((key) => [key, grade[key]])) });
