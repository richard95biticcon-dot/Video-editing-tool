/**
 * Colour grading. Everything that treats red, green and blue separately is worked out once on the CPU and baked into a
 * small table; the shader looks colours up there and does the rest, which needs all three channels at once.
 */
import type { ColorGrade, CurvePoint, Wheel } from '@cutroom/core';
import type { Lut } from '../contract';
import type { Gpu, Texture, UniformValue } from './gpu';

const STEPS = 1024;
const MAX_BANDS = 8;

export const GRADE_GLSL = `
uniform sampler2D uTone;
uniform sampler3D uLut;
uniform float uLutSize, uLutMix, uSaturation, uVibrance;
uniform mat3 uHue;
uniform int uBands;
uniform vec4 uBand[${MAX_BANDS}];
uniform float uBandLevel[${MAX_BANDS}];

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float hueOf(vec3 c) {
  float high = max(c.r, max(c.g, c.b));
  float span = high - min(c.r, min(c.g, c.b));
  if (span < 1e-5) return 0.0;
  float h = high == c.r ? (c.g - c.b) / span : high == c.g ? 2.0 + (c.b - c.r) / span : 4.0 + (c.r - c.g) / span;
  return mod(h * 60.0, 360.0);
}

float hueGap(float a, float b) { return abs(mod(a - b + 540.0, 360.0) - 180.0); }

// Turns colours around the grey axis without changing how bright they look.
vec3 turnHue(vec3 c, float degrees) {
  float a = radians(degrees), s = sin(a), k = cos(a);
  float y = dot(c, LUMA);
  vec3 d = c - y;
  vec2 uv = vec2(d.b / 1.8556, d.r / 1.5748);
  uv = vec2(uv.x * k - uv.y * s, uv.x * s + uv.y * k);
  float b = y + uv.x * 1.8556, r = y + uv.y * 1.5748;
  return vec3(r, (y - r * LUMA.r - b * LUMA.b) / LUMA.g, b);
}

// Tetrahedral interpolation: greys stay grey, which plain trilinear filtering does not guarantee.
vec3 cube(vec3 c) {
  vec3 p = clamp(c, 0.0, 1.0) * (uLutSize - 1.0);
  vec3 base = min(floor(p), uLutSize - 2.0);
  vec3 f = p - base;
  ivec3 i = ivec3(base);
  vec3 low = texelFetch(uLut, i, 0).rgb, high = texelFetch(uLut, i + 1, 0).rgb;
  vec3 order = step(f.yzx, f.xyz);
  vec3 first = clamp(order * (1.0 - order.zxy), 0.0, 1.0);
  vec3 last = clamp((1.0 - order) * order.zxy, 0.0, 1.0);
  vec3 sorted = vec3(max(f.x, max(f.y, f.z)), 0.0, min(f.x, min(f.y, f.z)));
  sorted.y = f.x + f.y + f.z - sorted.x - sorted.z;
  if (dot(first, vec3(1.0)) < 0.5) first = vec3(1.0, 0.0, 0.0);
  if (dot(last, vec3(1.0)) < 0.5) last = vec3(0.0, 0.0, 1.0);
  vec3 a = texelFetch(uLut, i + ivec3(first), 0).rgb;
  vec3 b = texelFetch(uLut, i + 1 - ivec3(last), 0).rgb;
  return low * (1.0 - sorted.x) + a * (sorted.x - sorted.y) + b * (sorted.y - sorted.z) + high * sorted.z;
}

vec4 tone(float x) { return texture(uTone, vec2((clamp(x, 0.0, 1.0) * ${STEPS - 1}.0 + 0.5) / ${STEPS}.0, 0.5)); }

vec3 grade(vec3 c) {
  c = vec3(tone(c.r).r, tone(c.g).g, tone(c.b).b);
  // Tonal moves follow brightness. Half as a gain and half as an offset: a pure gain turns noise in the shadows into
  // colour, a pure offset washes them out.
  float y = dot(c, LUMA);
  float wanted = tone(y).a;
  c = mix(c + wanted - y, c * wanted / max(y, 0.004), 0.5);
  y = dot(c, LUMA);
  float vivid = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float skin = 0.4 + 0.6 * smoothstep(8.0, 38.0, hueGap(hueOf(c), 24.0));
  float boost = (1.0 + uSaturation) * (1.0 + uVibrance * (uVibrance > 0.0 ? (1.0 - smoothstep(0.0, 0.9, vivid)) * skin : 1.0));
  c = uHue * mix(vec3(y), c, max(boost, 0.0));
  if (uBands > 0) {
    float hue = hueOf(c);
    float colourful = smoothstep(0.02, 0.12, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)));
    float shift = 0.0, chroma = 1.0, level = 1.0;
    for (int i = 0; i < uBands; i++) {
      float w = (1.0 - smoothstep(uBand[i].y * 0.6, uBand[i].y * 1.15, hueGap(hue, uBand[i].x))) * colourful;
      shift += uBand[i].z * w;
      chroma *= 1.0 + uBand[i].w * w;
      level *= 1.0 + uBandLevel[i] * w * 0.7;
    }
    c = turnHue(c, shift);
    y = dot(c, LUMA);
    c = mix(vec3(y), c, max(chroma, 0.0)) * level;
  }
  c = clamp(c, 0.0, 1.0);
  if (uLutMix > 0.0) c = mix(c, cube(c), uLutMix);
  return c;
}
`;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * A smooth curve through control points that never overshoots them, so a gentle bend cannot clip or fold back.
 * The first and last points hold outside their range.
 */
