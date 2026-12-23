/**
 * Where things move between two pictures of the same scene, worked out anew for every frame. The answer is asked for at the
 * moment that is drawn, so both pictures can be read at the place it names and nothing has to be pushed forward.
 *
 * From a coarse copy to a finer one, each round compares both pictures as they are moved so far and corrects the movement
 * by what explains the rest best within a small window (Lucas and Kanade). It needs targets in half floats.
 */
import { blurNumbers, blurSmall } from './blur';
import type { Gpu, Layer2D, Shader, Texture } from './gpu';

/** Short side of the finest and the coarsest copy, in pixels. A mouth is still seen in the first, a whole head is a few pixels in the last. */
const FINEST = 270, COARSEST = 16;
/** Rounds per copy, from the finest on. The coarse ones cost next to nothing and find the large movements. */
const ROUNDS = [1, 2, 4];
/** Radius of the window, in pixels of the copy. */
const WINDOW = [2, 2, 3];

const READ_GLSL = `
uniform sampler2D uFrom, uTo, uFlow;
uniform vec2 uSize;
uniform float uProgress;
vec4 read(sampler2D tex, vec2 p) { return textureLod(tex, clamp(p, vec2(0.5), uSize - 0.5) / uSize, 0.0); }
`;

const TERMS_GLSL = `
${READ_GLSL}
vec4 rest, alongX, alongY;
float trust;
void compare() {
  vec2 v = textureLod(uFlow, vPos / uSize, 0.0).xy * uSize;
  vec2 a = vPos - uProgress * v, b = vPos + (1.0 - uProgress) * v;
  vec2 x = vec2(1.0, 0.0), y = vec2(0.0, 1.0);
  rest = read(uTo, b) - read(uFrom, a);
  alongX = ((1.0 - uProgress) * (read(uTo, b + x) - read(uTo, b - x)) + uProgress * (read(uFrom, a + x) - read(uFrom, a - x))) * 0.5;
  alongY = ((1.0 - uProgress) * (read(uTo, b + y) - read(uTo, b - y)) + uProgress * (read(uFrom, a + y) - read(uFrom, a - y))) * 0.5;
  // What looks nothing alike says little about movement: a hand that is only in one of them, a light that went on.
  trust = 16.0 * 0.03 / sqrt(dot(rest, rest) + 0.0009);
}
`;

const SHAPE: Shader = { name: 'flow, detail', source: `${TERMS_GLSL} void main() { compare(); outColor = vec4(dot(alongX, alongX), dot(alongX, alongY), dot(alongY, alongY), 1.0) * trust; }` };
const PULL: Shader = { name: 'flow, difference', source: `${TERMS_GLSL} void main() { compare(); outColor = vec4(dot(alongX, rest), dot(alongY, rest), 0.0, 1.0) * trust; }` };

const CORRECT: Shader = {
  name: 'flow, correction',
  source: `
uniform sampler2D uFlow, uShape, uPull;
uniform vec2 uSize;
void main() {
  vec2 at = vPos / uSize;
  // The small amount added keeps plain surfaces still, where any movement would explain the picture equally well.
  vec3 s = textureLod(uShape, at, 0.0).xyz + vec3(1.0, 0.0, 1.0) * 0.0032;
  vec2 r = textureLod(uPull, at, 0.0).xy;
  vec2 d = -vec2(s.z * r.x - s.y * r.y, s.x * r.y - s.y * r.x) / (s.x * s.z - s.y * s.y);
  d *= min(1.0, 1.5 / max(length(d), 0.0001));
  outColor = vec4(textureLod(uFlow, at, 0.0).xy + d / uSize, 0.0, 1.0);
}`,
};

/** The finished answer, with what is still different between both pictures beside it. */
const JUDGE: Shader = { name: 'flow, rest', source: `${TERMS_GLSL} void main() { compare(); outColor = vec4(textureLod(uFlow, vPos / uSize, 0.0).xy, dot(abs(rest), vec4(0.25)), 1.0); }` };

/** The picture in smaller and smaller copies, the finest first. */
function copies(gpu: Gpu, picture: Texture): Layer2D[] {
  const halved = Math.max(0, Math.round(Math.log2(Math.min(picture.width, picture.height) / FINEST)));
  const out = [blurSmall(gpu, picture, 0.65 * 2 ** halved, halved)];
  for (let last = out[0]!; Math.min(last.width, last.height) > COARSEST * 1.6; out.push(last)) last = blurSmall(gpu, last.texture, 1.3, 1);
  return out;
}

/**
 * xy: how far a place travels from the first picture to the second, in fractions of the picture. z: how much the two still
 * differ there, 0 to 1. Null when this graphics card cannot work it out.
 */
export function flow(gpu: Gpu, from: Texture, to: Texture, progress: number): Layer2D | null {
  if (!gpu.precise) return null;
  const a = copies(gpu, from), b = copies(gpu, to);
  let moved = gpu.acquire(a.at(-1)!.width, a.at(-1)!.height);
  gpu.clear(moved);
  for (let level = a.length - 1; level >= 0; level--) {
    const like = a[level]!;
    const size = { uSize: [like.width, like.height] };
    for (let round = ROUNDS[Math.min(level, ROUNDS.length - 1)]!; round > 0; round--) {
      const given = { ...size, uFrom: like.texture, uTo: b[level]!.texture, uFlow: moved.texture, uProgress: progress };
      const [shape, pull] = [SHAPE, PULL].map((terms) => {
        const raw = gpu.pass(terms, like, given);
        const soft = blurNumbers(gpu, raw.texture, WINDOW[Math.min(level, WINDOW.length - 1)]!);
        gpu.release(raw);
        return soft;
      }) as [Layer2D, Layer2D];
      const better = gpu.pass(CORRECT, like, { ...size, uFlow: moved.texture, uShape: shape.texture, uPull: pull.texture });
      for (const used of [shape, pull, moved]) gpu.release(used);
      moved = blurNumbers(gpu, better.texture, 1);
      gpu.release(better);
    }
  }
  const [like, other] = [a[0]!, b[0]!];
  const raw = gpu.pass(JUDGE, like, { uSize: [like.width, like.height], uFrom: like.texture, uTo: other.texture, uFlow: moved.texture, uProgress: progress });
  const out = blurNumbers(gpu, raw.texture, 1);
  for (const used of [...a, ...b, moved, raw]) gpu.release(used);
  return out;
}
