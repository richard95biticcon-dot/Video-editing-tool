/** Shader code shared by effects and transitions. */

/**
 * Noise from whole-number hashing. The usual sine trick gives different patterns on different graphics cards, and a frame
 * has to come out the same everywhere, every time.
 */
export const NOISE_GLSL = `
uint scramble(uint v) {
  v = v * 747796405u + 2891336453u;
  v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (v >> 22u) ^ v;
}
float rand(ivec3 p) { return float(scramble(uint(p.x) + scramble(uint(p.y) + scramble(uint(p.z)))) >> 8u) / 16777215.0; }
float rand(int x, int seed) { return rand(ivec3(x, 0, seed)); }

// Smooth, 0..1.
float noise(vec2 p, int seed) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 c = ivec2(i);
  return mix(
    mix(rand(ivec3(c, seed)), rand(ivec3(c + ivec2(1, 0), seed)), f.x),
    mix(rand(ivec3(c + ivec2(0, 1), seed)), rand(ivec3(c + ivec2(1, 1), seed)), f.x), f.y);
}

float clouds(vec2 p, int seed) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += noise(p, seed + i * 17) * size;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    size *= 0.5;
  }
  return sum / 0.96875;
}
`;

/** What each colour adds to brightness. A name for the text, because one shader may get it from two snippets. */
export const LUMA_GLSL = `
#ifndef LUMA
#define LUMA vec3(0.2126, 0.7152, 0.0722)
#endif
`;

export const COLOR_GLSL = `${LUMA_GLSL}
float luma(vec3 c) { return dot(c, LUMA); }
vec3 bare(vec4 c) { return c.rgb / max(c.a, 1e-4); }
vec3 hueColor(float degrees) { return clamp(abs(mod(degrees / 60.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
vec3 screen(vec3 a, vec3 b) { return a + b - a * b; }
// The direction of nothing is undefined, and graphics cards make a black or white dot of it.
float angleOf(vec2 d) { return dot(d, d) > 0.0 ? atan(d.y, d.x) : 0.0; }
`;

/** What every effect shader gets: the clip's picture so far, and where the clip's frame lies in it. All in pixels. */
export const SURFACE_GLSL = `
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec4 uFrame;
// 1 for the sides (left, top, right, bottom) where nothing lies past the picture. On the others it is mirrored.
uniform vec4 uEnds;
uniform float uPx, uTime;
uniform int uTick;
${COLOR_GLSL}
vec4 at(vec2 p) {
  vec4 past = vec4(lessThan(vec4(p, uSize - p), vec4(0.0)));
  return textureLod(uTex, p / uSize, 0.0) * (1.0 - min(1.0, dot(past, uEnds)));
}
vec2 toFrame(vec2 p) { return (p - uFrame.xy) / uFrame.zw; }
vec2 fromFrame(vec2 uv) { return uv * uFrame.zw + uFrame.xy; }
// 1 inside the clip's frame, with a soft pixel at its edge.
float within(vec2 p) {
  vec2 d = min(p - uFrame.xy, uFrame.xy + uFrame.zw - p);
  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);
}
`;
