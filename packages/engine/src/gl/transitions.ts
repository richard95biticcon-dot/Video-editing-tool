/**
 * Every transition in core's TRANSITIONS, by id. Each gets the outgoing and the incoming side as finished, canvas-sized
 * pictures and returns the mix. A side may be see-through, or missing at the start or end of a track.
 */
import { transitionDef, type Transition } from '@cutroom/core';
import { blur, streak } from './blur';
import { parseColor } from './color';
import { flow } from './flow';
import { COLOR_GLSL, NOISE_GLSL } from './glsl';
import type { Gpu, Layer2D, Shader, Texture, Uniforms } from './gpu';

export interface Mix {
  gpu: Gpu;
  /** Null when there is nothing on that side. */
  from: Texture | null;
  to: Texture | null;
  width: number;
  height: number;
  /** 0..1, eased. */
  progress: number;
  /** How much of the transition passes during one frame, for motion blur. */
  speed: number;
  /** Canvas pixels per reference pixel. */
  px: number;
  /** Seeds anything random: changes with every frame. */
  tick: number;
}

interface Settings {
  text(key: string): string;
  number(key: string): number;
}

type Run = (mix: Mix, settings: Settings) => Layer2D;
type Way = readonly [x: number, y: number];

const shader = (name: string, body: string): Shader => ({
  name,
  source: `
uniform sampler2D uFrom, uTo;
uniform vec2 uSize, uWay;
uniform float uProgress, uSpeed, uPx;
uniform bool uHasFrom;
uniform int uTick;
${COLOR_GLSL}${NOISE_GLSL}
vec4 from(vec2 p) { return textureLod(uFrom, p / uSize, 0.0); }
vec4 to(vec2 p) { return textureLod(uTo, p / uSize, 0.0); }
bool outside(vec2 p) { return any(lessThan(p, vec2(0.0))) || any(greaterThan(p, uSize)); }
// Length of the canvas in the direction things move.
float span() { return dot(abs(uWay), uSize); }
${body}`,
});

function pass(mix: Mix, use: Shader, uniforms: Uniforms = {}): Layer2D {
  const { from, to, width, height } = mix;
  return mix.gpu.pass(use, mix, {
    ...(from ? { uFrom: from } : {}), ...(to ? { uTo: to } : {}),
    uSize: [width, height], uProgress: mix.progress, uSpeed: mix.speed, uPx: mix.px, uTick: mix.tick, uHasFrom: Boolean(from),
    ...uniforms,
  });
}

const simple = (use: Shader, uniforms: (settings: Settings) => Uniforms = () => ({})): Run => (mix, settings) => pass(mix, use, uniforms(settings));

/** Reworks both sides first and mixes the results. */
function prepared(mix: Mix, change: (side: Texture, isNext: boolean) => Layer2D, use: Shader, uniforms: Uniforms = {}): Layer2D {
  const from = mix.from && change(mix.from, false);
  const to = mix.to && change(mix.to, true);
  const out = pass({ ...mix, from: from?.texture ?? null, to: to?.texture ?? null }, use, uniforms);
  mix.gpu.release(from);
  mix.gpu.release(to);
  return out;
}

/** Directions name where things move. */
const WAYS: Record<string, Way> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const wayOf = (settings: Settings): Way => WAYS[settings.text('direction')] ?? WAYS.left!;

/** Reads per pixel along the way of a moving picture. */
const STEPS = 16;

/**
 * For pictures that travel `screens` canvas lengths in all. The shader averages STEPS places the picture passes while the
 * shutter is open, half of each frame; smearing the pictures by one such step first leaves no trace of the single places.
 */
function travelling(mix: Mix, use: Shader, way: Way, screens: number, uniforms: Uniforms = {}): Layer2D {
  const step = ((way[0] ? mix.width : mix.height) * screens * mix.speed * 0.5) / STEPS;
  return prepared(mix, (side) => streak(mix.gpu, side, way[0] * step, way[1] * step), use, { uWay: way, uScreens: screens, ...uniforms });
}

