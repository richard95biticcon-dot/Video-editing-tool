/**
 * What effects exist and which knobs they have. The inspector builds its controls from this, the AI gets it as
 * reference, and the renderer (packages/engine/src/gl) implements each id. A test fails if the two drift apart.
 * Sizes are reference pixels: they scale with the canvas so an effect looks the same at 720p and 4K.
 */
export interface ParamDef {
  key: string;
  label: string;
  type: 'number' | 'color' | 'select' | 'toggle';
  default: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: '%' | 'px' | '°' | 'x' | 's' | 'stops';
  options?: { value: string; label: string }[];
}

export interface EffectDef {
  id: string;
  name: string;
  group: 'Blur' | 'Repair' | 'Light' | 'Atmosphere' | 'Stylise' | 'Distort' | 'Retro' | 'Camera' | 'Frame';
  about: string;
  params: ParamDef[];
}

const num = (key: string, label: string, def: number, min: number, max: number, step = 0.01, unit?: ParamDef['unit']): ParamDef => ({
  key, label, type: 'number', default: def, min, max, step, unit,
});
const color = (key: string, label: string, def: string): ParamDef => ({ key, label, type: 'color', default: def });

/** Where in the picture an effect works: fractions of it, as it was filmed. Whatever follows something moves these. */
const place = (softness: number): ParamDef[] => [
  { key: 'shape', label: 'Shape', type: 'select', default: 'oval', options: [{ value: 'oval', label: 'Oval' }, { value: 'box', label: 'Box' }] },
  num('softness', 'Soft edge', softness, 0, 1),
  num('x', 'Centre X', 0.5, -0.5, 1.5, 0.001), num('y', 'Centre Y', 0.5, -0.5, 1.5, 0.001),
  num('width', 'Width', 0.25, 0, 2, 0.001), num('height', 'Height', 0.25, 0, 2, 0.001), num('turn', 'Turn', 0, -3600, 3600, 0.1, '°'),
];

