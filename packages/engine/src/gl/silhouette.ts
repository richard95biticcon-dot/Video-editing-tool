/** Things drawn around the shape of a picture: an outline that follows a cut-out, and the shadow it casts. */
import { blurSmall, halvings, SMOOTH_GLSL } from './blur';
import type { Rgba } from './color';
import type { Gpu, Layer2D, Shader, Target, Texture } from './gpu';

const EDGES: Shader = {
  name: 'edges',
  source: `
uniform sampler2D uTex;
uniform float uRange;
float solid(ivec2 p) { return texelFetch(uTex, clamp(p, ivec2(0), textureSize(uTex, 0) - 1), 0).a; }
void main() {
  ivec2 p = ivec2(vPos);
  float a = solid(p);
  // A half-covered pixel says how far away the true edge is; the slope around it says in which direction.
  vec2 slope = vec2(
    solid(p + ivec2(1, 0)) * 2.0 + solid(p + ivec2(1, 1)) + solid(p + ivec2(1, -1)) - solid(p - ivec2(1, 0)) * 2.0 - solid(p - ivec2(1, 1)) - solid(p - ivec2(1, -1)),
    solid(p + ivec2(0, 1)) * 2.0 + solid(p + ivec2(1, 1)) + solid(p + ivec2(-1, 1)) - solid(p - ivec2(0, 1)) * 2.0 - solid(p - ivec2(1, 1)) - solid(p - ivec2(-1, 1)));
  vec2 to = a > 0.98 ? vec2(0.0) : slope / max(length(slope), 1e-4) * (0.5 - a);
  // Specks and haze that a cut-out leaves behind are hardly seen, until a line goes around every one of them. An edge has something solid beside it.
  float most = a;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) most = max(most, solid(p + ivec2(x, y)));
  outColor = a > 0.02 && most > 0.35 ? vec4(to / uRange * 0.5 + 0.5, 0.0, 1.0) : vec4(0.0);
}`,
};

/** Each pass asks neighbours half as far away as the last where their nearest edge is. */
const SPREAD: Shader = {
  name: 'spread edges',
  source: `
uniform sampler2D uTex;
uniform float uRange;
uniform int uStep;
void main() {
  ivec2 size = textureSize(uTex, 0);
  vec2 best = vec2(0.0);
  float least = 1e9;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      ivec2 by = ivec2(x, y) * uStep, p = ivec2(vPos) + by;
      if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size))) continue;
      vec4 c = texelFetch(uTex, p, 0);
      if (c.a < 0.5) continue;
      vec2 to = (c.xy - 0.5) * 2.0 * uRange + vec2(by);
      float d = dot(to, to);
      if (d < least) { least = d; best = to; }
    }
  }
  outColor = length(best) < uRange && least < 1e8 ? vec4(best / uRange * 0.5 + 0.5, 0.0, 1.0) : vec4(0.0);
}`,
};

const OUTLINE: Shader = {
  name: 'outline',
  source: `
uniform sampler2D uTex, uEdges;
uniform float uRange, uWidth;
uniform vec4 uInk;
void main() {
  ivec2 p = ivec2(vPos);
  vec4 c = texelFetch(uTex, p, 0), e = texelFetch(uEdges, p, 0);
  float d = length((e.xy - 0.5) * 2.0 * uRange);
  float ring = e.a > 0.5 ? clamp(uWidth - d + 0.5, 0.0, 1.0) * uInk.a : 0.0;
  outColor = dithered(c + vec4(uInk.rgb, 1.0) * ring * (1.0 - c.a));
}`,
};

/** The picture with a line of even width around its shape. `width` is in pixels of the picture. */
export function outlined(gpu: Gpu, source: Texture, width: number, ink: Rgba): Layer2D {
  const uRange = Math.ceil(width) + 3;
  let edges = gpu.pass(EDGES, source, { uTex: source, uRange });
  for (let step = 2 ** Math.ceil(Math.log2(uRange)); step >= 1; step /= 2) {
    const next = gpu.pass(SPREAD, source, { uTex: edges.texture, uRange, uStep: step });
    gpu.release(edges);
    edges = next;
  }
  const out = gpu.pass(OUTLINE, source, { uTex: source, uEdges: edges.texture, uRange, uWidth: width, uInk: ink });
  gpu.release(edges);
  return out;
}

const SHADOWED: Shader = {
  name: 'shadowed',
  source: `
uniform sampler2D uTex, uShade;
uniform vec2 uShadeSize, uShift;
uniform float uShrink, uOpacity;
uniform vec4 uInk;
${SMOOTH_GLSL}
void main() {
  vec4 c = texelFetch(uTex, ivec2(vAt), 0);
  float shade = clamp(smoothRead(uShade, (vAt - uShift) / uShrink, uShadeSize).a, 0.0, 1.0) * uInk.a;
  outColor = dithered((c + vec4(uInk.rgb, 1.0) * shade * (1.0 - c.a)) * uOpacity);
}`,
};

export interface Shade {
  color: Rgba;
  /** All in pixels of the picture. */
  blur: number;
  x: number;
  y: number;
}

/** Draws a picture with the shadow it casts, its top-left corner at a whole pixel of the target. */
export function drawWithShadow(gpu: Gpu, target: Target, source: Texture, shade: Shade, at: { x: number; y: number }, opacity: number, blend: 'over' | 'replace' = 'over'): void {
  const sigma = Math.max(0.3, shade.blur / 2);
  const steps = halvings(sigma, source.width, source.height);
  const soft = blurSmall(gpu, source, sigma, steps);
  gpu.draw(
    SHADOWED,
    target,
    { uTex: source, uShade: soft.texture, uShadeSize: [soft.width, soft.height], uShift: [shade.x, shade.y], uShrink: 2 ** steps, uInk: shade.color, uOpacity: opacity },
    { rect: { x: 0, y: 0, width: source.width, height: source.height }, place: [at.x, at.y, 1, 0], blend },
  );
  gpu.release(soft);
}
