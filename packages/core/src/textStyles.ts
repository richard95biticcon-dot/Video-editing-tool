import type { z } from 'zod';
import type { textStyle } from './commands/schemas';
import { nearestWeight } from './fonts';
import type { TextStyle } from './types';

/** What a change of the look may name. */
export type StyleChanges = z.output<typeof textStyle>;

/** Merges a partial style, including its nested stroke, shadow and box. */
export function mergeStyle<T extends TextStyle>(base: T, changes: StyleChanges & Record<string, unknown>): T {
  const { stroke: s, shadow, box, ...rest } = changes;
  const out = { ...base, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) } as T;
  if (s) out.stroke = { ...base.stroke, ...s };
  if (shadow) out.shadow = { ...base.shadow, ...shadow };
  if (box) out.box = { ...base.box, ...box };
  if (changes.fillTo === null) delete out.fillTo;
  if (changes.font || changes.weight) out.weight = nearestWeight(out.font, out.weight);
  return out;
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'Montserrat',
  weight: 800,
  italic: false,
  size: 84,
  lineHeight: 1.08,
  tracking: -10,
  align: 'center',
  uppercase: false,
  fill: '#ffffff',
  stroke: { color: '#000000', width: 0 },
  shadow: { enabled: true, color: '#00000099', blur: 18, x: 0, y: 6 },
  box: { mode: 'none', color: '#000000', padX: 28, padY: 16, radius: 14 },
  accent: '#d7f64a',
};

/** The style of what has to be there and is not meant to be noticed first. */
export const SMALL_PRINT = 'disclaimer';
/** The style of what says who somebody is. Its place is worked out, see labels.ts. */
export const LOWER_THIRD = 'lower-third';

export interface TitlePreset {
  id: string;
  name: string;
  group: 'Hook' | 'Offer' | 'Proof' | 'Info' | 'Note';
  /** Placeholder copy that shows what the style is for. */
  sample: string;
  /** Vertical position, canvas fraction from centre. */
  y: number;
  x?: number;
  width: number;
  motionIn?: string;
  motionOut?: string;
  motionLoop?: string;
  style: Partial<TextStyle>;
}

