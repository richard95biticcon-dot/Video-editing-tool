import { effectDef } from './effects';
import type { Clip } from './types';

export interface AnimatableProperty {
  path: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: 'px' | '%' | '°' | 'dB' | 'x' | 'stops';
}

const p = (path: string, label: string, min: number, max: number, step = 0.01, unit?: AnimatableProperty['unit']): AnimatableProperty => ({ path, label, min, max, step, unit });

/** Properties that accept keyframes, besides effect parameters. */
export const ANIMATABLE: AnimatableProperty[] = [
  p('transform.x', 'Position X', -2, 2, 0.001),
  p('transform.y', 'Position Y', -2, 2, 0.001),
  p('transform.scale', 'Scale', 0, 20, 0.01, 'x'),
  p('transform.scaleX', 'Stretch X', 0, 10, 0.01, 'x'),
  p('transform.scaleY', 'Stretch Y', 0, 10, 0.01, 'x'),
  p('transform.rotation', 'Rotation', -3600, 3600, 0.1, '°'),
  p('opacity', 'Opacity', 0, 1),
  p('radius', 'Corner radius', 0, 540, 1, 'px'),
  p('crop.left', 'Crop left', 0, 0.99),
  p('crop.top', 'Crop top', 0, 0.99),
  p('crop.right', 'Crop right', 0, 0.99),
  p('crop.bottom', 'Crop bottom', 0, 0.99),
  p('mask.x', 'Mask X', -1, 2),
  p('mask.y', 'Mask Y', -1, 2),
  p('mask.width', 'Mask width', 0, 3),
  p('mask.height', 'Mask height', 0, 3),
  p('mask.rotation', 'Mask rotation', -360, 360, 0.1, '°'),
  p('mask.feather', 'Mask feather', 0, 1),
  p('color.exposure', 'Exposure', -3, 3, 0.01, 'stops'),
  p('color.contrast', 'Contrast', -1, 1),
  p('color.saturation', 'Saturation', -1, 1),
  p('color.temperature', 'Temperature', -1, 1),
  p('color.tint', 'Tint', -1, 1),
  p('color.hue', 'Hue', -180, 180, 1, '°'),
  p('color.lutMix', 'Look strength', 0, 1),
  p('audio.volume', 'Volume', -60, 12, 0.1, 'dB'),
  p('audio.pan', 'Pan', -1, 1),
  p('text.style.size', 'Text size', 4, 1000, 1, 'px'),
  p('text.style.tracking', 'Text tracking', -200, 1000, 1),
  p('shape.width', 'Shape width', 0, 3),
  p('shape.height', 'Shape height', 0, 3),
];

const BY_PATH = new Map(ANIMATABLE.map((a) => [a.path, a]));

/** Looks up a property for one clip, including "effects.<id>.<param>". Returns undefined when it cannot be animated. */
export function animatable(clip: Clip, path: string): AnimatableProperty | undefined {
  if (path.startsWith('effects.')) {
    const [, id, key] = path.split('.');
    const effect = clip.effects.find((e) => e.id === id);
    const param = effect && effectDef(effect.type)?.params.find((q) => q.key === key && q.type === 'number');
    if (!effect || !param) return undefined;
    return { path, label: `${effectDef(effect.type)!.name}: ${param.label}`, min: param.min ?? 0, max: param.max ?? 1, step: param.step ?? 0.01 };
  }
  if (path.startsWith('text.') && !clip.text) return undefined;
  if (path.startsWith('shape.') && !clip.shape) return undefined;
  return BY_PATH.get(path);
}

export function readProperty(clip: Clip, path: string): number | undefined {
  if (path.startsWith('effects.')) {
    const [, id, key] = path.split('.');
    const value = clip.effects.find((e) => e.id === id)?.params[key ?? ''];
    return typeof value === 'number' ? value : undefined;
  }
  let node: unknown = clip;
  for (const key of path.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return typeof node === 'number' ? node : undefined;
}

/** The counterpart of readProperty. Only for paths that readProperty can read. */
export function writeProperty(clip: Clip, path: string, value: number): void {
  if (path.startsWith('effects.')) {
    const [, id, key] = path.split('.');
    const effect = clip.effects.find((e) => e.id === id);
    if (effect && key) effect.params[key] = value;
    return;
  }
  const keys = path.split('.');
  let node = clip as unknown as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) node = node[key] as Record<string, unknown>;
  node[keys[keys.length - 1]!] = value;
}

export interface RampPreset {
  id: string;
  name: string;
  about: string;
  points: { t: number; speed: number }[];
}

export const RAMPS: RampPreset[] = [
  { id: 'hero', name: 'Hero', about: 'Fast in, slow for the moment, fast out.', points: [{ t: 0, speed: 3 }, { t: 0.3, speed: 3 }, { t: 0.42, speed: 0.4 }, { t: 0.68, speed: 0.4 }, { t: 0.8, speed: 3 }, { t: 1, speed: 3 }] },
  { id: 'montage', name: 'Montage', about: 'Alternates quick and slow.', points: [{ t: 0, speed: 0.6 }, { t: 0.2, speed: 3 }, { t: 0.4, speed: 0.6 }, { t: 0.6, speed: 3 }, { t: 0.8, speed: 0.6 }, { t: 1, speed: 3 }] },
  { id: 'bullet', name: 'Bullet time', about: 'Normal speed that almost stops in the middle.', points: [{ t: 0, speed: 2.4 }, { t: 0.4, speed: 0.2 }, { t: 0.6, speed: 0.2 }, { t: 1, speed: 2.4 }] },
  { id: 'land', name: 'Land', about: 'Rushes in and settles to normal; good after a whip pan.', points: [{ t: 0, speed: 5 }, { t: 0.35, speed: 1 }, { t: 1, speed: 1 }] },
  { id: 'launch', name: 'Launch', about: 'Starts normal and accelerates away into the next cut.', points: [{ t: 0, speed: 1 }, { t: 0.6, speed: 1 }, { t: 1, speed: 5 }] },
  { id: 'jump', name: 'Jump cut', about: 'Skips forward through dead time.', points: [{ t: 0, speed: 1 }, { t: 0.45, speed: 1 }, { t: 0.5, speed: 8 }, { t: 0.55, speed: 1 }, { t: 1, speed: 1 }] },
];
