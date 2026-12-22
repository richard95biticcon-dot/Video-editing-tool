/** Green-screen keying: finds the backdrop by its hue, not its brightness, so shadows on the screen disappear with it. */
import type { ChromaKey } from '@cutroom/core';
import { parseColor } from './color';
import type { UniformValue } from './gpu';

export const KEY_GLSL = `
uniform vec3 uKey;
uniform vec2 uKeyRange;
uniform float uSpill, uKeyByHue, uKeyStep;

vec2 chroma(vec3 c) { return vec2(dot(c, vec3(-0.1146, -0.3854, 0.5)), dot(c, vec3(0.5, -0.4542, -0.0458))); }
float lightness(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// How much of the key colour is in a colour. 0 for greys and for every hue that is far enough from the backdrop's.
float amountOfKey(vec3 c) {
  vec2 key = chroma(uKey);
  vec2 axis = key / max(length(key), 1e-4);
  vec2 uv = chroma(c);
  return max(0.0, dot(uv, axis) - abs(uv.x * axis.y - uv.y * axis.x) * 0.75);
}

// The same as a share: 1 on the backdrop. Colour differences shrink along with the light, so this is relative to brightness.
float shareOfKey(vec3 c) {
  if (uKeyByHue < 0.5) return 1.0 - distance(c, uKey) / 1.2;
  return amountOfKey(c) / (lightness(c) + 0.12) / (amountOfKey(uKey) / (lightness(uKey) + 0.12));
}

vec4 keyed(vec4 c, vec2 p) {
  vec3 rgb = c.rgb / max(c.a, 1e-4);
  float own = shareOfKey(rgb), darkest = lightness(rgb);
  // Video stores colour at half size, so one pixel's hue is unreliable: let its neighbours have a say, but not so much that
  // single hairs dissolve. A pixel that is plainly backdrop needs no second opinion.
  vec4 near = c * 4.0;
  for (int i = 0; i < 4; i++) {
    vec4 n = textureLod(uTex, uvAt(p + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uKeyStep), uLod);
    near += n;
    darkest = min(darkest, lightness(n.rgb / max(n.a, 1e-4)));
  }
  float share = mix(shareOfKey(near.rgb / max(near.a, 1e-4)), own, smoothstep(0.5, 0.9, own));
  float hold = 1.0 - clamp((share - uKeyRange.x) / (uKeyRange.y - uKeyRange.x), 0.0, 1.0);

  // The backdrop as it is lit right here, if any of it is in reach.
  vec3 screen = uKey * 0.01;
  float found = 0.01;
  for (int i = 0; i < 8; i++) {
    float a = (float(i) + 0.5) * 0.785398;
    vec4 n = textureLod(uTex, uvAt(p + vec2(cos(a), sin(a)) * 2.6 * uKeyStep), uLod);
    vec3 colour = n.rgb / max(n.a, 1e-4);
    float w = smoothstep(0.6, 0.95, shareOfKey(colour)) * n.a;
    screen += colour * w;
    found += w;
    darkest = min(darkest, lightness(colour));
  }
  screen /= found;
  float border = min(1.0, found);

  // Pixels on the border are a mix of subject and backdrop. Take the backdrop's light out of them, but leave them no
  // darker than the subject beside them: where only the colour has bled, their brightness was right to begin with.
  float mixed = clamp(own, 0.0, 0.9) * max(border, 1.0 - hold);
  rgb = (rgb - screen * mixed) / (1.0 - mixed);
  rgb = clamp(rgb + max(0.0, darkest - lightness(rgb)), 0.0, 1.0);
  if (uKeyByHue > 0.5) {
    // What is left of its colour is light bouncing onto the subject. Next to the backdrop all of it goes.
    vec2 axis = normalize(chroma(uKey)), uv = chroma(rgb);
    uv -= axis * mix(amountOfKey(rgb) * uSpill, max(0.0, dot(uv, axis)), border);
    float y = lightness(rgb), r = y + 1.5748 * uv.y, b = y + 1.8556 * uv.x;
    rgb = clamp(vec3(r, (y - 0.2126 * r - 0.0722 * b) / 0.7152, b), 0.0, 1.0);
  }
  return vec4(rgb, 1.0) * c.a * hold;
}
`;

export function keyUniforms(key: ChromaKey): Record<string, UniformValue> {
  const [r, g, b] = parseColor(key.color);
  // A grey, white or black backdrop has no hue to go by; that is keyed by plain distance.
  const byHue = Math.hypot(-0.1146 * r - 0.3854 * g + 0.5 * b, 0.5 * r - 0.4542 * g - 0.0458 * b) > 0.08;
  // Everything holding more than `far` of the key colour is backdrop, less than `near` is subject.
  const far = 1 - key.similarity * (byHue ? 0.95 : 0.6);
  const near = far * (1 - Math.min(1, Math.max(0.05, 2 * Math.sqrt(key.smoothness))) * (byHue ? 1 : 0.4));
  return { uKey: [r, g, b], uKeyRange: [near, far], uSpill: key.spill, uKeyByHue: byHue ? 1 : 0 };
}