export const TITLE_PRESETS: TitlePreset[] = [
  {
    id: 'headline', name: 'Headline', group: 'Hook', sample: 'I was doing this\n*completely wrong*', y: -0.24, width: 0.86, motionIn: 'pop',
    style: { size: 92, weight: 900, lineHeight: 1.04 },
  },
  {
    id: 'native', name: 'Native label', group: 'Hook', sample: 'things I wish I knew sooner', y: -0.22, width: 0.8,
    style: { font: 'Inter', weight: 700, size: 58, fill: '#101010', accent: '#e0245e', tracking: -8, lineHeight: 1.32, shadow: { enabled: false, color: '#00000000', blur: 0, x: 0, y: 0 }, box: { mode: 'line', color: '#ffffff', padX: 22, padY: 10, radius: 14 } },
  },
  {
    id: 'shout', name: 'Shout', group: 'Hook', sample: 'STOP *scrolling*', y: -0.2, width: 0.92, motionIn: 'slam',
    style: { font: 'Anton', weight: 400, size: 168, uppercase: true, tracking: 0, lineHeight: 1, stroke: { color: '#000000', width: 10 } },
  },
  {
    id: 'question', name: 'Question', group: 'Hook', sample: 'Why does nobody talk about this?', y: -0.2, width: 0.82, motionIn: 'words',
    style: { font: 'DM Serif Display', weight: 400, size: 104, tracking: -5, lineHeight: 1.06 },
  },
  {
    id: 'price', name: 'Price drop', group: 'Offer', sample: '*$29*\ntoday only', y: 0.1, width: 0.7, motionIn: 'pop', motionLoop: 'pulse',
    style: { font: 'Archivo Black', weight: 400, size: 120, lineHeight: 1, fill: '#ffffff', accent: '#d7f64a', box: { mode: 'block', color: '#101010', padX: 56, padY: 36, radius: 32 } },
  },
  {
    id: 'button', name: 'CTA button', group: 'Offer', sample: 'Shop now', y: 0.24, width: 0.8, motionIn: 'pop', motionLoop: 'pulse',
    style: { font: 'Inter', weight: 800, size: 64, fill: '#101010', accent: '#101010', shadow: { enabled: true, color: '#00000066', blur: 26, x: 0, y: 10 }, box: { mode: 'block', color: '#d7f64a', padX: 72, padY: 34, radius: 999 } },
  },
  {
    id: 'badge', name: 'Badge', group: 'Offer', sample: 'FREE SHIPPING', y: -0.36, width: 0.7, motionIn: 'slide-down',
    style: { font: 'Space Grotesk', weight: 700, size: 40, uppercase: true, tracking: 60, fill: '#101010', accent: '#e0245e', shadow: { enabled: false, color: '#00000000', blur: 0, x: 0, y: 0 }, box: { mode: 'block', color: '#ffffff', padX: 30, padY: 16, radius: 999 } },
  },
  {
    id: 'quote', name: 'Testimonial', group: 'Proof', sample: '“My skin has never\nlooked like this.”\n*★★★★★ Dana R.*', y: 0.16, width: 0.8, motionIn: 'slide-up',
    style: { font: 'Inter', weight: 600, size: 54, lineHeight: 1.3, fill: '#141414', accent: '#b07a00', shadow: { enabled: true, color: '#00000055', blur: 30, x: 0, y: 12 }, box: { mode: 'block', color: '#ffffff', padX: 46, padY: 38, radius: 28 } },
  },
  {
    id: 'stat', name: 'Big number', group: 'Proof', sample: '*87%*\nsaw it in 2 weeks', y: -0.05, width: 0.84, motionIn: 'pop',
    style: { font: 'Archivo Black', weight: 400, size: 132, lineHeight: 1.02, tracking: -20 },
  },
  {
    id: 'versus', name: 'Comparison label', group: 'Proof', sample: 'THEIRS', y: -0.38, width: 0.4, motionIn: 'fade',
    style: { font: 'Oswald', weight: 700, size: 64, uppercase: true, tracking: 40, fill: '#ffffff', box: { mode: 'block', color: '#d93a3a', padX: 28, padY: 12, radius: 10 } },
  },
  {
    id: LOWER_THIRD, name: 'Lower third', group: 'Info', sample: '*Dr. Maya Chen*\nDermatologist, 14 years', y: 0.28, x: -0.1, width: 0.7, motionIn: 'slide-right',
    style: { font: 'Inter', weight: 600, size: 44, align: 'left', lineHeight: 1.28, accent: '#ffffff', fill: '#d6d6d6', box: { mode: 'block', color: '#101010d9', padX: 34, padY: 22, radius: 14 } },
  },
  {
    id: 'step', name: 'Numbered step', group: 'Info', sample: '*1.* Cleanse for 60 seconds', y: -0.34, width: 0.86, motionIn: 'slide-right',
    style: { font: 'Poppins', weight: 700, size: 62, lineHeight: 1.14 },
  },
  {
    id: 'editorial', name: 'Editorial', group: 'Info', sample: 'The slow morning', y: 0, width: 0.8, motionIn: 'fade',
    style: { font: 'Playfair Display', weight: 600, italic: true, size: 110, tracking: -15, lineHeight: 1.02 },
  },
  {
    id: 'handwritten', name: 'Handwritten note', group: 'Note', sample: 'this bit right here →', y: 0.05, width: 0.6, motionIn: 'write',
    style: { font: 'Caveat', weight: 700, size: 96, tracking: 0 },
  },
  {
    // On a phone this is as large as the text of a message. Anything smaller is only there for show, and what has to be on an ad has to be read.
    id: SMALL_PRINT, name: 'Small print', group: 'Note', sample: 'Results vary. Based on a 28-day study of 104 people.', y: 0.33, width: 0.84,
    style: { font: 'Inter', weight: 500, size: 34, tracking: 0, lineHeight: 1.3, fill: '#ffffffcc' },
  },
];

export const titlePreset = (id: string): TitlePreset => TITLE_PRESETS.find((p) => p.id === id) ?? TITLE_PRESETS[0]!;
