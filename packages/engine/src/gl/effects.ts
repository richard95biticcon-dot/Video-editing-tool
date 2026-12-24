/**
 * Every effect in core's EFFECTS, by id. An effect gets the clip's picture as it is so far and returns a new one of the
 * same size. Sizes arrive in reference pixels and are turned into picture pixels here, so an effect looks the same in a
 * small preview and in a 4K export. All randomness comes from the frame number.
 */
import { PLACED, SOFT_EDGE, applyMap, defaultParams, neutralGrade, sanitizeParams, type ColorGrade, type Effect, type PlaneMap, type Size } from '@cutroom/core';
import * as air from './atmosphere';
import { blur, blurSmall, halvings, SMOOTH_GLSL, streak } from './blur';
import { parseColor } from './color';
import { NOISE_GLSL, SURFACE_GLSL } from './glsl';
import type { Gpu, Layer2D, Rect, Shader, Texture, Uniforms } from './gpu';
import { GRADE_GLSL, type Grades } from './grade';
import type { Sides } from './space';

/** Where and when an effect runs. */
export interface Fx {
  gpu: Gpu;
  grades: Grades;
  /** The clip's frame in the picture, in picture pixels. */
  frame: Rect;
  /** From fractions of the picture as it was filmed to picture pixels, for effects that belong to something in it. */
  picture: PlaneMap;
  /** Sides where the picture really ends. On the others it runs on past the canvas. */
  ends: Sides;
  /** Picture pixels per reference pixel at the clip's own scale. */
  px: number;
  /** The same for borders, which keep their width when the clip zooms inside an unchanged frame. */
  framePx: number;
  /** Seconds since the clip began. */
  time: number;
  /** Seconds of the timeline that the clip lies on. */
  clock: number;
  tick: number;
  fps: number;
}

/** Reads an effect's settings: numbers by calling it, colours and choices through `text`. */
interface Values {
  (key: string): number;
  text(key: string): string;
}

interface Program {
  /** How far it draws outside the picture, in reference pixels. `frame` is the clip's frame in the same unit. */
  reach?: (p: Values, frame: Size) => number;
  /** Reads from anywhere in the clip's frame, so all of it has to be there even when part is off the canvas. */
  whole?: boolean;
  run: (fx: Fx, source: Texture, p: Values) => Layer2D;
}

const shader = (name: string, body: string): Shader => ({ name, source: `${SURFACE_GLSL}${NOISE_GLSL}${body}` });

function pass(fx: Fx, use: Shader, source: Texture, uniforms: Uniforms): Layer2D {
  const { frame } = fx;
  return fx.gpu.pass(use, source, {
    uTex: source, uSize: [source.width, source.height], uFrame: [frame.x, frame.y, frame.width, frame.height], uEnds: fx.ends, uPx: fx.px, uTime: fx.time, uTick: fx.tick,
    ...uniforms,
  });
}

/** A one-pass effect. Every shader with a strength calls it uAmount. */
const simple = (use: Shader, uniforms: (p: Values, fx: Fx) => Uniforms = () => ({}), more: Omit<Program, 'run'> = {}): Program => ({
  ...more,
  run: (fx, source, p) => pass(fx, use, source, { uAmount: p('amount'), ...uniforms(p, fx) }),
});

const rgb = (hex: string): number[] => parseColor(hex).slice(0, 3);
const turn = (degrees: number): [number, number] => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
const scaled = ([x, y]: [number, number], by: number): [number, number] => [x * by, y * by];
const fraction = (v: number): number => v - Math.floor(v);

// ---------------------------------------------------------------------------------------------------------------------
// Blur

const RAYS = shader('rays', `
uniform vec2 uCentre;
uniform float uFrom, uRate;
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 16; i++) sum += at(uCentre + (vPos - uCentre) * exp(-uRate * (float(i) + uFrom)));
  outColor = dithered(sum / 16.0);
}`);

const FOCUS = shader('tilt shift', `
uniform sampler2D uSoft1, uSoft2, uSoft3, uSoft4;
uniform vec4 uSpread;
uniform float uY, uBand;
// Between two blurs, mix so the result spreads as far as a blur in between would.
vec4 between(vec4 a, vec4 b, float low, float high, float want) { return mix(a, b, clamp((want * want - low * low) / max(high * high - low * low, 1e-4), 0.0, 1.0)); }
void main() {
  float away = max(0.0, abs(toFrame(vPos).y - uY) - uBand * 0.5);
  float want = uSpread.w * smoothstep(0.0, 0.42, away);
  vec2 uv = vPos / uSize;
  vec4 c = between(at(vPos), textureLod(uSoft1, uv, 0.0), 0.0, uSpread.x, want);
  c = want > uSpread.x ? between(textureLod(uSoft1, uv, 0.0), textureLod(uSoft2, uv, 0.0), uSpread.x, uSpread.y, want) : c;
  c = want > uSpread.y ? between(textureLod(uSoft2, uv, 0.0), textureLod(uSoft3, uv, 0.0), uSpread.y, uSpread.z, want) : c;
  c = want > uSpread.z ? between(textureLod(uSoft3, uv, 0.0), textureLod(uSoft4, uv, 0.0), uSpread.z, uSpread.w, want) : c;
  outColor = dithered(c);
}`);

const SHARPEN = shader('sharpen', `
uniform float uAmount;
void main() {
  // One and a half reference pixels. A preview smaller than that has already lost the detail, so it gets less.
  float reach = max(1.0, uPx * 1.5);
  float strength = uAmount * min(1.0, uPx * uPx * 2.25) * 1.5;
  vec4 c = at(vPos);
  vec4 sum = vec4(0.0), low = c, high = c;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      vec4 n = at(vPos + vec2(x, y) * reach);
      sum += n * (x == 0 || y == 0 ? 0.15 : 0.1);
      low = min(low, n);
      high = max(high, n);
    }
  }
  // The overshoot is held close to what is around it. That is what separates crisp from a white halo.
  vec3 room = (high.rgb - low.rgb) * 0.12 * uAmount + 0.01;
  float detail = luma(c.rgb - sum.rgb) * strength;
  vec3 sharp = clamp(c.rgb + detail, low.rgb - room, high.rgb + room);
  outColor = dithered(vec4(clamp(sharp, 0.0, c.a), c.a));
}`);

/** Pixels around one, spread evenly over a disc of the size 1. */
const DISC_GLSL = `
vec2 around(int i, float count) { float a = float(i) * 2.39996; return vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / count); }
`;