export function curve(points: readonly CurvePoint[]): (x: number) => number {
  const p = [...points].sort((a, b) => a[0] - b[0]).filter((q, i, all) => !i || q[0] > all[i - 1]![0] + 1e-6);
  if (p.length < 2) return p.length ? () => p[0]![1] : (x) => x;
  const slope = p.slice(1).map((q, i) => (q[1] - p[i]![1]) / (q[0] - p[i]![0]));
  const tangent = p.map((_, i) => {
    const [before, after] = [slope[i - 1], slope[i]];
    if (before === undefined) return after!;
    if (after === undefined) return before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (x) => {
    if (x <= p[0]![0]) return p[0]![1];
    const last = p.length - 1;
    if (x >= p[last]![0]) return p[last]![1];
    let i = 0;
    while (x > p[i + 1]![0]) i++;
    const h = p[i + 1]![0] - p[i]![0];
    const t = (x - p[i]![0]) / h;
    const [t2, t3] = [t * t, t * t * t];
    return p[i]![1] * (2 * t3 - 3 * t2 + 1) + tangent[i]! * h * (t3 - 2 * t2 + t) + p[i + 1]![1] * (3 * t2 - 2 * t3) + tangent[i + 1]! * h * (t3 - t2);
  };
}

/** Multiplies without clipping: brighter tones bend into white instead of hitting it. */
function gainTone(x: number, gain: number): number {
  if (gain <= 1) return x * gain;
  const power = 1 + Math.min(2, 0.95 / (gain - 1));
  return (x * gain) / (1 + (gain - 1) * x ** power);
}

function contrastTone(x: number, amount: number): number {
  if (amount <= 0) return 0.5 + (x - 0.5) * (1 + amount * 0.6);
  const power = 1 + amount * 1.1;
  return x < 0.5 ? 0.5 * (2 * x) ** power : 1 - 0.5 * (2 * (1 - x)) ** power;
}

const wheel = (w: Wheel): [number, number, number] => [w.r + w.y, w.g + w.y, w.b + w.y];

function bake(g: ColorGrade): Float32Array {
  // White balance trades red against blue and green against both, keeping a grey card as bright as it was.
  const balance = [1 + g.temperature * 0.22 + g.tint * 0.06, 1 - g.tint * 0.14 + g.temperature * 0.02, 1 - g.temperature * 0.26 + g.tint * 0.06];
  const level = balance[0]! * 0.2126 + balance[1]! * 0.7152 + balance[2]! * 0.0722;
  const exposure = 2 ** (g.exposure / 2.2);
  const [lift, gamma, gain] = [wheel(g.lift), wheel(g.gamma), wheel(g.gain)];
  const master = curve(g.curves.master);
  const own = [curve(g.curves.r), curve(g.curves.g), curve(g.curves.b)];
  const range = curve([
    [0, clamp01(g.blacks * 0.14)],
    [0.25, 0.25 + g.shadows * 0.13 + g.blacks * 0.07],
    [0.5, 0.5 + (g.shadows + g.highlights) * 0.045],
    [0.75, 0.75 + g.highlights * 0.13 + g.whites * 0.06],
    [1, clamp01(1 + g.whites * 0.14)],
  ]);
  // Raising whites or lowering blacks cannot go past the ends of the scale, so they steepen the curve instead.
  const whites = 1 - Math.max(0, g.whites) * 0.16;
  const blacks = Math.max(0, -g.blacks) * 0.12;
  const out = new Float32Array(STEPS * 4);
  for (let i = 0; i < STEPS; i++) {
    const x = i / (STEPS - 1);
    for (let c = 0; c < 3; c++) {
      let v = gainTone(x, (exposure * balance[c]!) / level);
      v = contrastTone(v, g.contrast);
      v = clamp01(v + lift[c]! * 0.6 * (1 - v));
      v = gainTone(v, Math.max(0, 1 + gain[c]!));
      v = v ** (2 ** -gamma[c]!);
      out[i * 4 + c] = clamp01(own[c]!(clamp01(master(clamp01(v)))));
    }
    out[i * 4 + 3] = clamp01(range(clamp01((x - blacks) / (whites - blacks))));
  }
  return out;
}

const straight = (points: readonly CurvePoint[]): boolean =>
  points.every(([x, y]) => Math.abs(x - y) < 1e-4) && points.some(([x]) => x < 1e-4) && points.some(([x]) => x > 1 - 1e-4);
const still = (w: Wheel): boolean => !w.r && !w.g && !w.b && !w.y;

/** True when the grade changes nothing, so the picture can be drawn as it is. The look table is judged separately. */
export function isNeutral(g: ColorGrade): boolean {
  const { curves: c } = g;
  return (
    !g.exposure && !g.contrast && !g.highlights && !g.shadows && !g.whites && !g.blacks && !g.temperature && !g.tint && !g.vibrance && !g.saturation && !g.hue &&
    still(g.lift) && still(g.gamma) && still(g.gain) && straight(c.master) && straight(c.r) && straight(c.g) && straight(c.b) &&
    g.bands.every((b) => !b.hueShift && !b.saturation && !b.luminance)
  );
}

/** Column-major matrix that turns hue while greys and brightness stay put. */
function hueMatrix(degrees: number): number[] {
  const a = (degrees * Math.PI) / 180;
  const [s, k] = [Math.sin(a), Math.cos(a)];
  const [lr, lg, lb] = [0.2126, 0.7152, 0.0722];
  const turn = (rgb: number[]): number[] => {
    const y = rgb[0]! * lr + rgb[1]! * lg + rgb[2]! * lb;
    const [u, v] = [(rgb[2]! - y) / 1.8556, (rgb[0]! - y) / 1.5748];
    const b = y + (u * k - v * s) * 1.8556;
    const r = y + (u * s + v * k) * 1.5748;
    return [r, (y - r * lr - b * lb) / lg, b];
  };
  return [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])].flat();
}