const MOMENT_GLSL = `
uniform float uScreens;
// Progress at one of the moments the shutter is open for. Neighbouring pixels look at slightly different ones, which
// hides that there are only ${STEPS} where one picture ends and the other begins.
float moment(int i) {
  float n = fract(52.9829189 * fract(dot(floor(vPos), vec2(0.06711056, 0.00583715))));
  return clamp(uProgress + ((float(i) + n) / ${STEPS}.0 - 0.5) * uSpeed * 0.5, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------------
// Soft

const DISSOLVE = shader('dissolve', 'void main() { outColor = dithered(mix(from(vPos), to(vPos), uProgress)); }');

const DIP = shader('dip', `
uniform vec4 uColor;
void main() {
  vec4 a = from(vPos), b = to(vPos);
  vec4 full = vec4(uColor.rgb, 1.0) * uColor.a * max(a.a, b.a);
  float t = uProgress * 2.0;
  outColor = dithered(t < 1.0 ? mix(a, full, smoothstep(0.0, 0.92, t)) : mix(full, b, smoothstep(0.08, 1.0, t - 1.0)));
}`);

const THROUGH = shader('blur through', 'void main() { outColor = dithered(mix(from(vPos), to(vPos), smoothstep(0.25, 0.75, uProgress))); }');

const LIGHT_SWEEP = shader('light sweep', `
uniform sampler2D uGuide;
void main() {
  vec4 a = from(vPos), b = to(vPos);
  float light = luma(bare(textureLod(uGuide, vPos / uSize, 0.0))), soft = 0.35;
  float k = smoothstep(0.0, 1.0, clamp((uProgress * (1.0 + soft) - (1.0 - light)) / soft, 0.0, 1.0));
  vec4 c = mix(a, b, k);
  // The front of the sweep glows a little, as if the light itself carried the picture in.
  c.rgb = screen(c.rgb, bare(b) * k * (1.0 - k) * 1.1 * c.a);
  outColor = dithered(vec4(min(c.rgb, c.a), c.a));
}`);

/** Each picture is bent towards the other along the way things moved, so a head that jumped glides across the cut. */
const GLIDE = shader('smooth cut', `
uniform sampler2D uFlow;
// Four points in each direction in nine reads (Catmull and Rom). Reading between pixels in the simple way would soften the picture for as long as this lasts.
vec4 sharp(sampler2D tex, vec2 p) {
  p = clamp(p, vec2(0.5), uSize - 0.5);
  vec2 mid = floor(p - 0.5) + 0.5, f = p - mid;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (1.5 * f - 2.5), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (0.5 * f - 0.5);
  vec2 w[3] = vec2[3](w0, w1 + w2, w3), at[3] = vec2[3](mid - 1.0, mid + w2 / (w1 + w2), mid + 2.0);
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) sum += textureLod(tex, vec2(at[x].x, at[y].y) / uSize, 0.0) * w[x].x * w[y].y;
  return clamp(sum, 0.0, 1.0);
}
void main() {
  vec3 moved = textureLod(uFlow, vPos / uSize, 0.0).xyz;
  vec4 a = sharp(uFrom, vPos - uProgress * moved.xy * uSize), b = sharp(uTo, vPos + (1.0 - uProgress) * moved.xy * uSize);
  // Where they still differ, one shows something the other does not have. Both at once would be a ghost, so there it changes over within a frame or two.
  float k = mix(uProgress, smoothstep(0.42, 0.58, uProgress), smoothstep(0.02, 0.1, moved.z));
  vec4 c = mix(a, b, k);
  outColor = dithered(vec4(min(c.rgb, c.a), c.a));
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Wipe

const WIPE = shader('wipe', `
uniform float uSoft;
void main() {
  float along = dot(vPos / uSize - 0.5, uWay) + 0.5;
  float soft = max(uSoft, 1.0 / span());
  float edge = uProgress * (1.0 + soft) - soft * 0.5;
  outColor = dithered(mix(from(vPos), to(vPos), 1.0 - smoothstep(edge - soft * 0.5, edge + soft * 0.5, along)));
}`);

const IRIS = shader('iris', `
void main() {
  float r = length(vPos - uSize * 0.5);
  float edge = uProgress * (length(uSize) * 0.5 + 2.0);
  vec4 a = from(vPos);
  // The outgoing picture darkens towards the opening, so the circle reads as a hole in it.
  a.rgb *= 1.0 - 0.45 * exp(-max(r - edge, 0.0) / (26.0 * uPx)) * smoothstep(0.0, 0.08, uProgress);
  outColor = dithered(mix(a, to(vPos), clamp(edge - r + 0.5, 0.0, 1.0)));
}`);

const CLOCK = shader('clock wipe', `
void main() {
  vec2 d = vPos - uSize * 0.5;
  // Distance to the moving hand in pixels, counted clockwise from twelve.
  float ahead = (mod(angleOf(vec2(-d.y, d.x)), 6.28318) - uProgress * 6.28318) * length(d);
  vec4 a = from(vPos);
  a.rgb *= 1.0 - 0.3 * exp(-max(ahead, 0.0) / (22.0 * uPx)) * smoothstep(0.0, 0.05, uProgress);
  outColor = dithered(mix(a, to(vPos), clamp(0.5 - ahead, 0.0, 1.0)));
}`);

const DOORS = shader('doors', `
${MOMENT_GLSL}
void main() {
  vec2 middle = uSize * 0.5;
  float side = dot(vPos - middle, uWay);
  vec4 door = vec4(0.0);
  for (int i = 0; i < ${STEPS}; i++) {
    float open = moment(i) * span() * 0.5;
    door += from(vPos - uWay * sign(side) * open) * clamp(abs(side) - open + 0.5, 0.0, 1.0);
  }
  door /= ${STEPS}.0;
  // The next shot waits a little further back and in the shade of the doors.
  vec4 room = to(middle + (vPos - middle) * mix(0.94, 1.0, uProgress));
  float gap = uProgress * span() * 0.5 - abs(side);
  if (uHasFrom) room.rgb *= mix(0.62, 1.0, uProgress) * (1.0 - 0.5 * exp(-max(gap, 0.0) / (30.0 * uPx)) * (1.0 - uProgress));
  outColor = dithered(door + room * (1.0 - door.a));
}`);

// ---------------------------------------------------------------------------------------------------------------------
// Move

const PUSH = shader('push', `
${MOMENT_GLSL}
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${STEPS}; i++) {
    vec2 a = vPos - uWay * span() * moment(i);
    sum += outside(a) ? to(a + uWay * span()) : from(a);
  }
  outColor = dithered(sum / ${STEPS}.0);
}`);

const SLIDE = shader('slide', `
${MOMENT_GLSL}
void main() {
  vec4 b = vec4(0.0);
  for (int i = 0; i < ${STEPS}; i++) {
    vec2 p = vPos + uWay * span() * (1.0 - moment(i));
    if (!outside(p)) b += to(p);
  }
  b /= ${STEPS}.0;
  // The covered picture gives way a little and falls into shade, which puts it behind.
  vec4 a = from(vPos - uWay * span() * 0.22 * uProgress);
  float gap = dot(vPos - uSize * 0.5, uWay) - (uProgress - 0.5) * span();
  a.rgb *= (1.0 - 0.4 * uProgress) * (1.0 - 0.45 * exp(-max(gap, 0.0) / (34.0 * uPx)) * smoothstep(0.0, 0.06, uProgress));
  outColor = dithered(b + a * (1.0 - b.a));
}`);

/** One picture scaled and turned around the middle, smeared along the way it moves. */
const WHIRL: Shader = {
  name: 'whirl',
  source: `
uniform sampler2D uTex;
uniform vec2 uSize, uMove, uSmear;
void main() {
  vec2 d = vPos - uSize * 0.5;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    float t = (float(i) + 0.5) / 16.0 - 0.5;
    float a = uMove.y + uSmear.y * t, k = exp(-uMove.x - uSmear.x * t);
    // Past the edge the picture is mirrored, so no gap ever opens.
    sum += textureLod(uTex, (uSize * 0.5 + mat2(cos(a), -sin(a), sin(a), cos(a)) * d * k) / uSize, 0.0);
  }
  outColor = dithered(sum / 16.0);
}`,
};

/** [natural logarithm of the scale, clockwise turn in radians]. */
type Whirl = [scale: number, angle: number];

function whirl({ gpu, width, height }: Mix, picture: Texture, move: Whirl, smear: Whirl): Layer2D {
  const uSize = [width, height];
  const fine = gpu.pass(WHIRL, picture, { uTex: picture, uSize, uMove: move, uSmear: [smear[0] / 16, smear[1] / 16] });
  const out = gpu.pass(WHIRL, picture, { uTex: fine.texture, uSize, uSmear: smear });
  gpu.release(fine);
  return out;
}

const HANDOVER = shader('hand over', 'void main() { outColor = dithered(mix(from(vPos), to(vPos), smoothstep(0.41, 0.59, uProgress))); }');

/** Speeds up into the cut and slows down out of it at the same rate, so both halves read as one move. */
const whirling = (scale: [from: number, to: number], angle: number): Run => (mix) =>
  prepared(mix, (side, isNext) => {
    const t = isNext ? mix.progress - 1 : mix.progress;
    const pace = 2 * Math.abs(t) * mix.speed * 0.8;
    const way = isNext ? -1 : 1;
    return whirl(mix, side, [t * t * scale[isNext ? 1 : 0], way * t * t * angle], [pace * scale[0], pace * angle]);
  }, HANDOVER);

// ---------------------------------------------------------------------------------------------------------------------
// Energy

/** The camera sweeps along a row of pictures: this one, a reflection of each side to hide the join, then the next one. */
const WHIP = shader('whip pan', `
${MOMENT_GLSL}
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${STEPS}; i++) {
    vec2 p = vPos - uWay * span() * uScreens * moment(i);
    float place = step(0.0, uWay.x + uWay.y) - dot(p, uWay) / span();
    sum += place < 2.0 ? from(p) : to(p + uWay * span() * uScreens);
  }
  outColor = dithered(sum / ${STEPS}.0);
}`);

const WHITE_HIT = shader('flash cut', `
void main() {
  bool next = uProgress >= 0.5;
  vec4 a = from(vPos), b = to(vPos), c = next ? b : a;
  // White for long enough around the cut to be seen even when the whole flash lasts six frames; it fades slower than it comes.
  float light = 1.0 - smoothstep(0.12, 1.0, abs(uProgress * 2.0 - 1.0));
  if (!next) light *= light;
  // A real flash overexposes the picture before it turns white.
  vec3 lit = min(bare(c) * (1.0 + light * 2.5), 1.0);
  float alpha = max(c.a, max(a.a, b.a) * light);
  outColor = dithered(vec4(mix(lit, vec3(1.0), smoothstep(0.15, 0.95, light)) * alpha, alpha));
}`);

const TEAR = shader('glitch cut', `
void main() {
  vec2 uv = vPos / uSize;
  float power = sin(uProgress * 3.14159);
  float shift = 0.0, late = 0.0;
  for (int i = 0; i < 3; i++) {
    float rows = 6.0 * pow(2.6, float(i));
    int row = int(floor(uv.y * rows + rand(uTick, 10 + i) * 5.0));
    if (rand(ivec3(row, uTick, 20 + i)) < 0.55 * power) shift += (rand(ivec3(row, uTick, 30 + i)) - 0.5) * 0.7 / float(i + 1);
    late += (rand(ivec3(row, uTick / 2, 40 + i)) - 0.5) * 0.45;
  }
  ivec2 cell = ivec2(floor(uv * vec2(7.0, 12.0 * uSize.y / uSize.x)));
  float odd = rand(ivec3(cell, uTick));
  // Strips and blocks change over at different moments, so both shots are on screen torn into each other.
  bool next = uProgress + (late + (odd - 0.5) * 0.35) * power > 0.5;
  vec2 p = vPos - vec2(shift * power * uSize.x, 0.0);
  if (odd < 0.12 * power) p += (vec2(rand(ivec3(cell, uTick + 5)), rand(ivec3(cell, uTick + 6))) - 0.5) * uSize * vec2(0.4, 0.15);
  vec2 split = vec2((5.0 + 34.0 * rand(uTick, 50)) * uPx * power, 0.0);
  vec4 r = next ? to(p - split) : from(p - split), g = next ? to(p) : from(p), b = next ? to(p + split) : from(p + split);
  float alpha = max(g.a, max(r.a, b.a));
  vec3 rgb = bare(vec4(r.r, g.g, b.b, alpha));
  if (odd > 1.0 - 0.03 * power) rgb = 1.0 - rgb.gbr;
  else if (odd > 1.0 - 0.07 * power) rgb = floor(rgb * 3.0 + 0.5) / 3.0 * vec3(0.4, 1.0, 1.05);
  rgb *= 1.0 - 0.2 * power * step(0.5, fract(vPos.y / (6.0 * uPx))) * min(1.0, uPx * 1.6);
  outColor = dithered(vec4(clamp(rgb, 0.0, 1.0) * alpha, alpha));
}`);

const BURN = shader('film burn', `
void main() {
  vec2 uv = vPos / uSize, q = vPos / min(uSize.x, uSize.y);
  float t = uProgress, power = sin(t * 3.14159);
  // Two clouds of light drifting at different speeds have the soft, uneven edge of light leaking onto film.
  float broad = clouds(q * 0.85 + vec2(-t * 1.5, t * 0.5), 3);
  float fine = clouds(q * 2.3 + vec2(-t * 2.6, -t * 0.9), 8);
  float d = uv.x + (uv.y - 0.5) * 0.4 + (broad - 0.5) * 1.1 + (fine - 0.5) * 0.28 - mix(-0.75, 1.75, t);
  // The front crosses the frame, and at the middle it covers everything while the shots change behind it.
  float heat = (exp(-d * d * 3.2) * smoothstep(0.0, 0.35, power) * 0.85 + power * power * power * power * 0.62) * (0.45 + 1.1 * fine);
  vec4 c = mix(from(vPos), to(vPos), 1.0 - smoothstep(-0.1, 0.1, d + (0.5 - t) * 0.8));
  vec3 light = vec3(0.82, 0.09, 0.02) * smoothstep(0.02, 0.45, heat);
  light = mix(light, vec3(1.0, 0.4, 0.05), smoothstep(0.3, 0.75, heat));
  light = mix(light, vec3(1.0, 0.76, 0.3), smoothstep(0.65, 1.1, heat));
  light = mix(light, vec3(1.0, 0.96, 0.84), smoothstep(1.05, 1.5, heat));
  // The film itself goes orange and fades before the light covers it.
  vec3 film = bare(c) * mix(vec3(1.0), vec3(1.0, 0.5, 0.2), smoothstep(0.0, 0.6, heat)) * (1.0 - 0.75 * smoothstep(0.45, 1.0, heat));
  outColor = dithered(vec4(screen(film, light) * c.a, c.a));
}`);

const BLOCKS = shader('pixel melt', `
void main() {
  float power = sin(uProgress * 3.14159);
  // Sizes double from step to step, like a picture losing resolution.
  float cell = max(1.0, exp2(floor(power * 6.999)) * 1.8 * uPx);
  vec2 middle = uSize * 0.5, id = floor((vPos - middle) / cell);
  vec4 a = vec4(0.0), b = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    vec2 p = clamp(middle + (id + (vec2(i & 3, i >> 2) + 0.5) / 4.0) * cell, vec2(0.5), uSize - 0.5);
    a += from(p);
    b += to(p);
  }
  // Blocks change over one by one around the middle.
  float k = smoothstep(0.0, 0.12, (uProgress - 0.5) * 1.9 + 0.5 - rand(ivec3(ivec2(id), 4)) * 0.9);
  outColor = dithered(mix(a, b, k) / 16.0);
}`);

const TRANSITION_PROGRAMS: Record<string, Run> = {
  dissolve: simple(DISSOLVE),
  dip: simple(DIP, (settings) => ({ uColor: parseColor(settings.text('color')) })),
  blur: (mix) => prepared(mix, (side) => blur(mix.gpu, side, 34 * mix.px * Math.sin(Math.PI * mix.progress)), THROUGH),
  luma: (mix) => {
    const side = mix.to ?? mix.from;
    const guide = side && blur(mix.gpu, side, 7 * mix.px);
    const out = pass(mix, LIGHT_SWEEP, guide ? { uGuide: guide.texture } : {});
    mix.gpu.release(guide);
    return out;
  },
  smooth: (mix) => {
    const moved = mix.from && mix.to && flow(mix.gpu, mix.from, mix.to, mix.progress);
    const out = moved ? pass(mix, GLIDE, { uFlow: moved.texture }) : pass(mix, DISSOLVE);
    mix.gpu.release(moved);
    return out;
  },

  wipe: simple(WIPE, (settings) => ({ uWay: wayOf(settings), uSoft: settings.number('softness') })),
  iris: simple(IRIS),
  clock: simple(CLOCK),
  doors: (mix, settings) => travelling(mix, DOORS, settings.text('direction') === 'vertical' ? [0, 1] : [1, 0], 0.5),

  push: (mix, settings) => travelling(mix, PUSH, wayOf(settings), 1),
  slide: (mix, settings) => travelling(mix, SLIDE, wayOf(settings), 1),
  zoom: whirling([1.5, -1.5], 0),
  spin: whirling([0.35, 0.35], Math.PI * 0.9),

  whip: (mix, settings) => travelling(mix, WHIP, wayOf(settings), 3),
  flash: simple(WHITE_HIT),
  glitch: simple(TEAR),
  burn: simple(BURN),
  pixel: simple(BLOCKS),
};

/** Null for a transition this version does not know. */
export function transitionMix({ type, params }: Transition, mix: Mix): Layer2D | null {
  const run = TRANSITION_PROGRAMS[type];
  if (!run) return null;
  const value = (key: string) => params[key] ?? transitionDef(type)?.params.find((p) => p.key === key)?.default;
  return run(mix, { text: (key) => String(value(key) ?? ''), number: (key) => Number(value(key)) || 0 });
}
