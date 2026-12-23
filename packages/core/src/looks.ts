import type { ColorGrade, Wheel } from './types';

type LookGrade = Partial<Omit<ColorGrade, 'enabled' | 'curves' | 'bands' | 'keep' | 'lut' | 'lutMix' | 'lift' | 'gamma' | 'gain'>> & { lift?: Partial<Wheel>; gamma?: Partial<Wheel>; gain?: Partial<Wheel> };

export interface Look {
  id: string;
  name: string;
  use: string;
  grade: LookGrade;
}

/** Built-in looks are grades, not baked tables, so they stay adjustable and add no files. */
export const LOOKS: Look[] = [
  { id: 'clean', name: 'Clean product', use: 'E-commerce, white backgrounds, true colour', grade: { exposure: 0.15, contrast: 0.12, highlights: -0.15, whites: 0.12, vibrance: 0.12 } },
  { id: 'ugc', name: 'Phone-real', use: 'UGC ads that must not look produced', grade: { exposure: 0.08, contrast: -0.06, shadows: 0.18, saturation: 0.06, temperature: 0.04 } },
  { id: 'punchy', name: 'Punchy', use: 'Food, sport, thumbnails', grade: { contrast: 0.28, vibrance: 0.35, saturation: 0.08, blacks: -0.12 } },
  { id: 'golden', name: 'Golden hour', use: 'Lifestyle, travel, wellness', grade: { temperature: 0.32, tint: 0.05, contrast: 0.08, shadows: 0.12, gain: { r: 0.06, g: 0.02, b: -0.05 } } },
  { id: 'teal-orange', name: 'Teal and orange', use: 'Cinematic skin against cool shadows', grade: { contrast: 0.18, vibrance: 0.12, lift: { r: -0.05, g: 0.015, b: 0.06 }, gain: { r: 0.06, g: 0.01, b: -0.06 } } },
  { id: 'soft-skin', name: 'Soft skin', use: 'Beauty close-ups', grade: { contrast: -0.12, highlights: -0.22, shadows: 0.2, temperature: 0.08, tint: 0.05, vibrance: -0.05 } },
  { id: 'moody', name: 'Moody', use: 'Problem scenes, night, drama', grade: { exposure: -0.25, contrast: 0.22, saturation: -0.22, shadows: -0.12, lift: { b: 0.03 }, temperature: -0.12 } },
  { id: 'cool-tech', name: 'Cool tech', use: 'Software, gadgets, B2B', grade: { temperature: -0.22, contrast: 0.15, saturation: -0.06, gain: { b: 0.04 } } },
  { id: 'faded', name: 'Faded film', use: 'Nostalgia, founder stories', grade: { contrast: -0.18, blacks: 0.32, saturation: -0.14, temperature: 0.08, gamma: { g: 0.02 } } },
  { id: 'before', name: 'The "before"', use: 'Before states: flat, slightly green, unflattering', grade: { exposure: -0.12, contrast: -0.1, saturation: -0.32, tint: -0.14, temperature: -0.06 } },
  { id: 'noir', name: 'Noir', use: 'Black and white with bite', grade: { saturation: -1, contrast: 0.38, blacks: -0.15 } },
];

export const look = (id: string | null): Look | undefined => LOOKS.find((l) => l.id === id);

const addWheel = (a: Wheel, b: Partial<Wheel> | undefined, mix: number): Wheel => ({
  r: a.r + (b?.r ?? 0) * mix, g: a.g + (b?.g ?? 0) * mix, b: a.b + (b?.b ?? 0) * mix, y: a.y + (b?.y ?? 0) * mix,
});

/** The grade to render: the clip's own controls plus its look at the chosen strength. */
export function resolveGrade(grade: ColorGrade): ColorGrade {
  const l = look(grade.lut);
  if (!l) return grade;
  const m = grade.lutMix;
  const add = (key: Exclude<keyof LookGrade, 'lift' | 'gamma' | 'gain'>) => grade[key] + (l.grade[key] ?? 0) * m;
  return {
    ...grade,
    exposure: add('exposure'), contrast: add('contrast'), highlights: add('highlights'), shadows: add('shadows'),
    whites: add('whites'), blacks: add('blacks'), temperature: add('temperature'), tint: add('tint'),
    vibrance: add('vibrance'), saturation: Math.max(-1, add('saturation')), hue: add('hue'),
    lift: addWheel(grade.lift, l.grade.lift, m),
    gamma: addWheel(grade.gamma, l.grade.gamma, m),
    gain: addWheel(grade.gain, l.grade.gain, m),
  };
}
