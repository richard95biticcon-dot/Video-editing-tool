/** Gaussian blur that costs about the same at any radius: large ones are worked out on a smaller copy. */
import type { Gpu, Layer2D, Shader, Texture } from './gpu';

const TAPS = 8;

const HALVE: Shader = {
  name: 'halve',
  source: `
uniform sampler2D uTex;
uniform vec2 uSize;
// The point where four pixels meet: one filtered read averages them all.
void main() { outColor = dithered(textureLod(uTex, floor(vPos) * 2.0 / uSize + 1.0 / uSize, 0.0)); }`,
};

const gauss = (name: string, out: string): Shader => ({
  name,
  source: `
uniform sampler2D uTex;
uniform vec2 uStep, uSize;
uniform vec2 uTap[${TAPS}];
uniform int uTaps;
void main() {
  vec2 uv = vPos / uSize;
  vec4 sum = textureLod(uTex, uv, 0.0) * uTap[0].y;
  for (int i = 1; i < uTaps; i++) {
    vec2 d = uStep * uTap[i].x / uSize;
    sum += (textureLod(uTex, uv + d, 0.0) + textureLod(uTex, uv - d, 0.0)) * uTap[i].y;
  }
  outColor = ${out};
}`,
});

const GAUSS = gauss('gaussian', 'dithered(sum)');
/** For numbers that are no colours: they may be below nothing and above white. */
const GAUSS_NUMBERS = gauss('gaussian of numbers', 'sum');

export const SMOOTH_GLSL = `
// Cubic B-spline in four reads. Enlarging a small blurred copy this way leaves no trace of its pixels.
vec4 smoothRead(sampler2D tex, vec2 at, vec2 size) {
  vec2 mid = floor(at - 0.5) + 0.5;
  vec2 f = at - mid, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f3 + 3.0 * f2 - 3.0 * f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 p0 = (mid - 1.0 + w1 / g0) / size, p1 = (mid + 1.0 + w3 / g1) / size;
  return (textureLod(tex, p0, 0.0) * g0.x + textureLod(tex, vec2(p1.x, p0.y), 0.0) * g1.x) * g0.y
    + (textureLod(tex, vec2(p0.x, p1.y), 0.0) * g0.x + textureLod(tex, p1, 0.0) * g1.x) * g1.y;
}
`;

const ENLARGE: Shader = {
  name: 'enlarge',
  source: `
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uShrink;
${SMOOTH_GLSL}
void main() { outColor = dithered(smoothRead(uTex, vPos / uShrink, uSize)); }`,
};

const STREAK: Shader = {
  name: 'streak',
  source: `
uniform sampler2D uTex;
uniform vec2 uStep, uSize;
uniform int uTaps;
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < uTaps; i++) sum += textureLod(uTex, (vPos + uStep * (float(i) - float(uTaps - 1) * 0.5)) / uSize, 0.0);
  outColor = dithered(sum / float(uTaps));
}`,
};

/** Weights for one direction, two pixels per read. Values are [distance, weight] pairs. */
function taps(sigma: number): { list: number[]; count: number } {
  const reach = Math.max(1, Math.min((TAPS - 1) * 2, Math.ceil(sigma * 3)));
  const weight = (i: number) => (i > reach ? 0 : Math.exp(-(i * i) / (2 * sigma * sigma)));
  const list = [0, 1];
  let total = 1;
  for (let i = 1; i <= reach; i += 2) {
    const [a, b] = [weight(i), weight(i + 1)];
    list.push(i + b / (a + b), a + b);
    total += 2 * (a + b);
  }
  return { list: list.map((v, i) => (i % 2 ? v / total : v)), count: list.length / 2 };
}

/** How many times to halve before blurring. */
export const halvings = (sigma: number, width: number, height: number): number => Math.max(0, Math.min(Math.floor(Math.log2(sigma / 1.7)), Math.floor(Math.log2(Math.min(width, height) / 8))));

/** Both directions of a blur, drawn at the size of the picture. */
function twice(gpu: Gpu, shader: Shader, source: Texture, sigma: number): Layer2D {
  const { list, count } = taps(sigma);
  let current: Layer2D | null = null;
  for (const step of [[1, 0], [0, 1]]) {
    const from: Texture = current?.texture ?? source;
    const next = gpu.pass(shader, from, { uTex: from, uSize: [from.width, from.height], uStep: step, uTap: list, uTaps: count });
    gpu.release(current);
    current = next;
  }
  return current!;
}

/** Blurs a table of numbers, such as movements. The target keeps them only where it is made of half floats. */
export const blurNumbers = (gpu: Gpu, source: Texture, sigma: number): Layer2D => twice(gpu, GAUSS_NUMBERS, source, sigma);

/** A blurred copy at 1/2^steps of the size. `sigma` is in pixels of the source. */
export function blurSmall(gpu: Gpu, source: Texture, sigma: number, steps: number): Layer2D {
  let current: Layer2D | null = null;
  for (let i = 0; i < steps; i++) {
    const from: Texture = current?.texture ?? source;
    const half = gpu.acquire(Math.ceil(from.width / 2), Math.ceil(from.height / 2));
    gpu.draw(HALVE, half, { uTex: from, uSize: [from.width, from.height] });
    gpu.release(current);
    current = half;
  }
  // Halving and enlarging blur a little themselves. Taking that off keeps an animated radius free of jumps between sizes.
  const scale = 2 ** steps;
  const own = (0.25 * (scale * scale - 1)) / 3 + (steps ? (scale * scale) / 3 : 0);
  const out = twice(gpu, GAUSS, current?.texture ?? source, Math.sqrt(Math.max(0.05, sigma * sigma - own)) / scale);
  gpu.release(current);
  return out;
}

/** Blurs into a new target of the same size. The source is left alone. */
export function blur(gpu: Gpu, source: Texture, sigma: number): Layer2D {
  const steps = halvings(sigma, source.width, source.height);
  const small = blurSmall(gpu, source, Math.max(0.05, sigma), steps);
  if (!steps) return small;
  const out = gpu.pass(ENLARGE, source, { uTex: small.texture, uSize: [small.width, small.height], uShrink: 2 ** steps });
  gpu.release(small);
  return out;
}

const along = (gpu: Gpu, source: Texture, x: number, y: number, taps: number): Layer2D =>
  gpu.pass(STREAK, source, { uTex: source, uSize: [source.width, source.height], uStep: [x / taps, y / taps], uTaps: taps });

/** Smears evenly along a line, like a camera that moved while the shutter was open. Two passes multiply into one long, gapless one. */
export function streak(gpu: Gpu, source: Texture, x: number, y: number): Layer2D {
  const taps = Math.max(1, Math.min(18, Math.ceil(Math.sqrt(Math.hypot(x, y)))));
  const fine = along(gpu, source, x / taps, y / taps, taps);
  const out = along(gpu, fine.texture, x, y, taps);
  gpu.release(fine);
  return out;
}
