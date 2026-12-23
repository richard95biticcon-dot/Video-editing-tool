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
  ...['top left', 'top right', 'bottom right', 'bottom left'].flatMap((corner, i) => (['x', 'y'] as const).map((axis) => p(`surface.corners.${i}.${axis}`, `Surface ${corner} ${axis.toUpperCase()}`, -3, 3, 0.001))),
  p('shape.width', 'Shape width', 0, 3),
  p('shape.height', 'Shape height', 0, 3),
  p('shape.thickness', 'Thickness of a drawn mark', 0.5, 300, 0.5, 'px'),
  p('shape.drawn', 'Drawn mark, how much of it', 0, 1),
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
  // Only marks drawn by hand have these two.
  if ((path === 'shape.thickness' || path === 'shape.drawn') && readProperty(clip, path) === undefined) return undefined;
  if (path.startsWith('surface.') && !clip.surface) return undefined;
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
  /** The moment it is made for lies in the middle between these two points, never the first or the last one. */
  moment: [number, number];
  /** What happens at that moment, as something to ask for. */
  here: string;
}

export const RAMPS: RampPreset[] = [
  { id: 'hero', name: 'Hero', about: 'Fast in, slow for the moment, fast out.', moment: [2, 3], here: 'Slow down here', points: [{ t: 0, speed: 3 }, { t: 0.3, speed: 3 }, { t: 0.42, speed: 0.4 }, { t: 0.68, speed: 0.4 }, { t: 0.8, speed: 3 }, { t: 1, speed: 3 }] },
  { id: 'bullet', name: 'Bullet time', about: 'Quick, and almost stops in the middle.', moment: [1, 2], here: 'Slow down here', points: [{ t: 0, speed: 2.4 }, { t: 0.4, speed: 0.2 }, { t: 0.6, speed: 0.2 }, { t: 1, speed: 2.4 }] },
  { id: 'impact', name: 'Impact', about: 'Normal up to the hit, slow right after it, then normal again.', moment: [2, 2], here: 'The hit is here', points: [{ t: 0, speed: 1 }, { t: 0.4, speed: 1 }, { t: 0.43, speed: 0.25 }, { t: 0.65, speed: 0.25 }, { t: 0.8, speed: 1 }, { t: 1, speed: 1 }] },
  { id: 'twice', name: 'Two moments', about: 'Two slow moments with a rush before, between and after them.', moment: [2, 3], here: 'First slow part here', points: [{ t: 0, speed: 2.5 }, { t: 0.16, speed: 2.5 }, { t: 0.24, speed: 0.4 }, { t: 0.38, speed: 0.4 }, { t: 0.46, speed: 2.5 }, { t: 0.56, speed: 2.5 }, { t: 0.64, speed: 0.4 }, { t: 0.78, speed: 0.4 }, { t: 0.86, speed: 2.5 }, { t: 1, speed: 2.5 }] },
  { id: 'open', name: 'Slow start', about: 'Opens in slow motion and picks up to normal.', moment: [1, 1], here: 'Pick up speed here', points: [{ t: 0, speed: 0.3 }, { t: 0.4, speed: 0.3 }, { t: 0.6, speed: 1 }, { t: 1, speed: 1 }] },
  { id: 'reveal', name: 'Slow end', about: 'Rushes in and ends in slow motion; good for a reveal.', moment: [2, 2], here: 'Slow from here on', points: [{ t: 0, speed: 3 }, { t: 0.45, speed: 3 }, { t: 0.6, speed: 0.35 }, { t: 1, speed: 0.35 }] },
  { id: 'land', name: 'Land', about: 'Rushes in and settles to normal; good after a whip pan.', moment: [1, 1], here: 'Settle down here', points: [{ t: 0, speed: 5 }, { t: 0.35, speed: 1 }, { t: 1, speed: 1 }] },
  { id: 'launch', name: 'Launch', about: 'Starts normal and accelerates away into the next cut.', moment: [1, 1], here: 'Take off here', points: [{ t: 0, speed: 1 }, { t: 0.6, speed: 1 }, { t: 1, speed: 5 }] },
  { id: 'build', name: 'Build up', about: 'Gets faster all the way into the next cut.', moment: [2, 2], here: 'Be fast from here on', points: [{ t: 0, speed: 0.5 }, { t: 0.35, speed: 0.8 }, { t: 0.7, speed: 2 }, { t: 1, speed: 6 }] },
  { id: 'brake', name: 'Brake', about: 'Slows down all the way until it almost stands still.', moment: [2, 2], here: 'Be slow from here on', points: [{ t: 0, speed: 2 }, { t: 0.35, speed: 1.2 }, { t: 0.7, speed: 0.5 }, { t: 1, speed: 0.15 }] },
  { id: 'montage', name: 'Montage', about: 'Alternates quick and slow.', moment: [2, 2], here: 'Slow down here', points: [{ t: 0, speed: 0.6 }, { t: 0.2, speed: 3 }, { t: 0.4, speed: 0.6 }, { t: 0.6, speed: 3 }, { t: 0.8, speed: 0.6 }, { t: 1, speed: 3 }] },
  { id: 'pulse', name: 'Pulse', about: 'Swings softly between quick and slow.', moment: [4, 4], here: 'Slow down here', points: [{ t: 0, speed: 1 }, { t: 0.125, speed: 2 }, { t: 0.25, speed: 0.7 }, { t: 0.375, speed: 2 }, { t: 0.5, speed: 0.7 }, { t: 0.625, speed: 2 }, { t: 0.75, speed: 0.7 }, { t: 0.875, speed: 2 }, { t: 1, speed: 1 }] },
  { id: 'jump', name: 'Jump cut', about: 'Skips forward through dead time.', moment: [2, 2], here: 'Skip here', points: [{ t: 0, speed: 1 }, { t: 0.45, speed: 1 }, { t: 0.5, speed: 8 }, { t: 0.55, speed: 1 }, { t: 1, speed: 1 }] },
  { id: 'lapse', name: 'Time-lapse', about: 'Races through the work in the middle: cooking, building, cleaning.', moment: [2, 3], here: 'Race through here', points: [{ t: 0, speed: 1 }, { t: 0.2, speed: 1 }, { t: 0.3, speed: 8 }, { t: 0.7, speed: 8 }, { t: 0.8, speed: 1 }, { t: 1, speed: 1 }] },
];