const DENOISE = shader('less noise', `
uniform sampler2D uGuide;
uniform float uAmount;
${DISC_GLSL}
vec4 guide(vec2 p) { return textureLod(uGuide, p / uSize, 0.0); }
void main() {
  vec4 c = at(vPos), g = guide(vPos);
  // Neighbours count by how alike they are in a copy that is a little blurred. In the picture itself noise would decide.
  float loose = uAmount * 0.16, sharp = 0.5 / (loose * loose);
  float y = luma(c.rgb), guideY = luma(g.rgb);
  vec2 light = vec2(y, 1.0);
  vec4 tint = vec4(c.rgb - y, 1.0);
  for (int i = 0; i < 24; i++) {
    vec2 d = around(i, 24.0) * uPx;
    vec4 other = guide(vPos + d * 5.0) - g;
    light += vec2(luma(at(vPos + d * 5.0).rgb), 1.0) * exp(-dot(other, other) * sharp);
    // The eye finds noise in colours as ugly, but hardly any detail in them. So they come from further away.
    vec3 far = guide(vPos + d * 9.0).rgb, n = at(vPos + d * 9.0).rgb;
    float farY = luma(far);
    vec3 shift = far - farY - (g.rgb - guideY);
    tint += vec4(n - luma(n), 1.0) * exp(-((farY - guideY) * (farY - guideY) + dot(shift, shift) / 2.56) * sharp / 2.25);
  }
  outColor = dithered(vec4(clamp(light.x / light.y + tint.rgb / tint.a, 0.0, c.a), c.a));
}`);

