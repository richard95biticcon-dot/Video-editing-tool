/** How a layer is mixed with what lies below it: Photoshop's names, the formulas, and what the editor has instead. */
import type { BlendMode } from '@cutroom/core';
import type { Rgb } from './layerFacts';

export interface Blend {
  /** As Photoshop shows it. */
  name: string;
  /** The same one in the editor, or the one that comes closest. */
  mode: BlendMode;
  /** The editor does not have it. */
  near?: true;
  /** From what is below and what is on top, for one of the three colours at a time. Missing when the top one simply covers. */
  mix?(below: number, top: number): number;
  /** The same for modes that need all three colours at once. */
  whole?(below: Rgb, top: Rgb): Rgb;
}

const multiply = (b: number, t: number) => b * t;
const screen = (b: number, t: number) => b + t - b * t;
const hard = (b: number, t: number) => (t <= 0.5 ? multiply(b, 2 * t) : screen(b, 2 * t - 1));
const dodge = (b: number, t: number) => (b <= 0 ? 0 : t >= 1 ? 1 : Math.min(1, b / (1 - t)));
const burn = (b: number, t: number) => (b >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.min(1, (1 - b) / t));
const soft = (b: number, t: number) => (t <= 0.5 ? b - (1 - 2 * t) * b * (1 - b) : b + (2 * t - 1) * (Math.sqrt(b) - b));

const light = ([r, g, b]: Rgb): number => 0.3 * r + 0.59 * g + 0.11 * b;
const spread = (c: Rgb): number => Math.max(...c) - Math.min(...c);

/** The same colour at another brightness, pulled towards grey where it would leave the range. */
function lit(c: Rgb, wanted: number): Rgb {
  const change = wanted - light(c);
  const moved = c.map((v) => v + change);
  const [low, high] = [Math.min(...moved), Math.max(...moved)];
  return moved.map((v) => {
    const up = low < 0 ? wanted + ((v - wanted) * wanted) / (wanted - low) : v;
    return high > 1 ? wanted + ((up - wanted) * (1 - wanted)) / (high - wanted) : up;
  }) as Rgb;
}

/** The same hue with another strength. */
function strong(c: Rgb, wanted: number): Rgb {
  const [low, range] = [Math.min(...c), spread(c)];
  return c.map((v) => (range ? ((v - low) * wanted) / range : 0)) as Rgb;
}

const BLENDS = new Map<string, Blend>([
  ['norm', { name: 'Normal', mode: 'normal' }],
  ['pass', { name: 'Pass Through', mode: 'normal' }],
  ['diss', { name: 'Dissolve', mode: 'normal', near: true }],
  ['dark', { name: 'Darken', mode: 'darken', mix: Math.min }],
  ['mul ', { name: 'Multiply', mode: 'multiply', mix: multiply }],
  ['idiv', { name: 'Color Burn', mode: 'color-burn', mix: burn }],
  ['lbrn', { name: 'Linear Burn', mode: 'multiply', near: true, mix: (b, t) => Math.max(0, b + t - 1) }],
  ['dkCl', { name: 'Darker Color', mode: 'darken', near: true, whole: (b, t) => (light(b) <= light(t) ? b : t) }],
  ['lite', { name: 'Lighten', mode: 'lighten', mix: Math.max }],
  ['scrn', { name: 'Screen', mode: 'screen', mix: screen }],
  ['div ', { name: 'Color Dodge', mode: 'color-dodge', mix: dodge }],
  ['lddg', { name: 'Linear Dodge (Add)', mode: 'add', mix: (b, t) => Math.min(1, b + t) }],
  ['lgCl', { name: 'Lighter Color', mode: 'lighten', near: true, whole: (b, t) => (light(b) >= light(t) ? b : t) }],
  ['over', { name: 'Overlay', mode: 'overlay', mix: (b, t) => hard(t, b) }],
  ['sLit', { name: 'Soft Light', mode: 'soft-light', mix: soft }],
  ['hLit', { name: 'Hard Light', mode: 'hard-light', mix: hard }],
  ['vLit', { name: 'Vivid Light', mode: 'hard-light', near: true, mix: (b, t) => (t <= 0.5 ? burn(b, 2 * t) : dodge(b, 2 * t - 1)) }],
  ['lLit', { name: 'Linear Light', mode: 'hard-light', near: true, mix: (b, t) => Math.min(1, Math.max(0, b + 2 * t - 1)) }],
  ['pLit', { name: 'Pin Light', mode: 'hard-light', near: true, mix: (b, t) => (t <= 0.5 ? Math.min(b, 2 * t) : Math.max(b, 2 * t - 1)) }],
  ['hMix', { name: 'Hard Mix', mode: 'hard-light', near: true, mix: (b, t) => (b + t >= 1 ? 1 : 0) }],
  ['diff', { name: 'Difference', mode: 'difference', mix: (b, t) => Math.abs(b - t) }],
  ['smud', { name: 'Exclusion', mode: 'exclusion', mix: (b, t) => b + t - 2 * b * t }],
  ['fsub', { name: 'Subtract', mode: 'subtract', mix: (b, t) => Math.max(0, b - t) }],
  ['fdiv', { name: 'Divide', mode: 'normal', near: true, mix: (b, t) => (b <= 0 ? 0 : t <= 0 ? 1 : Math.min(1, b / t)) }],
  ['hue ', { name: 'Hue', mode: 'hue', whole: (b, t) => lit(strong(t, spread(b)), light(b)) }],
  ['sat ', { name: 'Saturation', mode: 'saturation', whole: (b, t) => lit(strong(b, spread(t)), light(b)) }],
  ['colr', { name: 'Color', mode: 'color', whole: (b, t) => lit(t, light(b)) }],
  ['lum ', { name: 'Luminosity', mode: 'luminosity', whole: (b, t) => lit(b, light(t)) }],
]);

export const NORMAL = BLENDS.get('norm')!;
export const THROUGH = BLENDS.get('pass')!;
export const blendOf = (key: string): Blend => BLENDS.get(key) ?? { name: key.trim() || 'Unknown', mode: 'normal', near: true };
