/** The shader that puts one picture on a target: sampling, crop, corners, stroke, mask, wipe and opacity in one draw. */
import { outlineOf, type Box, type Mask } from '@cutroom/core';
import { GRADE_GLSL } from './grade';
import type { Gpu, Rect, Shader, Target, Uniforms } from './gpu';
import { KEY_GLSL } from './key';
import type { Sides } from './space';
import type { PictureTexture } from './textures';

export type Affine = readonly [x: number, y: number, offset: number];

/**
 * A picture and where it lies. "Own space" has its origin at the middle of the clip's box, is measured in canvas pixels
 * and turns with the clip; the draw places it on the canvas.
 */
export interface Subject {
  texture: PictureTexture;
  /** From own space to texture coordinates. */
  u: Affine;
  v: Affine;
  /** What the picture covers in own space, after cropping. */
  content: Rect;
  /** The clip's box after cropping: the frame that effects, masks and corners relate to. */
  box: Rect;
  /** The shape is in the picture's alpha, not in its box: text, shapes, cut-out products. */
  cutout: boolean;
  /** A progress bar: right of this place, in own space, the picture is only hinted at. */
  filledTo?: number;
}

const PICTURE = `
uniform sampler2D uTex;
uniform vec3 uU, uV;
uniform vec2 uTexSize;
uniform float uTaps, uSpread, uLod;
uniform float uPixel;
uniform vec4 uBox, uCut;
uniform float uRadius, uOpacity;
uniform vec4 uStroke;
uniform float uStrokeWidth;
uniform float uMask, uMaskRadius, uFeather;
uniform bool uInvert, uOutlineMask;
uniform vec4 uMaskBox;
uniform vec2 uMaskTurn, uWipe, uFilled;

vec2 mirrored(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }
vec2 uvAt(vec2 p) { return mirrored(vec2(dot(uU, vec3(p, 1.0)), dot(uV, vec3(p, 1.0)))); }

// Catmull-Rom in five bilinear reads. Enlarged footage keeps its bite where plain bilinear turns soft.
vec4 enlarge(vec2 uv) {
  vec2 at = uv * uTexSize;
  vec2 mid = floor(at - 0.5) + 0.5;
  vec2 f = at - mid;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 p0 = (mid - 1.0) / uTexSize;
  vec2 p1 = (mid + w2 / w12) / uTexSize;
  vec2 p3 = (mid + 2.0) / uTexSize;
  vec4 sum = textureLod(uTex, p1, 0.0) * w12.x * w12.y
    + textureLod(uTex, vec2(p1.x, p0.y), 0.0) * w12.x * w0.y + textureLod(uTex, vec2(p1.x, p3.y), 0.0) * w12.x * w3.y
    + textureLod(uTex, vec2(p0.x, p1.y), 0.0) * w0.x * w12.y + textureLod(uTex, vec2(p3.x, p1.y), 0.0) * w3.x * w12.y;
  sum /= w12.x * w12.y + w12.x * (w0.y + w3.y) + w12.y * (w0.x + w3.x);
  sum.a = clamp(sum.a, 0.0, 1.0);
  return vec4(clamp(sum.rgb, 0.0, sum.a), sum.a);
}

// Averages the whole footprint of an output pixel, so a picture shown small does not shimmer.
vec4 reduce(vec2 p) {
  vec4 sum = vec4(0.0);
  for (float y = 0.5; y < uTaps; y++) {
    for (float x = 0.5; x < uTaps; x++) sum += textureLod(uTex, uvAt(p + (vec2(x, y) / uTaps - 0.5) * uSpread), uLod);
  }
  return sum / (uTaps * uTaps);
}

vec4 picture(vec2 p) {
  if (uTaps < 0.5) return textureLod(uTex, uvAt(p), 0.0);
  return uTaps < 1.5 ? enlarge(uvAt(p)) : reduce(p);
}

float roundBox(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

#ifdef DRAWN
// Corners of the outline, two in each, in pixels from the middle of the mask.
uniform vec4 uOutline[64];
uniform int uCorners;
vec2 corner(int i) { vec4 two = uOutline[i >> 1]; return (i & 1) == 0 ? two.xy : two.zw; }
// The nearest of its lines says how far away the outline is, and how often it is crossed on the way out whether that is inside.
float drawnDistance(vec2 p) {
  float nearest = 1e12, side = 1.0;
  vec2 b = corner(uCorners - 1);
  for (int i = 0; i < uCorners; i++) {
    vec2 a = corner(i), line = b - a, w = p - a;
    vec2 d = w - line * clamp(dot(w, line) / max(dot(line, line), 1e-6), 0.0, 1.0);
    nearest = min(nearest, dot(d, d));
    bvec3 k = bvec3(p.y >= a.y, p.y < b.y, line.x * w.y > line.y * w.x);
    if (all(k) || all(not(k))) side = -side;
    b = a;
  }
  return side * sqrt(nearest);
}
#endif

float maskDistance(vec2 p) {
  p -= uMaskBox.xy;
  p = vec2(p.x * uMaskTurn.x + p.y * uMaskTurn.y, p.y * uMaskTurn.x - p.x * uMaskTurn.y);
#ifdef DRAWN
  return drawnDistance(p);
#endif
  if (uMask < 1.5) return roundBox(p, uMaskBox.zw, uMaskRadius);
  if (uMask > 2.5) return p.y;
  vec2 q = p / uMaskBox.zw;
  float k = length(q);
  return k < 1e-4 ? -min(uMaskBox.z, uMaskBox.w) : (k - 1.0) * k / length(q / uMaskBox.zw);
}

float inside(float distance) { return clamp(0.5 - distance / uPixel, 0.0, 1.0); }
`;