export const EFFECTS: EffectDef[] = [
  { id: 'blur', name: 'Gaussian blur', group: 'Blur', about: 'Even softening. Hides detail or pushes a background back.', params: [num('amount', 'Radius', 20, 0, 200, 1, 'px')] },
  { id: 'motion-blur', name: 'Directional blur', group: 'Blur', about: 'Streaks along one angle, as if the camera moved.', params: [num('amount', 'Length', 40, 0, 300, 1, 'px'), num('angle', 'Angle', 0, -180, 180, 1, '°')] },
  { id: 'zoom-blur', name: 'Zoom blur', group: 'Blur', about: 'Streaks outward from a point; energy and speed.', params: [num('amount', 'Amount', 0.25, 0, 1), num('x', 'Centre X', 0.5, 0, 1), num('y', 'Centre Y', 0.5, 0, 1)] },
  { id: 'tilt-shift', name: 'Tilt shift', group: 'Blur', about: 'Keeps a band sharp and blurs above and below, for product focus.', params: [num('amount', 'Radius', 30, 0, 120, 1, 'px'), num('y', 'Focus Y', 0.5, 0, 1), num('size', 'Band height', 0.3, 0.02, 1)] },
  {
    id: 'spot', name: 'Hide a spot', group: 'Blur', about: 'Blurs, pixelates or covers one place of the picture, such as a face or a number plate. It can follow it.',
    params: [
      { key: 'style', label: 'With', type: 'select', default: 'blur', options: [{ value: 'blur', label: 'Blur' }, { value: 'pixels', label: 'Pixels' }, { value: 'solid', label: 'Colour' }] },
      num('strength', 'Strength', 0.6, 0, 1), ...place(0.2), color('color', 'Colour', '#101010'),
    ],
  },

  { id: 'sharpen', name: 'Sharpen', group: 'Repair', about: 'Restores bite to soft phone or upscaled footage.', params: [num('amount', 'Amount', 0.5, 0, 3)] },
  { id: 'denoise', name: 'Less noise', group: 'Repair', about: 'Takes grain out at once and keeps edges. For dark footage, "Repair the picture" in the Inspector is better, but takes longer.', params: [num('amount', 'Amount', 0.4, 0, 1)] },
  { id: 'skin', name: 'Smoother skin', group: 'Repair', about: 'Evens out spots and blotches on skin. Pores, eyes and hair stay as they are. Little looks best.', params: [num('amount', 'Amount', 0.4, 0, 1), num('size', 'Size', 14, 4, 40, 1, 'px')] },
  { id: 'lens', name: 'Straighten lens', group: 'Repair', about: 'Straightens lines that a very wide lens bent, as action cameras do. Negative for lines that bend inward. Cuts a little off at the corners.', params: [num('amount', 'Amount', 0.5, -1, 1)] },

  {
    id: 'local-color', name: 'Correct one place', group: 'Light', about: 'Light and colour in one place of the picture, or everywhere but there: a face brighter, a sky deeper. It can follow what is there. Also called a power window.',
    params: [
      num('exposure', 'Exposure', 0, -3, 3, 0.01, 'stops'), num('contrast', 'Contrast', 0, -1, 1), num('highlights', 'Highlights', 0, -1, 1), num('shadows', 'Shadows', 0, -1, 1),
      num('temperature', 'Temperature', 0, -1, 1), num('tint', 'Tint', 0, -1, 1), num('saturation', 'Saturation', 0, -1, 1),
      { key: 'outside', label: 'Outside it', type: 'toggle', default: false }, ...place(0.5),
    ],
  },
  { id: 'glow', name: 'Glow', group: 'Light', about: 'Highlights bloom outward; dreamy, premium, night scenes.', params: [num('amount', 'Amount', 0.6, 0, 2), num('threshold', 'Threshold', 0.6, 0, 1), num('radius', 'Radius', 40, 2, 160, 1, 'px')] },
  { id: 'vignette', name: 'Vignette', group: 'Light', about: 'Darkens the edges to pull the eye to the centre.', params: [num('amount', 'Amount', 0.5, -1, 1), num('size', 'Size', 0.6, 0, 1), num('softness', 'Softness', 0.5, 0.01, 1)] },
  { id: 'light-leak', name: 'Light leak', group: 'Light', about: 'Drifting warm flare, like film exposed to light.', params: [num('amount', 'Amount', 0.6, 0, 1.5), num('hue', 'Hue', 24, 0, 360, 1, '°'), num('speed', 'Speed', 0.4, 0, 3)] },
  { id: 'flash', name: 'Flash pulse', group: 'Light', about: 'Rhythmic white flashes. Keep it slow: fast strobing is unsafe for some viewers.', params: [num('amount', 'Amount', 0.6, 0, 1), num('period', 'Every', 0.5, 0.34, 4, 0.01, 's')] },

  { id: 'snow', name: 'Snow', group: 'Atmosphere', about: 'Snow falls through the picture, near and far.', params: [num('amount', 'Amount', 0.55, 0, 1), num('size', 'Flakes', 1, 0.3, 3, 0.01, 'x'), num('speed', 'Speed', 1, 0, 3, 0.01, 'x'), num('wind', 'Wind', 0.2, -1.5, 1.5), color('color', 'Colour', '#ffffff')] },
  { id: 'rain', name: 'Rain', group: 'Atmosphere', about: 'Rain falls through the picture, and takes a little light out of it.', params: [num('amount', 'Amount', 0.55, 0, 1), num('speed', 'Speed', 1, 0.2, 2, 0.01, 'x'), num('angle', 'Slant', 8, -45, 45, 1, '°')] },
  { id: 'mist', name: 'Mist', group: 'Atmosphere', about: 'Drifting fog, on the ground or over the whole picture.', params: [num('amount', 'Amount', 0.6, 0, 1), num('height', 'How high', 0.65, 0.05, 1), num('speed', 'Speed', 1, 0, 4, 0.01, 'x'), color('color', 'Colour', '#eef1f5')] },
  {
    id: 'confetti', name: 'Confetti', group: 'Atmosphere', about: 'Tumbling paper, for a sale, a win or a birthday.',
    params: [
      num('amount', 'Amount', 0.5, 0, 1), num('size', 'Pieces', 1, 0.4, 3, 0.01, 'x'), num('speed', 'Speed', 1, 0, 3, 0.01, 'x'),
      { key: 'colors', label: 'Colours', type: 'select', default: 'party', options: [{ value: 'party', label: 'All sorts' }, { value: 'gold', label: 'Gold' }, { value: 'own', label: 'One colour' }] },
      color('color', 'That one', '#ff4d6d'),
    ],
  },
  { id: 'sparkle', name: 'Sparkle', group: 'Atmosphere', about: 'Little stars light up all over the picture: jewellery, gifts, clean things.', params: [num('amount', 'Amount', 0.4, 0, 1), num('size', 'Stars', 1, 0.3, 3, 0.01, 'x'), num('speed', 'Speed', 1, 0, 4, 0.01, 'x'), color('color', 'Colour', '#ffe9b0')] },
  { id: 'lights', name: 'Soft lights', group: 'Atmosphere', about: 'Fairy lights far out of focus, also called bokeh. Warm, festive, evening.', params: [num('amount', 'Amount', 0.5, 0, 1), num('size', 'Size', 1, 0.4, 2.5, 0.01, 'x'), num('speed', 'Speed', 1, 0, 4, 0.01, 'x'), color('color', 'Colour', '#ffb45c')] },
  { id: 'embers', name: 'Embers', group: 'Atmosphere', about: 'Glowing sparks rise as from a fire.', params: [num('amount', 'Amount', 0.5, 0, 1), num('size', 'Sparks', 1, 0.4, 3, 0.01, 'x'), num('speed', 'Speed', 1, 0, 3, 0.01, 'x'), color('color', 'Colour', '#ff7a1f')] },
  { id: 'dust', name: 'Dust in the light', group: 'Atmosphere', about: 'Tiny motes drift and catch the light. Makes stills and AI shots feel filmed.', params: [num('amount', 'Amount', 0.5, 0, 1), num('size', 'Size', 1, 0.4, 3, 0.01, 'x'), num('speed', 'Speed', 1, 0, 4, 0.01, 'x'), color('color', 'Colour', '#fff1d6')] },

  { id: 'mono', name: 'Black & white', group: 'Stylise', about: 'Removes colour with a filmic mix; reads as "before" or as memory.', params: [num('amount', 'Amount', 1, 0, 1)] },
  { id: 'duotone', name: 'Duotone', group: 'Stylise', about: 'Maps shadows and highlights to two brand colours.', params: [color('dark', 'Shadows', '#14103a'), color('light', 'Highlights', '#d7f64a'), num('amount', 'Amount', 1, 0, 1)] },
  { id: 'posterize', name: 'Posterise', group: 'Stylise', about: 'Reduces to flat bands of colour.', params: [num('levels', 'Levels', 5, 2, 24, 1)] },
  { id: 'halftone', name: 'Halftone', group: 'Stylise', about: 'Printed-dot comic look.', params: [num('size', 'Dot size', 10, 3, 60, 1, 'px'), num('amount', 'Amount', 1, 0, 1)] },
  { id: 'invert', name: 'Invert', group: 'Stylise', about: 'Negative image; a one-beat pattern interrupt.', params: [num('amount', 'Amount', 1, 0, 1)] },
  { id: 'pixelate', name: 'Pixelate', group: 'Stylise', about: 'Mosaic blocks for censoring or reveals.', params: [num('size', 'Block size', 24, 2, 200, 1, 'px')] },

  { id: 'rgb-split', name: 'RGB split', group: 'Distort', about: 'Separates colour channels sideways.', params: [num('amount', 'Offset', 8, 0, 80, 1, 'px'), num('angle', 'Angle', 0, -180, 180, 1, '°')] },
  { id: 'glitch', name: 'Glitch', group: 'Distort', about: 'Digital tearing in bursts.', params: [num('amount', 'Amount', 0.5, 0, 1), num('speed', 'Speed', 1, 0.1, 4)] },
  { id: 'wave', name: 'Wave', group: 'Distort', about: 'Rippling distortion; heat, water, dream.', params: [num('amount', 'Height', 12, 0, 120, 1, 'px'), num('length', 'Wavelength', 220, 20, 1000, 1, 'px'), num('speed', 'Speed', 1, 0, 6)] },
  { id: 'bulge', name: 'Lens bulge', group: 'Distort', about: 'Fisheye when positive, pinch when negative.', params: [num('amount', 'Amount', 0.35, -1, 1), num('x', 'Centre X', 0.5, 0, 1), num('y', 'Centre Y', 0.5, 0, 1)] },
  { id: 'mirror', name: 'Mirror', group: 'Distort', about: 'Reflects one half onto the other.', params: [{ key: 'axis', label: 'Axis', type: 'select', default: 'x', options: [{ value: 'x', label: 'Left to right' }, { value: 'y', label: 'Top to bottom' }] }] },
  { id: 'kaleidoscope', name: 'Kaleidoscope', group: 'Distort', about: 'Radial repeats.', params: [num('segments', 'Segments', 6, 2, 24, 1), num('angle', 'Rotation', 0, -180, 180, 1, '°')] },

  { id: 'grain', name: 'Film grain', group: 'Retro', about: 'Organic noise. A little also hides banding and AI smoothness.', params: [num('amount', 'Amount', 0.25, 0, 1), num('size', 'Size', 1.5, 0.5, 6, 0.1)] },
  { id: 'vhs', name: 'VHS', group: 'Retro', about: 'Colour bleed, scan lines and tape wobble.', params: [num('amount', 'Amount', 0.6, 0, 1)] },
  { id: 'old-film', name: 'Old film', group: 'Retro', about: 'Flicker, dust, scratches and gate weave.', params: [num('amount', 'Amount', 0.6, 0, 1)] },

  { id: 'shake', name: 'Camera shake', group: 'Camera', about: 'Impact or handheld energy.', params: [num('amount', 'Amount', 10, 0, 100, 1, 'px'), num('speed', 'Speed', 8, 0.5, 30, 0.5)] },
  { id: 'handheld', name: 'Handheld drift', group: 'Camera', about: 'Slow natural sway so stills and AI shots do not feel locked off.', params: [num('amount', 'Amount', 8, 0, 60, 1, 'px')] },

  { id: 'letterbox', name: 'Cinema bars', group: 'Frame', about: 'Black bars top and bottom.', params: [num('size', 'Bar height', 0.1, 0, 0.45, 0.005)] },
  { id: 'rounded', name: 'Rounded frame', group: 'Frame', about: 'Insets the picture on a colour with rounded corners.', params: [num('inset', 'Inset', 40, 0, 200, 1, 'px'), num('radius', 'Corners', 48, 0, 300, 1, 'px'), color('color', 'Frame', '#101010')] },
];