/** Keeps the baked tables of recent grades, so a clip that is not being graded right now costs nothing on the CPU. */
export class Grades {
  private tones = new Map<string, Texture>();
  private luts = new Map<Lut, Texture>();

  constructor(private readonly gpu: Gpu) {}

  uniforms(g: ColorGrade, lut: Lut | null): Record<string, UniformValue> {
    const bands = g.bands.filter((b) => b.hueShift || b.saturation || b.luminance).slice(0, MAX_BANDS);
    return {
      uTone: this.tone(g),
      uSaturation: g.saturation,
      uVibrance: g.vibrance,
      uHue: hueMatrix(g.hue),
      uBands: bands.length,
      uBand: bands.flatMap((b) => [b.hue, Math.max(1, b.range), b.hueShift, b.saturation]),
      uBandLevel: bands.map((b) => b.luminance),
      ...(lut && g.lutMix > 0 ? { uLut: this.lut(lut), uLutSize: lut.size, uLutMix: g.lutMix } : {}),
    };
  }

  private tone(g: ColorGrade): Texture {
    const key = JSON.stringify([g.exposure, g.contrast, g.highlights, g.shadows, g.whites, g.blacks, g.temperature, g.tint, g.lift, g.gamma, g.gain, g.curves]);
    const { gl } = this.gpu;
    let texture = this.tones.get(key);
    if (texture) this.tones.delete(key);
    else texture = this.gpu.texture(STEPS, 1, gl.RGBA16F, gl.RGBA, gl.FLOAT, bake(g));
    this.tones.set(key, texture);
    if (this.tones.size > 64) this.forget(this.tones);
    return texture;
  }

  private lut(lut: Lut): Texture {
    let texture = this.luts.get(lut);
    if (texture) return texture;
    const { gl } = this.gpu;
    const { size, data } = lut;
    const handle = this.gpu.create();
    const rgba = new Float32Array(size ** 3 * 4);
    for (let i = 0, n = size ** 3; i < n; i++) rgba.set([data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!, 1], i * 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, handle);
    this.gpu.sampling(gl.TEXTURE_3D, gl.NEAREST);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, size, size, size, 0, gl.RGBA, gl.FLOAT, rgba);
    texture = { handle, width: size, height: size };
    this.luts.set(lut, texture);
    if (this.luts.size > 12) this.forget(this.luts);
    return texture;
  }

  /** Drops the entry that has gone unused the longest. */
  private forget<K>(from: Map<K, Texture>): void {
    const [key, texture] = from.entries().next().value!;
    from.delete(key);
    this.gpu.free(texture.handle);
  }
}
