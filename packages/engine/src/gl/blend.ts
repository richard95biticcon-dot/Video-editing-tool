/** Blend modes that need to see what is underneath, using the formulas of the W3C compositing specification. */
import type { BlendMode } from '@cutroom/core';
import type { Gpu, Layer2D, Shader, Texture } from './gpu';

const MODES: BlendMode[] = [
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light',
  'difference', 'exclusion', 'add', 'subtract', 'hue', 'saturation', 'color', 'luminosity',
];

const BLEND_GLSL = `
uniform int uMode;
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
float sat(vec3 c) { return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); }
vec3 withLum(vec3 c, float l) {
  c += l - lum(c);
  float n = min(c.r, min(c.g, c.b)), x = max(c.r, max(c.g, c.b));
  if (n < 0.0) c = l + (c - l) * l / max(l - n, 1e-6);
  if (x > 1.0) c = l + (c - l) * (1.0 - l) / max(x - l, 1e-6);
  return c;
}
vec3 withSat(vec3 c, float s) {
  float n = min(c.r, min(c.g, c.b)), x = max(c.r, max(c.g, c.b));
  return x > n ? (c - n) * s / (x - n) : vec3(0.0);
}
float dodge(float b, float s) { return b <= 0.0 ? 0.0 : s >= 1.0 ? 1.0 : min(1.0, b / (1.0 - s)); }
float burn(float b, float s) { return b >= 1.0 ? 1.0 : s <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b) / s); }
float soft(float b, float s) {
  if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}
vec3 hard(vec3 b, vec3 s) { return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, s)); }

// b: what is underneath, s: the layer.
vec3 mixColors(vec3 b, vec3 s) {
  switch (uMode) {
    case 1: return b * s;
    case 2: return b + s - b * s;
    case 3: return hard(s, b);
    case 4: return min(b, s);
    case 5: return max(b, s);
    case 6: return vec3(dodge(b.r, s.r), dodge(b.g, s.g), dodge(b.b, s.b));
    case 7: return vec3(burn(b.r, s.r), burn(b.g, s.g), burn(b.b, s.b));
    case 8: return hard(b, s);
    case 9: return vec3(soft(b.r, s.r), soft(b.g, s.g), soft(b.b, s.b));
    case 10: return abs(b - s);
    case 11: return b + s - 2.0 * b * s;
    case 12: return min(vec3(1.0), b + s);
    case 13: return max(vec3(0.0), b - s);
    case 14: return withLum(withSat(s, sat(b)), lum(b));
    case 15: return withLum(withSat(b, sat(s)), lum(b));
    case 16: return withLum(s, lum(b));
    case 17: return withLum(b, lum(s));
    default: return s;
  }
}
vec4 blended(vec4 below, vec4 layer) {
  vec3 b = clamp(below.rgb / max(below.a, 1e-4), 0.0, 1.0);
  vec3 s = clamp(layer.rgb / max(layer.a, 1e-4), 0.0, 1.0);
  vec3 c = mix(s, mixColors(b, s), below.a);
  return vec4(c * layer.a + below.rgb * (1.0 - layer.a), layer.a + below.a * (1.0 - layer.a));
}
`;

const BLEND: Shader = {
  name: 'blend',
  source: `
uniform sampler2D uBelow, uTex;
uniform float uOpacity;
${BLEND_GLSL}
void main() {
  ivec2 p = ivec2(vPos);
  outColor = dithered(blended(texelFetch(uBelow, p, 0), texelFetch(uTex, p, 0) * uOpacity));
}`,
};

/** Fades from what is underneath to a reworked version of it. Laying it over instead would thicken see-through parts. */
const REPLACE: Shader = {
  name: 'replace',
  source: `
uniform sampler2D uBelow, uTex, uCover;
uniform float uOpacity;
${BLEND_GLSL}
void main() {
  ivec2 p = ivec2(vPos);
  vec4 below = texelFetch(uBelow, p, 0), layer = texelFetch(uTex, p, 0);
  if (uMode > 0) layer = vec4(mixColors(clamp(below.rgb / max(below.a, 1e-4), 0.0, 1.0), clamp(layer.rgb / max(layer.a, 1e-4), 0.0, 1.0)), 1.0) * layer.a;
  outColor = dithered(mix(below, layer, texelFetch(uCover, p, 0).a * uOpacity));
}`,
};

export const needsBelow = (mode: BlendMode): boolean => MODES.indexOf(mode) > 0;

/** Both pictures are the size of the canvas. Returns a new target. */
export const blendOver = (gpu: Gpu, below: Texture, layer: Texture, mode: BlendMode, opacity: number): Layer2D =>
  gpu.pass(BLEND, below, { uBelow: below, uTex: layer, uMode: Math.max(0, MODES.indexOf(mode)), uOpacity: opacity });

/** `cover` says in its alpha where the reworked picture applies. */
export const replaceBelow = (gpu: Gpu, below: Texture, layer: Texture, cover: Texture, mode: BlendMode, opacity: number): Layer2D =>
  gpu.pass(REPLACE, below, { uBelow: below, uTex: layer, uCover: cover, uMode: Math.max(0, MODES.indexOf(mode)), uOpacity: opacity });