export const effectDef = (id: string): EffectDef | undefined => EFFECTS.find((e) => e.id === id);

/** Snow and the like are in the air of a whole scene, not on one shot of it: they run by the clock of the timeline, so a cut does not make them jump. */
export const AIRY: ReadonlySet<string> = new Set(EFFECTS.filter((e) => e.group === 'Atmosphere').map((e) => e.id));

/** Effects that work on one place of the picture, which can follow something in it. */
export const PLACED: ReadonlySet<string> = new Set(EFFECTS.filter((e) => e.params.some((p) => p.key === 'turn')).map((e) => e.id));
/** How far the softest edge of such a place reaches out of it, as a share of its shorter side. What is hidden needs a tight one. */
export const SOFT_EDGE: Record<string, number> = { spot: 0.35, 'local-color': 1 };

export function defaultParams(id: string): Record<string, number | string | boolean> {
  return Object.fromEntries((effectDef(id)?.params ?? []).map((p) => [p.key, p.default]));
}

/** Clamps numbers and drops unknown keys, so neither a slider nor a model can push a shader outside its range. */
export function sanitizeParams(id: string, input: Record<string, unknown>): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const p of effectDef(id)?.params ?? []) {
    const value = input[p.key];
    if (value === undefined) continue;
    if (p.type === 'number') {
      const n = Number(value);
      if (Number.isFinite(n)) out[p.key] = Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, n));
    } else if (p.type === 'toggle') out[p.key] = Boolean(value);
    else if (p.type === 'select') {
      if (p.options?.some((o) => o.value === value)) out[p.key] = String(value);
    } else if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(String(value))) out[p.key] = String(value);
  }
  return out;
}