const MAIN = `
void main() {
  vec4 c = picture(vAt);
#ifdef KEY
  c = keyed(c, vAt);
#endif
#ifdef GRADE
  c.rgb = grade(c.rgb / max(c.a, 1e-4)) * c.a;
#endif
  vec2 p = vAt - uBox.xy;
  float edge;
  float cover = 1.0;
  if (uRadius > 0.0) {
    edge = roundBox(p, uBox.zw, uRadius);
    cover = inside(edge);
  } else {
    // Hidden edges are not cut: a sliver of the canvas could show through where they meet its border.
    vec4 depth = vec4(p + uBox.zw, uBox.zw - p);
    vec4 k = mix(vec4(1.0), clamp(depth / uPixel + 0.5, 0.0, 1.0), uCut);
    cover = k.x * k.y * k.z * k.w;
    edge = -min(min(depth.x, depth.y), min(depth.z, depth.w));
  }
  float hold = 1.0;
  if (uMask > 0.5) {
    float d = maskDistance(vAt);
    hold = 1.0 - smoothstep(-0.5, 0.5, d / max(uFeather, uPixel));
    if (uInvert) hold = 1.0 - hold;
    if (uOutlineMask) edge = max(edge, d);
  }
  if (uStrokeWidth > 0.0) {
    float ring = 1.0 - inside(edge + uStrokeWidth);
    vec4 ink = vec4(uStroke.rgb * uStroke.a, uStroke.a) * ring;
    c = ink + c * (1.0 - ink.a);
  }
  float shown = clamp((uWipe.x - vAt.x) / uWipe.y + 0.5, 0.0, 1.0) * mix(uFilled.y, 1.0, inside(vAt.x - uFilled.x));
  outColor = dithered(c * (cover * hold * shown * uOpacity));
}`;

const VARIANTS = [false, true].map((key) =>
  [false, true].map((grade) =>
    [false, true].map((drawn): Shader => ({
      name: `layer${key ? ' with key' : ''}${grade ? ' with grade' : ''}${drawn ? ' with a drawn mask' : ''}`,
      source: `${key ? '#define KEY\n' : ''}${grade ? '#define GRADE\n' : ''}${drawn ? '#define DRAWN\n' : ''}${PICTURE}${key ? KEY_GLSL : ''}${grade ? GRADE_GLSL : ''}${MAIN}`,
    })),
  ),
);

/** Colour work done while the picture is read. Null parts cost nothing. */
export interface Look {
  key: Uniforms | null;
  grade: Uniforms | null;
}

export const PLAIN: Look = { key: null, grade: null };

export interface Frame {
  /** The rectangle that is cut, rounded and stroked, in own space. */
  box: Rect;
  /** Canvas pixels. */
  radius: number;
  strokeWidth: number;
  stroke: readonly [number, number, number, number];
  mask: Mask | null;
  /** 0..1 of the clip shown, left to right. */
  wipe: number;
  /** Sides to cut the picture off at. On the others it is mirrored and runs on. */
  cut: Sides;
}

export const NO_FRAME: Omit<Frame, 'box'> = { radius: 0, strokeWidth: 0, stroke: [0, 0, 0, 0], mask: null, wipe: 1, cut: [0, 0, 0, 0] };

const SHAPES: Record<Mask['shape'], number> = { none: 0, rect: 1, ellipse: 2, linear: 3, path: 4 };