const SKIN = shader('smoother skin', `
uniform sampler2D uSoft, uWide;
uniform float uAmount, uReach;
${DISC_GLSL}
// Light or dark, skin has nearly the same mixture of colours. Red spots are left out here, so this looks at what is around them.
float skin(vec4 c) {
  vec3 rgb = bare(c);
  vec2 share = rgb.rg / max(rgb.r + rgb.g + rgb.b, 0.03);
  float off = abs(share.y - (0.329 - (share.x - 0.365) * 0.2));
  return smoothstep(0.338, 0.358, share.x) * (1.0 - smoothstep(0.53, 0.57, share.x)) * (1.0 - smoothstep(0.014, 0.032, off)) * smoothstep(0.05, 0.16, rgb.r) * c.a;
}
void main() {
  vec4 c = at(vPos);
  float here = skin(textureLod(uWide, vPos / uSize, 0.0));
  if (here > 0.0) {
    vec4 soft = textureLod(uSoft, vPos / uSize, 0.0), sum = vec4(soft.rgb, 1.0);
    float loose = mix(0.05, 0.12, uAmount), sharp = 0.5 / (loose * loose);
    for (int i = 0; i < 40; i++) {
      vec4 n = textureLod(uSoft, (vPos + around(i, 40.0) * uReach) / uSize, 0.0), other = n - soft;
      sum += vec4(n.rgb, 1.0) * exp(-dot(other, other) * sharp);
    }
    // Pores and little hairs are what makes it look like skin and not like plastic. More than that is the edge of something.
    vec3 fine = c.rgb - soft.rgb, even = sum.rgb / sum.a + fine * 0.8;
    here *= (1.0 - smoothstep(0.05, 0.13, length(fine))) * (1.0 - (1.0 - uAmount) * (1.0 - uAmount));
    c.rgb = mix(c.rgb, clamp(even, 0.0, c.a), here);
  }
  outColor = dithered(c);
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Light

const BRIGHT = shader('bright parts', `
uniform float uThreshold;
void main() {
  // Drawn at half size: this point is where four pixels meet.
  vec4 c = at(floor(vPos) * 2.0 + 1.0);
  float level = max(c.r, max(c.g, c.b));
  outColor = c * smoothstep(uThreshold * 0.88, uThreshold * 0.88 + 0.42, level);
}`);

const GLOW = shader('glow', `
uniform sampler2D uNear, uMid, uWide;
uniform vec2 uNearSize, uMidSize, uWideSize;
uniform float uAmount, uNearShrink, uMidShrink, uWideShrink;
${SMOOTH_GLSL}
void main() {
  vec4 c = at(vPos);
  vec3 light = smoothRead(uNear, vPos / uNearShrink, uNearSize).rgb * 0.5
    + smoothRead(uMid, vPos / uMidShrink, uMidSize).rgb * 0.45
    + smoothRead(uWide, vPos / uWideShrink, uWideSize).rgb * vec3(0.42, 0.36, 0.34);
  light = 1.0 - exp(-light * uAmount * 0.95);
  float a = c.a + (1.0 - c.a) * max(light.r, max(light.g, light.b));
  outColor = dithered(vec4(min(screen(c.rgb, light), a), a));
}`);

const VIGNETTE = shader('vignette', `
uniform float uAmount, uStart, uEnd;
void main() {
  vec4 c = at(vPos);
  vec2 q = abs(toFrame(vPos) - 0.5) * 2.0;
  // Between an ellipse and a rounded rectangle, which is how a lens darkens a frame.
  float d = pow(pow(q.x, 2.4) + pow(q.y, 2.4), 1.0 / 2.4);
  float k = smoothstep(uStart, uEnd, d) * abs(uAmount);
  c.rgb = uAmount > 0.0 ? c.rgb * (1.0 - k) : mix(c.rgb, vec3(c.a), k);
  outColor = dithered(c);
}`);

const LEAK = shader('light leak', `
uniform float uAmount, uHue, uSpeed;
void main() {
  vec4 c = at(vPos);
  vec2 uv = toFrame(vPos);
  vec2 q = (vPos - uFrame.xy) / min(uFrame.z, uFrame.w);
  float t = uTime * uSpeed + 3.0;
  float wander = clouds(q * 0.9 + vec2(t * 0.35, -t * 0.22), 5);
  float veil = clouds(q * vec2(1.6, 0.7) + vec2(-t * 0.5, t * 0.3), 9);
  // One wide leak breathes along the side, a second, hotter one crosses the frame every few seconds.
  float side = 0.5 + 0.5 * sin(t * 0.9);
  float edge = mix(uv.x, 1.0 - uv.x, step(0.5, fract(t * 0.143 + 0.25)));
  float wide = exp(-pow(max(edge + (wander - 0.5) * 0.9, 0.0) / 0.42, 1.6)) * (0.55 + 0.45 * side);
  float path = (uv.x - uv.y * 0.35) - (fract(t * 0.21) * 2.6 - 0.9) + (veil - 0.5) * 0.55;
  float hot = exp(-path * path * 9.0) * (0.35 + 0.9 * veil) * 0.85;
  float heat = (wide * (0.55 + 0.75 * veil) + hot) * uAmount;
  vec3 deep = mix(hueColor(uHue - 16.0), vec3(0.5), 0.05), glow = mix(hueColor(uHue + 8.0), vec3(1.0), 0.18), core = mix(hueColor(uHue + 22.0), vec3(1.0), 0.62);
  vec3 light = deep * smoothstep(0.0, 0.55, heat) * 0.62 + glow * smoothstep(0.25, 1.0, heat) * 0.5 + core * smoothstep(0.75, 1.7, heat) * 0.6;
  // Fogged film loses its own colour before the light covers it. Without this, orange light over a blue sky turns pink.
  vec3 fogged = bare(c) * mix(vec3(1.0), glow, min(1.0, heat) * 0.55);
  outColor = dithered(vec4(screen(fogged, clamp(light, 0.0, 1.0)) * c.a, c.a));
}`);

const FLASH = shader('flash', `
uniform float uLight;
void main() {
  vec4 c = at(vPos);
  // Highlights blow out first, as they do under a real flash.
  vec3 lit = bare(c) * (1.0 + uLight * 0.8);
  outColor = dithered(vec4(min(mix(lit, vec3(1.0), uLight * 0.9), 1.0) * c.a, c.a));
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Atmosphere

const [SNOW, RAIN, MIST, CONFETTI, SPARKLE, LIGHTS, EMBERS, DUST] = [
  shader('snow', air.SNOW), shader('rain', air.RAIN), shader('mist', air.MIST), shader('confetti', air.CONFETTI),
  shader('sparkle', air.SPARKLE), shader('soft lights', air.LIGHTS), shader('embers', air.EMBERS), shader('dust', air.DUST),
];
/** They run by the clock of the timeline: see AIRY. */
const airy = (use: Shader, uniforms: (p: Values) => Uniforms): Program => simple(use, (p, fx) => ({ uTime: fx.clock, uSpeed: p('speed'), ...uniforms(p) }));
/** Five colours of paper. */
const papers = (kind: string, own: string): string[] =>
  kind === 'gold' ? ['#f7d774', '#e0b040', '#fff0b8', '#c98f1e', '#f2c14e'] : kind === 'own' ? [own, own, own, own, own] : ['#ff4d6d', '#ffd23f', '#3bceac', '#4d8dff', '#ff8a3d'];

// ---------------------------------------------------------------------------------------------------------------------
// Stylise

const recolour = (name: string, uniforms: string, body: string): Shader =>
  shader(name, `
uniform float uAmount;
${uniforms}
vec3 change(vec3 c) { ${body} }
void main() {
  vec4 c = at(vPos);
  vec3 rgb = bare(c);
  outColor = dithered(vec4(clamp(mix(rgb, change(rgb), uAmount), 0.0, 1.0) * c.a, c.a));
}`);

const MONO = recolour('black and white', '', `
  float y = dot(c, vec3(0.34, 0.52, 0.14));
  return vec3(mix(y, y * y * (3.0 - 2.0 * y), 0.35));`);

const DUOTONE = recolour('duotone', 'uniform vec3 uDark, uLight;', `
  float y = luma(c);
  return mix(uDark, uLight, smoothstep(0.04, 0.94, y));`);

const INVERT = recolour('invert', '', 'return 1.0 - c;');

const POSTERIZE = shader('posterise', `
uniform float uLevels;
vec3 stepped(vec3 v, float size) {
  vec3 k = v / size, soft = clamp(fwidth(k) * 0.75, 0.001, 0.49);
  return (floor(k) + smoothstep(0.5 - soft, 0.5 + soft, fract(k))) * size;
}
void main() {
  // Averaged first with neighbours of nearly the same colour: noise would leave specks along the bands, and a plain blur
  // would draw a line of in-between colour around everything.
  vec4 c = at(vPos), sum = c;
  for (int i = 0; i < 20; i++) {
    float a = float(i) * 2.39996;
    vec4 n = at(vPos + vec2(cos(a), sin(a)) * sqrt(float(i) + 1.0) * uPx);
    vec4 d = n - c;
    float w = exp(-dot(d, d) * 350.0);
    sum += n * w;
  }
  vec3 rgb = bare(sum);
  // Brightness and tint are stepped separately. Stepping red, green and blue on their own turns skin green and purple.
  float y = luma(rgb);
  float level = stepped(vec3(y), 1.0 / (uLevels - 1.0)).x;
  vec3 tint = stepped((rgb - y) / max(y, 0.12), 0.3 / uLevels);
  outColor = dithered(vec4(clamp(level + tint * max(level, 0.12), 0.0, 1.0) * c.a, c.a));
}`);

const HALFTONE = shader('halftone', `
uniform sampler2D uSoft;
uniform float uCell, uAmount;
// How much of this spot is ink when a square grid of dots has to cover the share "ink" of the paper.
float dot_(float ink, float degrees) {
  float a = radians(degrees);
  vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * (vPos - uFrame.xy - uFrame.zw * 0.5) / uCell;
  vec2 q = abs(fract(p) - 0.5);
  float light = length(q), dark = length(0.5 - q);
  // Up to three quarters the dots are round and grow; past that the gaps between them are round and shrink.
  float grown = sqrt(clamp(ink, 0.0, 1.0) / 3.14159);
  float gap = sqrt(clamp(1.0 - ink, 0.0, 1.0) / 3.14159);
  float edge = ink < 0.6 ? light - grown : gap - dark;
  float soft = 0.75 / uCell;
  return ink < 0.004 ? 0.0 : 1.0 - smoothstep(-soft, soft, edge);
}
void main() {
  vec4 c = at(vPos), s = textureLod(uSoft, vPos / uSize, 0.0);
  vec3 wanted = 1.0 - bare(s);
  float key = min(wanted.r, min(wanted.g, wanted.b));
  float black = smoothstep(0.35, 1.0, key);
  vec3 ink = clamp((wanted - black * 0.85) / max(1.0 - black * 0.85, 0.05), 0.0, 1.0);
  vec3 paper = vec3(0.985, 0.97, 0.935);
  paper *= mix(vec3(1.0), vec3(0.05, 0.66, 0.9), dot_(ink.r, 15.0));
  paper *= mix(vec3(1.0), vec3(0.93, 0.13, 0.5), dot_(ink.g, 75.0));
  paper *= mix(vec3(1.0), vec3(1.0, 0.89, 0.08), dot_(ink.b, 0.0));
  paper *= mix(vec3(1.0), vec3(0.09, 0.08, 0.1), dot_(black, 45.0));
  outColor = dithered(vec4(mix(bare(c), paper, uAmount) * c.a, c.a));
}`);

/** One place of the picture that an effect works on. It has sides of its own, turned with whatever is there, measured in pixels. */
const PLACE_GLSL = `
uniform vec2 uMiddle, uAcross, uDown, uHalf;
uniform float uFade;
uniform bool uOval;
vec2 inPlace(vec2 at) { vec2 d = at - uMiddle; return vec2(dot(d, uAcross), dot(d, uDown)); }
// All of the place counts; the soft edge lies outside of it.
float hold(vec2 p) {
  vec2 q = abs(p), past = q - uHalf;
  float box = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0);
  // The gradient of the ellipse turns "how many times too far out" into pixels.
  float r = length(q / uHalf), slope = length(q / (uHalf * uHalf));
  float oval = r > 1e-4 ? (r - 1.0) * r / slope : -min(uHalf.x, uHalf.y);
  return 1.0 - smoothstep(0.0, uFade, uOval ? oval : box);
}
`;

const CELLS = shader('cells', `
uniform vec2 uMiddle, uAcross, uDown, uCount;
uniform float uCell;
// Each pixel here is the average of one cell of the place that is hidden.
void main() {
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 12; y++) {
    for (int x = 0; x < 12; x++) {
      vec2 p = (floor(vPos) + (vec2(x, y) + 0.5) / 12.0 - uCount * 0.5) * uCell;
      sum += at(uMiddle + p.x * uAcross + p.y * uDown);
    }
  }
  outColor = sum / 144.0;
}`);

const SPOT = shader('spot', `
uniform sampler2D uCells;
uniform vec2 uCount;
uniform float uCell;
uniform bool uBlocks, uSolid;
uniform vec3 uColor;
${PLACE_GLSL}${SMOOTH_GLSL}
void main() {
  vec4 c = at(vPos);
  vec2 p = inPlace(vPos);
  float hide = hold(p);
  if (hide > 0.0) {
    vec2 cell = clamp(p / uCell + uCount * 0.5, vec2(0.0), uCount - 0.01);
    vec3 instead = uSolid ? uColor : bare(uBlocks ? texelFetch(uCells, ivec2(cell), 0) : smoothRead(uCells, cell, uCount));
    c.rgb = mix(c.rgb, instead * c.a, hide);
  }
  outColor = dithered(c);
}`);

const LOCAL_COLOR = shader('local colour', `
uniform bool uOutside;
${PLACE_GLSL}${GRADE_GLSL}
void main() {
  vec4 c = at(vPos);
  float there = hold(inPlace(vPos));
  if (uOutside) there = 1.0 - there;
  if (there > 0.0) c.rgb = mix(c.rgb, grade(bare(c)) * c.a, there);
  outColor = dithered(c);
}`);

const PIXELATE = shader('pixelate', `
uniform float uCell;
void main() {
  vec2 middle = uFrame.xy + uFrame.zw * 0.5;
  outColor = dithered(at(middle + (floor((vPos - middle) / uCell) + 0.5) * uCell));
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Distort

const SPLIT = shader('rgb split', `
uniform vec2 uShift;
void main() {
  vec4 r = at(vPos - uShift), g = at(vPos), b = at(vPos + uShift);
  outColor = dithered(vec4(r.r, g.g, b.b, max(g.a, max(r.a, b.a))));
}`);

const GLITCH = shader('glitch', `
uniform float uAmount, uClock;
void main() {
  vec2 uv = toFrame(vPos);
  // Bursts: each half second or so has one, somewhere, of its own length and strength.
  int beat = int(floor(uClock * 1.7));
  float phase = fract(uClock * 1.7) - rand(beat, 11) * 0.35;
  float burst = step(0.0, phase) * (1.0 - smoothstep(0.2, 0.55, phase)) * (0.45 + 0.55 * rand(beat, 12));
  int slot = int(floor(uClock * 16.0));
  float power = uAmount * (0.12 + 0.88 * burst);
  float shift = 0.0;
  for (int i = 0; i < 3; i++) {
    float rows = 5.0 * pow(2.7, float(i));
    int row = int(floor(uv.y * rows + rand(slot, 20 + i) * 7.0));
    if (rand(ivec3(row, slot, 30 + i)) < 0.42 * power) shift += (rand(ivec3(row, slot, 40 + i)) - 0.5) * 0.42 / float(i + 1);
  }
  shift *= uFrame.z * uAmount;
  // Blocks that failed to update: they hold a piece from somewhere else.
  ivec2 cell = ivec2(floor(uv * vec2(9.0, 9.0 * uFrame.w / uFrame.z * 1.8)));
  float lost = rand(ivec3(cell, slot * 7 + 3));
  vec2 p = vPos - vec2(shift, 0.0);
  if (lost < 0.07 * power) p += (vec2(rand(ivec3(cell, slot + 51)), rand(ivec3(cell, slot + 52))) - 0.5) * uFrame.zw * vec2(0.3, 0.12);
  float split = (2.0 + 20.0 * burst * rand(slot, 60)) * uPx * uAmount + shift * 0.12;
  vec4 r = at(p - vec2(split, 0.0)), g = at(p), b = at(p + vec2(split, 0.0));
  vec4 c = vec4(r.r, g.g, b.b, max(g.a, max(r.a, b.a)));
  if (lost > 1.0 - 0.02 * power) c.rgb = (1.0 - bare(c)).gbr * c.a;
  outColor = dithered(c);
}`);

const WAVE = shader('wave', `
uniform float uHeight, uLength, uSpeed;
void main() {
  vec2 p = (vPos - uFrame.xy) / uLength * 6.28318;
  float t = uTime * uSpeed * 3.0;
  vec2 move = vec2(sin(p.y + t) + 0.35 * sin(p.y * 2.3 - t * 1.4 + 1.0), 0.45 * sin(p.x * 0.8 + t * 0.9) + 0.2 * sin(p.x * 1.9 - t * 1.2));
  outColor = dithered(at(vPos + move * uHeight * 0.75));
}`);

const BEND = shader('bend', `
uniform vec2 uCentre;
uniform float uBend, uStays;
void main() {
  vec2 d = vPos - uCentre;
  float r = length(d) / uStays;
  float to = uBend > 0.0 ? tan(r * uBend) / tan(uBend) : atan(r * tan(-uBend)) / -uBend;
  outColor = dithered(at(uCentre + d * (r > 1e-4 ? to / r : 1.0)));
}`);

/**
 * Bends the picture around a point, by so many radians a pixel. Upwards of zero the middle comes out, below it the edges do. One distance from
 * the point stays where it is: that of the furthest corner or that of the nearest edge, so that nothing from outside the picture is needed.
 */
function bend(fx: Fx, source: Texture, [x, y]: readonly [number, number], perPixel: number): Layer2D {
  const { frame } = fx;
  const sides = [x - frame.x, frame.x + frame.width - x, y - frame.y, frame.y + frame.height - y] as const;
  const far = Math.hypot(Math.max(sides[0], sides[1]), Math.max(sides[2], sides[3]));
  const uStays = perPixel > 0 ? far : Math.max(far * 0.2, Math.min(...sides));
  return pass(fx, BEND, source, { uCentre: [x, y], uStays, uBend: perPixel * uStays });
}

/** How far the rays of the widest lenses turn on the way from the middle of the picture to its corner. An action camera sees about 145 degrees. */
const WIDEST = 1.25;

const MIRROR = shader('mirror', `
uniform bool uAcross;
void main() {
  vec2 middle = uFrame.xy + uFrame.zw * 0.5;
  vec2 p = vPos;
  if (uAcross) p.x = middle.x - abs(p.x - middle.x);
  else p.y = middle.y - abs(p.y - middle.y);
  outColor = dithered(at(p));
}`);

const KALEIDOSCOPE = shader('kaleidoscope', `
uniform float uSegments, uTurn;
void main() {
  vec2 d = vPos - uFrame.xy - uFrame.zw * 0.5;
  float wedge = 6.28318 / uSegments;
  float a = abs(mod(angleOf(d) - uTurn, wedge) - wedge * 0.5) + uTurn - 1.5708;
  vec2 uv = 0.5 + vec2(cos(a), sin(a)) * length(d) / uFrame.zw;
  outColor = dithered(at(fromFrame(1.0 - abs(1.0 - mod(uv, 2.0)))) * within(vPos));
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Retro

const GRAIN = shader('grain', `
uniform float uAmount, uCell;
void main() {
  vec4 c = at(vPos);
  vec3 rgb = bare(c);
  vec2 p = (vPos - uFrame.xy) / uCell;
  mat2 lean = mat2(0.8, 0.6, -0.6, 0.8);
  // Two layers at an angle to each other hide the grid the noise is made on.
  vec3 n = vec3(0.0);
  for (int i = 0; i < 3; i++) n[i] = noise(p, uTick * 9 + i) + noise(lean * p * 1.31 + 17.0, uTick * 9 + 4 + i) - 1.0;
  float grey = n.r;
  // Film shows its grain in the middle tones; the deepest black and the brightest white stay clean.
  float y = luma(rgb);
  float strength = (0.35 + 0.65 * smoothstep(0.0, 0.28, y)) * (1.0 - 0.75 * smoothstep(0.55, 1.0, y));
  // Grain finer than a pixel averages out, just as it does when a larger frame is scaled down.
  float fine = min(1.0, uCell / 1.1);
  rgb += (grey * 0.85 + (n - grey) * 0.22) * strength * fine * uAmount * 0.52;
  outColor = dithered(vec4(clamp(rgb, 0.0, 1.0) * c.a, c.a));
}`);

const VHS = shader('vhs', `
uniform float uAmount;
vec3 toYiq(vec3 c) { return vec3(dot(c, vec3(0.299, 0.587, 0.114)), dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312))); }
vec3 toRgb(vec3 c) { return vec3(dot(c, vec3(1.0, 0.956, 0.621)), dot(c, vec3(1.0, -0.272, -0.647)), dot(c, vec3(1.0, -1.106, 1.703))); }
void main() {
  vec2 uv = toFrame(vPos);
  float height = uFrame.w / uPx;
  float line = floor(uv.y * height / 4.0);
  int beat = int(floor(uTime * 30.0));
  float wobble = (noise(vec2(uv.y * 4.0, uTime * 1.7), 1) - 0.5) * 7.0 + (rand(ivec3(int(line), beat, 2)) - 0.5) * 1.6;
  // A crease in the tape wanders up the picture, and the last lines are torn where the tape heads change over.
  float fold = (fract(uv.y + uTime * 0.13) - 0.31) * 26.0, crease = exp(-fold * fold);
  float torn = smoothstep(height - 46.0, height - 14.0, uv.y * height);
  wobble += crease * (noise(vec2(line * 0.4, uTime * 14.0), 3) - 0.3) * 26.0 + torn * (18.0 + 46.0 * noise(vec2(line * 0.21, uTime * 11.0), 4));
  vec2 p = vPos + vec2(wobble * uPx * uAmount, 0.0);

  float reach = uPx * uAmount;
  vec4 c = at(p);
  // Brightness is recorded a little soft and rings after hard edges; colour is far blurrier and arrives late.
  float y = 0.0;
  for (int i = -2; i <= 2; i++) y += luma(at(p + vec2(float(i) * 1.3 * reach, 0.0)).rgb) * 0.2;
  y += (y - luma(at(p - vec2(5.0 * reach, 0.0)).rgb)) * 0.22 * uAmount;
  vec2 iq = vec2(0.0);
  for (int i = 0; i < 10; i++) iq += toYiq(at(p - vec2((float(i) - 1.5) * 3.2 * reach, 0.0)).rgb).yz * 0.1;
  float below = dot(at(p + vec2(0.0, 2.0 * reach)).rgb, vec3(0.299, 0.587, 0.114));
  y = mix(y, below, 0.25 * uAmount);
  vec3 tape = toRgb(vec3(y, iq * vec2(1.22, 1.16)));
  // Tape cannot hold a real black, and its whites are dull.
  tape = tape * 0.9 + c.a * vec3(0.045, 0.035, 0.055);

  float seen = min(1.0, uPx * 1.6);
  tape *= 1.0 - (0.5 + 0.5 * cos(uv.y * height * 1.5708)) * 0.13 * seen;
  float hiss = rand(ivec3(ivec2(floor((vPos - uFrame.xy) / max(uPx * vec2(3.0, 2.0), vec2(1.0)))), beat * 3 + 7)) - 0.5;
  tape += hiss * (0.09 + 0.5 * crease * 0.6 + torn * 0.5) * seen * c.a;
  // Dropouts: short white dashes where the coating is gone.
  float dash = floor(uv.x * 9.0 + rand(int(line), beat) * 5.0);
  float gone = step(rand(ivec3(int(line), int(dash), beat * 5 + 1)), 0.0008 + crease * 0.03 + torn * 0.04);
  tape = mix(tape, vec3(0.92) * c.a, gone * 0.75);
  outColor = dithered(vec4(clamp(mix(at(p).rgb, tape, min(1.0, uAmount * 1.4)), 0.0, c.a), c.a));
}`);

const OLD_FILM = shader('old film', `
uniform float uAmount;
void main() {
  // The projector shows sixteen pictures a second, whatever the video runs at.
  int beat = int(floor(uTime * 16.0));
  vec2 weave = vec2(noise(vec2(uTime * 2.3, 0.5), 1) - 0.5, noise(vec2(uTime * 2.9, 4.5), 2) - 0.5) * vec2(9.0, 7.0) + (vec2(rand(beat, 3), rand(beat, 4)) - 0.5) * 2.4;
  vec4 c = at(vPos + weave * uPx * uAmount);
  vec2 uv = toFrame(vPos), q = (vPos - uFrame.xy) / uPx;
  vec3 rgb = bare(c);
  float y = dot(rgb, vec3(0.36, 0.5, 0.14));
  // Faded print: brown shadows, cream highlights, some of the original colour left.
  vec3 aged = mix(vec3(0.075, 0.055, 0.04), vec3(0.98, 0.93, 0.8), y * y * (3.0 - 2.0 * y) * 0.6 + y * 0.4);
  aged = mix(aged, rgb * vec3(1.04, 0.98, 0.86), 0.22);
  float flicker = 1.0 + (rand(beat, 7) - 0.5) * 0.16 + (noise(vec2(uTime * 5.0, 0.0), 8) - 0.5) * 0.14;
  aged *= flicker;
  vec2 v = abs(uv - 0.5) * 2.0;
  aged *= 1.0 - 0.42 * smoothstep(0.55, 1.45, length(v));
  float grain = noise(q / 2.2, beat * 5 + 11) + noise(q / 1.3 + 40.0, beat * 5 + 12) - 1.0;
  aged += grain * 0.1 * min(1.0, uPx * 1.8);

  float dark = 0.0, light = 0.0;
  // Scratches run with the film: they stay in place for a moment, drift and break up.
  for (int i = 0; i < 3; i++) {
    int life = int(floor(uTime * 1.3 + float(i) * 0.37));
    if (rand(ivec3(i, life, 21)) > 0.62) continue;
    float x = rand(ivec3(i, life, 22)) + (noise(vec2(uTime * 6.0, uv.y * 1.5), 23 + i) - 0.5) * 0.006;
    float width = mix(0.7, 1.6, rand(ivec3(i, life, 24)));
    float mark = (1.0 - smoothstep(width * 0.5, width * 0.5 + 0.9, abs(uv.x - x) * uFrame.z / uPx)) * smoothstep(0.38, 0.6, noise(vec2(uv.y * 5.0, float(beat)), 25 + i));
    if (i == 1) dark += mark * 0.5;
    else light += mark * 0.45;
  }
  // Dust and a hair or two, new on every picture.
  for (int i = 0; i < 9; i++) {
    if (rand(ivec3(i, beat, 31)) > 0.5) continue;
    vec2 at_ = vec2(rand(ivec3(i, beat, 32)), rand(ivec3(i, beat, 33))) * uFrame.zw / uPx;
    float size = mix(1.4, 6.5, pow(rand(ivec3(i, beat, 34)), 3.0));
    vec2 d = q - at_;
    float speck;
    if (i < 7) speck = 1.0 - smoothstep(size * 0.55, size, length(d) + (noise(d * 0.45, i + beat) - 0.5) * size * 0.9);
    else {
      float a = rand(ivec3(i, beat, 35)) * 6.28, along = dot(d, vec2(cos(a), sin(a))), across = dot(d, vec2(-sin(a), cos(a)));
      float bend = along * along * 0.012 * (rand(ivec3(i, beat, 36)) - 0.5) * 2.0;
      speck = (1.0 - smoothstep(0.5, 1.5, abs(across - bend))) * (1.0 - smoothstep(22.0, 26.0, abs(along)));
    }
    if (i % 3 == 0) light += speck * 0.7;
    else dark += speck * 0.75;
  }
  aged = mix(mix(aged, vec3(0.03), min(1.0, dark)), vec3(1.0, 0.97, 0.9), min(1.0, light));
  outColor = dithered(vec4(clamp(mix(rgb, aged, min(1.0, uAmount * 1.35)), 0.0, 1.0) * c.a, c.a));
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Camera

const SHUTTER = 12;

/** Averages where the camera was while the shutter was open. */
const CAMERA = shader('camera', `
uniform vec3 uPath[${SHUTTER}];
uniform int uCount;
void main() {
  vec2 middle = uFrame.xy + uFrame.zw * 0.5;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < uCount; i++) {
    float s = sin(uPath[i].z), k = cos(uPath[i].z);
    vec2 d = vPos - middle - uPath[i].xy;
    sum += at(middle + vec2(d.x * k + d.y * s, d.y * k - d.x * s));
  }
  outColor = dithered(sum / float(uCount));
}`);

/** -1..1, the same on every machine. */
function chance(n: number, seed: number): number {
  let x = Math.imul(n ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (((x ^ (x >>> 16)) >>> 0) / 0xffffffff) * 2 - 1;
}

/** Wanders smoothly between random values, one per unit of time. */
function drift(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const s = f * f * f * (f * (f * 6 - 15) + 10);
  return chance(i, seed) * (1 - s) + chance(i + 1, seed) * s;
}

type Path = (time: number) => [x: number, y: number, angle: number];

function camera(fx: Fx, source: Texture, path: Path): Layer2D {
  // Open for half of each frame, like a film camera. A slow drift needs one sample, a hard shake all of them.
  const moments = Array.from({ length: SHUTTER }, (_, i) => path(fx.time + (i / (SHUTTER - 1) - 0.5) * (0.5 / fx.fps)));
  const [first, last] = [moments[0]!, moments[SHUTTER - 1]!];
  const travel = Math.hypot(first[0] - last[0], first[1] - last[1]) + (Math.abs(first[2] - last[2]) * fx.frame.height) / 2;
  const used = travel < 0.75 ? [path(fx.time)] : moments;
  return pass(fx, CAMERA, source, { uPath: used.flat(), uCount: used.length });
}

// ---------------------------------------------------------------------------------------------------------------------
// Frame

const LETTERBOX = shader('cinema bars', `
uniform float uBar;
void main() {
  vec4 c = at(vPos);
  float y = vPos.y - uFrame.y;
  float bar = clamp(max(uBar - y, y - uFrame.w + uBar) + 0.5, 0.0, 1.0) * within(vPos);
  outColor = dithered(mix(c, vec4(0.0, 0.0, 0.0, 1.0), bar));
}`);

const ROUNDED = shader('rounded frame', `
uniform float uInset, uRadius;
uniform vec4 uColor;
void main() {
  vec2 middle = uFrame.xy + uFrame.zw * 0.5, half_ = max(uFrame.zw * 0.5 - uInset, 0.0);
  float shrink = max(half_.x / (uFrame.z * 0.5), half_.y / (uFrame.w * 0.5));
  vec2 d = vPos - middle, q = abs(d) - half_ + min(uRadius, min(half_.x, half_.y));
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - min(uRadius, min(half_.x, half_.y));
  vec4 c = at(middle + d / max(shrink, 0.01)) * clamp(0.5 - edge, 0.0, 1.0);
  vec4 card = vec4(uColor.rgb, 1.0) * uColor.a * within(vPos);
  outColor = dithered(c + card * (1.0 - c.a));
}`);

/** The place an effect works on, in pixels, and what its shader wants to know about it. */
function placeOf({ picture }: Fx, p: Values, softest: number) {
  const { x: [a, b], y: [d, e] } = picture;
  const [perWidth, perHeight] = [Math.hypot(a, d), Math.hypot(b, e)];
  const [cos, sin] = turn(p('turn'));
  const half = [(p('width') * perWidth) / 2, (p('height') * perHeight) / 2] as const;
  const short = Math.min(...half) * 2;
  const fade = Math.max(1.5, p('softness') * softest * short);
  return {
    half, short, fade,
    uniforms: {
      uFade: fade,
      uMiddle: applyMap(picture, p('x'), p('y')), uHalf: half, uOval: p.text('shape') !== 'box',
      uAcross: [(cos * a) / perWidth + (sin * b) / perHeight, (cos * d) / perWidth + (sin * e) / perHeight],
      uDown: [(cos * b) / perHeight - (sin * a) / perWidth, (cos * e) / perHeight - (sin * d) / perWidth],
    },
  };
}

const CORRECTED = ['exposure', 'contrast', 'highlights', 'shadows', 'temperature', 'tint', 'saturation'] as const;

/** Spreads of the three layers of a glow, as shares of its radius. */
const GLOW_LAYERS = { Near: 0.16, Mid: 0.5, Wide: 1.3 };

const EFFECT_PROGRAMS: Record<string, Program> = {
  blur: { reach: (p) => p('amount') * 1.5, run: ({ gpu, px }, source, p) => blur(gpu, source, (p('amount') * px) / 2) },
  'motion-blur': { reach: (p) => p('amount') / 2, run: ({ gpu, px }, source, p) => streak(gpu, source, ...scaled(turn(p('angle')), p('amount') * px)) },
  'zoom-blur': {
    reach: (p, frame) => p('amount') * 0.6 * Math.hypot(frame.width, frame.height),
    whole: true,
    run: (fx, source, p) => {
      const uCentre = [fx.frame.x + p('x') * fx.frame.width, fx.frame.y + p('y') * fx.frame.height];
      const rate = (p('amount') * 0.6) / 16;
      const fine = pass(fx, RAYS, source, { uCentre, uRate: rate / 16, uFrom: 0.5 });
      const out = pass(fx, RAYS, fine.texture, { uCentre, uRate: rate, uFrom: 0 });
      fx.gpu.release(fine);
      return out;
    },
  },
  'tilt-shift': {
    reach: (p) => p('amount') * 1.5,
    run: (fx, source, p) => {
      const widest = Math.max(0.3, (p('amount') * fx.px) / 2);
      const spreads = [22, 8, 2.8, 1].map((share) => Math.max(0.12, widest / share));
      const soft = spreads.map((spread) => blur(fx.gpu, source, spread));
      const out = pass(fx, FOCUS, source, { ...Object.fromEntries(soft.map((s, i) => [`uSoft${i + 1}`, s.texture])), uSpread: spreads, uY: p('y'), uBand: p('size') });
      for (const s of soft) fx.gpu.release(s);
      return out;
    },
  },
  sharpen: simple(SHARPEN),
  denoise: {
    run: (fx, source, p) => {
      const guide = blur(fx.gpu, source, Math.max(0.3, 0.8 * fx.px));
      const out = pass(fx, DENOISE, source, { uGuide: guide.texture, uAmount: p('amount') });
      fx.gpu.release(guide);
      return out;
    },
  },
  skin: {
    run: (fx, source, p) => {
      const reach = p('size') * fx.px;
      const [soft, wide] = [0.11, 0.5].map((share) => blur(fx.gpu, source, Math.max(0.3, reach * share)));
      const out = pass(fx, SKIN, source, { uSoft: soft!.texture, uWide: wide!.texture, uReach: reach, uAmount: p('amount') });
      for (const used of [soft!, wide!]) fx.gpu.release(used);
      return out;
    },
  },
  spot: {
    run: (fx, source, p) => {
      const { gpu } = fx;
      const { half, short, fade, uniforms: place } = placeOf(fx, p, SOFT_EDGE.spot!);
      // Measured by the thing itself: a face far away needs as few blocks as one close by to be nobody's.
      const block = short / (11 * (3 / 11) ** p('strength'));
      const blocks = p.text('style') === 'pixels';
      const spread = block * 0.8;
      const cell = Math.max(blocks ? block : spread / 2.5, (Math.max(...half) + fade) / 48);
      const count = half.map((h) => 2 * Math.ceil((h + fade) / cell));
      const uniforms = { ...place, uCount: count, uCell: cell, uBlocks: blocks, uSolid: p.text('style') === 'solid', uColor: rgb(p.text('color')) };
      let cells = gpu.acquire(count[0]!, count[1]!);
      gpu.draw(CELLS, cells, { ...uniforms, uTex: source, uSize: [source.width, source.height], uEnds: fx.ends });
      if (!blocks) {
        const soft = blurSmall(gpu, cells.texture, spread / cell, 0);
        gpu.release(cells);
        cells = soft;
      }
      const out = pass(fx, SPOT, source, { ...uniforms, uCells: cells.texture });
      gpu.release(cells);
      return out;
    },
  },

  'local-color': {
    run: (fx, source, p) => {
      const { short, uniforms } = placeOf(fx, p, SOFT_EDGE['local-color']!);
      // While the thing cannot be seen there is no place to leave out.
      const nowhere = short > 0 ? {} : { uMiddle: [-1e6, -1e6], uHalf: [1, 1] };
      const grade: ColorGrade = { ...neutralGrade(), ...Object.fromEntries(CORRECTED.map((key) => [key, p(key)])) };
      return pass(fx, LOCAL_COLOR, source, { ...uniforms, ...nowhere, ...fx.grades.uniforms(grade, null), uOutside: p('outside') > 0 });
    },
  },

  glow: {
    reach: (p) => p('radius') * 3.5,
    run: (fx, source, p) => {
      const { gpu } = fx;
      const bright = gpu.acquire(Math.ceil(source.width / 2), Math.ceil(source.height / 2));
      gpu.draw(BRIGHT, bright, { uTex: source, uSize: [source.width, source.height], uThreshold: p('threshold') });
      const uniforms: Record<string, Uniforms[string]> = { uAmount: p('amount') };
      const layers = Object.entries(GLOW_LAYERS).map(([name, share]) => {
        const spread = Math.max(0.3, (p('radius') * share * fx.px) / 2);
        const steps = halvings(spread, bright.width, bright.height);
        const layer = blurSmall(gpu, bright.texture, spread, steps);
        Object.assign(uniforms, { [`u${name}`]: layer.texture, [`u${name}Size`]: [layer.width, layer.height], [`u${name}Shrink`]: 2 ** (steps + 1) });
        return layer;
      });
      const out = pass(fx, GLOW, source, uniforms);
      for (const used of [bright, ...layers]) gpu.release(used);
      return out;
    },
  },
  vignette: simple(VIGNETTE, (p) => ({ uStart: 0.25 + p('size') * 0.9 - p('softness') * 0.75, uEnd: 0.251 + p('size') * 0.9 + p('softness') * 0.85 })),
  'light-leak': simple(LEAK, (p) => ({ uHue: p('hue'), uSpeed: p('speed') })),
  flash: simple(FLASH, (p, fx) => ({ uLight: p('amount') * (1 - fraction(fx.time / p('period'))) ** 4 })),

  snow: airy(SNOW, (p) => ({ uFlake: p('size'), uWind: p('wind'), uColor: rgb(p.text('color')) })),
  rain: airy(RAIN, (p) => ({ uLean: turn(p('angle')) })),
  mist: airy(MIST, (p) => ({ uHeight: p('height'), uColor: rgb(p.text('color')) })),
  confetti: airy(CONFETTI, (p) => ({ uPiece: p('size'), uColors: papers(p.text('colors'), p.text('color')).flatMap(rgb) })),
  sparkle: airy(SPARKLE, (p) => ({ uStar: p('size'), uColor: rgb(p.text('color')) })),
  lights: airy(LIGHTS, (p) => ({ uDisc: p('size'), uColor: rgb(p.text('color')) })),
  embers: airy(EMBERS, (p) => ({ uSpark: p('size'), uColor: rgb(p.text('color')) })),
  dust: airy(DUST, (p) => ({ uMote: p('size'), uColor: rgb(p.text('color')) })),

  mono: simple(MONO),
  duotone: simple(DUOTONE, (p) => ({ uDark: rgb(p.text('dark')), uLight: rgb(p.text('light')) })),
  posterize: simple(POSTERIZE, (p) => ({ uLevels: Math.round(p('levels')) })),
  halftone: {
    run: (fx, source, p) => {
      const cell = Math.max(2, p('size') * fx.px);
      const soft = blur(fx.gpu, source, cell * 0.28);
      const out = pass(fx, HALFTONE, source, { uSoft: soft.texture, uCell: cell, uAmount: p('amount') });
      fx.gpu.release(soft);
      return out;
    },
  },
  invert: simple(INVERT),
  pixelate: {
    reach: (p) => p('size'),
    run: (fx, source, p) => {
      const cell = Math.max(1, p('size') * fx.px);
      const soft = blur(fx.gpu, source, cell * 0.3);
      const out = pass(fx, PIXELATE, soft.texture, { uCell: cell });
      fx.gpu.release(soft);
      return out;
    },
  },

  'rgb-split': simple(SPLIT, (p, fx) => ({ uShift: scaled(turn(p('angle')), p('amount') * fx.px) }), { reach: (p) => p('amount') }),
  glitch: simple(GLITCH, (p, fx) => ({ uClock: Math.max(0, fx.time) * p('speed') }), { reach: (p, frame) => p('amount') * frame.width * 0.25 }),
  wave: simple(WAVE, (p, fx) => ({ uHeight: p('amount') * fx.px, uLength: p('length') * fx.px, uSpeed: p('speed') }), { reach: (p) => p('amount') }),
  bulge: {
    whole: true,
    run: (fx, source, p) => {
      const { x, y, width, height } = fx.frame;
      const far = Math.hypot(Math.max(p('x'), 1 - p('x')) * width, Math.max(p('y'), 1 - p('y')) * height);
      return bend(fx, source, [x + p('x') * width, y + p('y') * height], (p('amount') * WIDEST) / far);
    },
  },
  mirror: simple(MIRROR, (p) => ({ uAcross: p.text('axis') !== 'y' }), { whole: true }),
  kaleidoscope: simple(KALEIDOSCOPE, (p) => ({ uSegments: Math.round(p('segments')), uTurn: (p('angle') * Math.PI) / 180 }), { whole: true }),

  grain: simple(GRAIN, (p, fx) => ({ uCell: Math.max(0.05, p('size') * fx.px * 1.15) })),
  vhs: simple(VHS, undefined, { reach: (p) => p('amount') * 40 }),
  'old-film': simple(OLD_FILM, undefined, { reach: (p) => p('amount') * 8 }),

  shake: {
    reach: (p) => p('amount') * 1.8,
    run: (fx, source, p) => {
      const size = p('amount') * fx.px;
      const move = (t: number, seed: number) => drift(t, seed) * 0.8 + drift(t * 2.1, seed + 9) * 0.35;
      return camera(fx, source, (time) => {
        const t = time * p('speed');
        return [move(t, 1) * size, move(t, 2) * size, move(t * 0.8, 3) * p('amount') * 0.00055];
      });
    },
  },
  lens: {
    whole: true,
    run: (fx, source, p) => {
      const { x: [a, b], y: [d, e] } = fx.picture;
      return bend(fx, source, applyMap(fx.picture, 0.5, 0.5), (-p('amount') * WIDEST) / (Math.hypot(a, b, d, e) / 2));
    },
  },
  handheld: {
    reach: (p) => p('amount') * 1.6,
    run: (fx, source, p) => {
      const size = p('amount') * fx.px;
      const move = (t: number, seed: number) => drift(t * 0.55, seed) * 0.8 + drift(t * 1.4, seed + 9) * 0.28 + drift(t * 3.7, seed + 17) * 0.06;
      return camera(fx, source, (time) => [move(time + 5, 4) * size, move(time + 9, 5) * size * 0.8, move(time * 0.8, 6) * p('amount') * 0.0006]);
    },
  },

  letterbox: simple(LETTERBOX, (p, fx) => ({ uBar: p('size') * fx.frame.height }), { whole: true }),
  rounded: simple(ROUNDED, (p, fx) => ({ uInset: p('inset') * fx.framePx, uRadius: p('radius') * fx.framePx, uColor: parseColor(p.text('color')) }), { whole: true }),
};

/** An effect of a clip that will do something, with its settings checked. */
export interface Step {
  program: Program;
  values: Values;
}

/** What belongs to a place in the picture as it was filmed comes before the lens is straightened, and is bent along with it. */
function inOrder(effects: readonly Effect[]): readonly Effect[] {
  const lens = effects.findIndex((e) => e.type === 'lens');
  if (lens < 0) return effects;
  const [first, after] = [effects.slice(0, lens), effects.slice(lens)];
  return [...first, ...after.filter((e) => PLACED.has(e.type)), ...after.filter((e) => !PLACED.has(e.type))];
}

/** Leaves out effects at zero, and those this version does not know, so a project from a newer version still plays. */
export function stepsOf(effects: readonly Effect[]): Step[] {
  return inOrder(effects).flatMap(({ type, enabled, params }) => {
    const program = EFFECT_PROGRAMS[type];
    const all = { ...defaultParams(type), ...sanitizeParams(type, params) };
    const nowhere = PLACED.has(type) && !all.outside && !(Number(all.width) > 0 && Number(all.height) > 0);
    const gone = all.amount === 0 || nowhere || (type === 'local-color' && CORRECTED.every((key) => !all[key]));
    if (!enabled || !program || gone) return [];
    return [{ program, values: Object.assign((key: string) => Number(all[key]) || 0, { text: (key: string) => String(all[key] ?? '') }) }];
  });
}