function frameUniforms({ box, content, filledTo }: Subject, frame: Frame, pixel: number): Uniforms {
  const { mask } = frame;
  const half = { x: frame.box.width / 2, y: frame.box.height / 2 };
  const out: Record<string, Uniforms[string]> = {
    uBox: [frame.box.x + half.x, frame.box.y + half.y, half.x, half.y],
    uCut: frame.cut,
    uRadius: Math.min(frame.radius, half.x, half.y),
    uStroke: frame.stroke,
    uStrokeWidth: frame.strokeWidth,
    uWipe: [1e9, 1],
    uFilled: filledTo === undefined ? [1e9, 1] : [filledTo, 0.28],
  };
  if (frame.wipe < 1) {
    const soft = Math.max(pixel, content.width * 0.03);
    out.uWipe = [content.x - soft / 2 + frame.wipe * (content.width + soft), soft];
  }
  if (mask && mask.shape !== 'none') {
    const angle = (mask.rotation * Math.PI) / 180;
    const size = [Math.max(0.5, (mask.width * box.width) / 2), Math.max(0.5, (mask.height * box.height) / 2)] as const;
    const reach = mask.shape === 'linear' ? Math.abs(Math.cos(angle)) * box.height + Math.abs(Math.sin(angle)) * box.width : Math.min(...size);
    Object.assign(out, {
      uMask: SHAPES[mask.shape],
      uMaskBox: [box.x + mask.x * box.width, box.y + mask.y * box.height, ...size],
      uMaskTurn: [Math.cos(angle), Math.sin(angle)],
      uMaskRadius: mask.radius * Math.min(...size),
      uFeather: mask.feather * reach,
      uInvert: mask.invert,
      uOutlineMask: !mask.invert && mask.shape !== 'linear',
    });
    if (mask.shape === 'path') {
      // In pixels, as it was drawn: how a curve bends depends on how far its points are apart.
      const outline = outlineOf((mask.path ?? []).map((p) => ({ ...p, x: p.x * 2 * size[0], y: p.y * 2 * size[1] })));
      Object.assign(out, { uCorners: outline.length, uOutline: outline.flat() });
    }
  }
  return out;
}

/** Where in the texture the middle of the target's first pixel falls, as a distance to the nearest texel centre. */
function offCentre(subject: Subject, x: number, y: number): number {
  const { texture, u, v } = subject;
  const off = (at: number) => Math.abs(at - Math.floor(at) - 0.5);
  return Math.max(off((u[0] * x + u[1] * y + u[2]) * texture.width), off((v[0] * x + v[1] * y + v[2]) * texture.height));
}

/** How to read the texture when `pixel` canvas pixels become one target pixel. */
function sampling(subject: Subject, pixel: number, first: readonly [number, number] | null, minify: (texture: PictureTexture) => void): Uniforms {
  const { texture, u, v } = subject;
  const across = Math.hypot(u[0] * texture.width, v[0] * texture.height) * pixel;
  const down = Math.hypot(u[1] * texture.width, v[1] * texture.height) * pixel;
  const shrink = Math.max(across, down);
  // One pixel of the picture or of the target, whichever is larger.
  const uKeyStep = pixel * Math.max(1, 1 / shrink);
  if (shrink <= 1.001) {
    const exact = first && Math.abs(across - 1) < 1e-3 && Math.abs(down - 1) < 1e-3 && offCentre(subject, ...first) < 0.01;
    return { uTaps: exact ? 0 : 1, uKeyStep };
  }
  const taps = Math.min(4, Math.ceil(shrink));
  if (shrink > 6) minify(texture);
  return { uKeyStep, uTaps: taps, uSpread: pixel * Math.sqrt(1 - 1 / (shrink * shrink)), uLod: texture.mips ? Math.max(0, Math.log2(shrink / taps)) : 0 };
}

export interface LayerDraw {
  /** Part of own space to cover. */
  rect: Rect;
  /** Position and turn on the target; omit when the target holds `rect` itself, unturned. */
  box?: Box;
  /** Canvas pixels per target pixel. */
  pixel?: number;
  opacity?: number;
  blend?: 'replace' | 'over';
}

export function drawLayer(gpu: Gpu, target: Target, subject: Subject, frame: Frame, look: Look, draw: LayerDraw, minify: (texture: PictureTexture) => void): void {
  const { rect, box, pixel = 1, opacity = 1, blend = 'over' } = draw;
  const angle = ((box?.rotation ?? 0) * Math.PI) / 180;
  const first = !box ? ([rect.x + pixel / 2, rect.y + pixel / 2] as const) : box.rotation === 0 ? ([0.5 - box.cx, 0.5 - box.cy] as const) : null;
  gpu.draw(
    VARIANTS[look.key ? 1 : 0]![look.grade ? 1 : 0]![frame.mask?.shape === 'path' ? 1 : 0]!,
    target,
    {
      uTex: subject.texture, uU: subject.u, uV: subject.v, uTexSize: [subject.texture.width, subject.texture.height],
      uPixel: pixel, uOpacity: opacity,
      ...sampling(subject, pixel, first, minify),
      ...frameUniforms(subject, frame, pixel),
      ...look.key, ...look.grade,
    },
    { rect, place: box ? [box.cx, box.cy, Math.cos(angle), Math.sin(angle)] : [-rect.x / pixel, -rect.y / pixel, 1 / pixel, 0], blend },
  );
}
