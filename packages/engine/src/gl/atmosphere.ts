/**
 * What falls, floats and twinkles over a picture. Nothing is remembered from frame to frame: the frame is laid out in cells, several layers
 * deep, each cell holds at most one flake, and where that is follows from the time alone. So any frame can be drawn by itself, and a small
 * preview shows the same flakes as the export. A flake never leaves its cell, so one look per layer is enough.
 */

const SHARED = `
uniform float uAmount, uSpeed;
// Reference pixels from the middle of the clip's frame.
vec2 here() { return (vPos - uFrame.xy - uFrame.zw * 0.5) / uPx; }
// The more there is, the more cells have something in them. What is new comes up softly.
float filled(ivec3 id) { return clamp((uAmount * 1.12 - rand(id)) * 9.0, 0.0, 1.0); }
// Smaller than a pixel it would flicker: then it is a pixel, and fainter by as much.
vec2 shownSize(float size) { float real = max(size, 0.8 / uPx); return vec2(real, (size * size) / (real * real)); }
vec3 lit(vec4 c, vec3 light) { return screen(bare(c), 1.0 - exp(-light)) * c.a; }
`;

/** Columns that fall at speeds of their own. Gives the place in the cell in reference pixels from its middle, and which cell it is. */
const FALLING = `
vec2 falling(vec2 p, float cell, float speed, float wind, int layer, out ivec3 id) {
  vec2 q = vec2(p.x - wind * speed * uTime + float(layer) * 137.0, p.y);
  int column = int(floor(q.x / cell));
  float own = rand(ivec3(column, 71, layer));
  q.y -= speed * (0.78 + 0.44 * own) * uTime + own * cell * 7.0;
  id = ivec3(column, int(floor(q.y / cell)), layer);
  return (fract(q / cell) - 0.5) * cell;
}
// Somewhere in the cell, swaying a little.
vec2 seat(ivec3 id, float cell, float room, float sway) {
  float phase = rand(id + ivec3(0, 0, 40)) * 6.2832;
  vec2 at = (vec2(rand(id + ivec3(0, 0, 20)), rand(id + ivec3(0, 0, 30))) - 0.5) * 2.0 * room * cell;
  return at + vec2(sin(uTime * (0.7 + rand(id + ivec3(0, 0, 50))) + phase), 0.0) * sway * cell;
}
`;

export const SNOW = `
uniform float uFlake, uWind;
uniform vec3 uColor;
${SHARED}${FALLING}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  float clear = 1.0;
  for (int i = 0; i < 10; i++) {
    // Far flakes are many, small and slow. Near ones are few, large, quick and out of focus.
    float near = float(i) / 9.0;
    float cell = mix(74.0, 430.0, near * near) * max(1.0, uFlake * 0.6 + 0.4);
    vec2 size = shownSize(mix(2.3, 21.0, pow(near, 1.8)) * uFlake);
    ivec3 id;
    vec2 d = falling(p, cell, mix(75.0, 400.0, near) * uSpeed, uWind, i, id) - seat(id, cell, 0.24, 0.1);
    float soft = mix(0.75, 0.95, near);
    float flake = 1.0 - smoothstep(size.x * (1.0 - soft), size.x * 1.15, length(d));
    clear *= 1.0 - flake * size.y * filled(id) * mix(0.95, 0.5, near) * (0.6 + 0.4 * rand(id + ivec3(0, 0, 60)));
  }
  outColor = dithered(vec4(mix(c.rgb, uColor * c.a, 1.0 - clear), c.a));
}`;

export const RAIN = `
uniform vec2 uLean;
${SHARED}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  vec2 leaned = vec2(p.x * uLean.x + p.y * uLean.y, p.y * uLean.x - p.x * uLean.y);
  float clear = 1.0;
  for (int i = 0; i < 9; i++) {
    float near = float(i) / 8.0;
    vec2 cell = vec2(mix(26.0, 118.0, near), mix(430.0, 1150.0, near));
    vec2 q = leaned + vec2(float(i) * 71.0, 0.0);
    int column = int(floor(q.x / cell.x));
    float own = rand(ivec3(column, 71, i));
    q.y -= mix(1500.0, 3100.0, near) * uSpeed * (0.85 + 0.3 * own) * uTime + own * cell.y * 7.0;
    ivec3 id = ivec3(column, int(floor(q.y / cell.y)), i);
    vec2 d = (fract(q / cell) - 0.5) * cell;
    d.x -= (rand(id + ivec3(0, 0, 20)) - 0.5) * 0.6 * cell.x;
    float half_ = cell.y * mix(0.07, 0.16, rand(id + ivec3(0, 0, 30)));
    vec2 wide = shownSize(mix(0.8, 1.9, near));
    // A drop is brighter in front, where it falls, and fades behind.
    float along = clamp((d.y + half_) / (2.0 * half_), 0.0, 1.0);
    float streak = (1.0 - smoothstep(wide.x * 0.3, wide.x * 1.3, abs(d.x))) * step(abs(d.y), half_) * along * (1.0 - smoothstep(0.94, 1.0, along));
    clear *= 1.0 - streak * sqrt(wide.y) * filled(id) * mix(0.26, 0.5, near);
  }
  // Rain takes a little light and colour out of what lies behind it.
  vec3 dull = mix(bare(c), vec3(luma(c.rgb)) * vec3(0.94, 1.0, 1.06), 0.22 * uAmount) * (1.0 - 0.1 * uAmount);
  outColor = dithered(vec4(mix(min(dull, 1.0), vec3(0.9, 0.95, 1.0), 1.0 - clear) * c.a, c.a));
}`;

export const CONFETTI = `
uniform float uPiece;
uniform vec3 uColors[5];
${SHARED}${FALLING}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  vec3 seen = bare(c);
  for (int i = 0; i < 8; i++) {
    float near = float(i) / 7.0;
    float piece = mix(7.0, 21.0, near) * uPiece;
    float cell = max(mix(120.0, 340.0, near), piece * 5.0);
    ivec3 id;
    vec2 d = falling(p, cell, mix(170.0, 560.0, near) * uSpeed, 0.0, i, id) - seat(id, cell, 0.13, 0.14);
    float spin = (rand(id + ivec3(0, 0, 70)) - 0.5) * 9.0 * uTime * max(uSpeed, 0.25) + rand(id + ivec3(0, 0, 80)) * 6.2832;
    // Paper tumbles: seen from the side it is only a line, and its two faces catch the light differently.
    float face = cos((2.5 + 5.0 * rand(id + ivec3(0, 0, 90))) * uTime * max(uSpeed, 0.25) + spin);
    vec2 turned = vec2(d.x * cos(spin) + d.y * sin(spin), d.y * cos(spin) - d.x * sin(spin));
    vec2 room = vec2(piece, piece * 0.62 * max(abs(face), 0.06)) - abs(turned);
    float there = clamp(min(room.x, room.y) * uPx + 0.5, 0.0, 1.0) * step(0.5, filled(id));
    vec3 paper = uColors[int(rand(id + ivec3(0, 0, 100)) * 4.999)] * (0.9 + 0.2 * face);
    seen = mix(seen, clamp(paper, 0.0, 1.0), there);
  }
  outColor = dithered(vec4(seen * c.a, c.a));
}`;

export const SPARKLE = `
uniform float uStar;
uniform vec3 uColor;
${SHARED}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  vec3 light = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    float cell = mix(135.0, 350.0, float(i) / 6.0) * max(1.0, uStar);
    vec2 q = p / cell + float(i) * vec2(3.37, 5.71);
    ivec3 id = ivec3(ivec2(floor(q)), i);
    // Every time it lights up it is somewhere else.
    float clock = uTime * uSpeed * (0.5 + 0.7 * rand(id)) + rand(id + ivec3(0, 0, 10)) * 9.0;
    int turn = int(floor(clock));
    ivec3 now = id + ivec3(0, 0, 100 + turn * 7);
    float wave = sin(fract(clock) * 3.14159);
    float blink = wave * wave * wave * wave * filled(now);
    if (blink <= 0.0) continue;
    float large = rand(now + ivec3(0, 0, 1));
    float arm = mix(16.0, 58.0, large * large) * uStar * (0.6 + 0.4 * blink);
    vec2 d = (fract(q) - 0.5) * cell - (vec2(rand(now + ivec3(0, 0, 2)), rand(now + ivec3(0, 0, 3))) - 0.5) * 2.0 * max(0.0, cell * 0.5 - arm);
    vec2 thin = shownSize(arm * 0.05), a = abs(d), left = max(1.0 - a / arm, 0.0);
    float glint = left.x * left.x * exp(-a.y / thin.x) + left.y * left.y * exp(-a.x / thin.x);
    float middle = exp(-dot(d, d) / (arm * arm) * 70.0), halo = exp(-dot(d, d) / (arm * arm) * 11.0);
    light += blink * (mix(uColor, vec3(1.0), 0.6) * (glint * sqrt(thin.y) * 1.6 + middle * 3.0) + uColor * halo * 0.4);
  }
  outColor = dithered(vec4(lit(c, light), c.a));
}`;

export const LIGHTS = `
uniform float uDisc;
uniform vec3 uColor;
${SHARED}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  vec3 light = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float near = float(i) / 5.0;
    float cell = mix(230.0, 700.0, near) * uDisc;
    vec2 q = (p + vec2(sin(uTime * 0.13 * uSpeed + float(i)) * 60.0, mix(7.0, 24.0, near) * uSpeed * uTime)) / cell + float(i) * vec2(2.93, 4.17);
    ivec3 id = ivec3(ivec2(floor(q)), i);
    float radius = cell * mix(0.09, 0.19, rand(id + ivec3(0, 0, 10)));
    vec2 d = (fract(q) - 0.5) * cell - (vec2(rand(id + ivec3(0, 0, 20)), rand(id + ivec3(0, 0, 30))) - 0.5) * 2.0 * (cell * 0.5 - radius * 1.1);
    float r = length(d) / radius;
    // An out-of-focus point of light is an even disc, a little brighter along its rim.
    float edge = max(0.05, 1.2 / (radius * uPx));
    float disc = (1.0 - smoothstep(1.0 - edge, 1.0 + edge, r)) * (0.55 + 0.45 * smoothstep(0.55, 0.98, r));
    float breath = 0.62 + 0.38 * sin(uTime * uSpeed * (0.5 + 1.1 * rand(id + ivec3(0, 0, 40))) + rand(id + ivec3(0, 0, 50)) * 6.2832);
    // Not every bulb has quite the same colour.
    vec3 bulb = mix(uColor, uColor.brg, (rand(id + ivec3(0, 0, 60)) - 0.35) * 0.22);
    light += max(bulb, 0.0) * disc * breath * filled(id) * mix(1.15, 0.5, near);
  }
  outColor = dithered(vec4(lit(c, light), c.a));
}`;

export const EMBERS = `
uniform float uSpark;
uniform vec3 uColor;
${SHARED}${FALLING}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  vec3 light = vec3(0.0);
  // The fire is below: sparks go out on their way up.
  float warm = smoothstep(-0.25, 1.0, toFrame(vPos).y);
  for (int i = 0; i < 9; i++) {
    float near = float(i) / 8.0;
    float cell = mix(95.0, 330.0, near) * max(1.0, uSpark * 0.7);
    vec2 size = shownSize(mix(1.5, 6.0, near * near) * uSpark);
    ivec3 id;
    vec2 d = falling(vec2(p.x + sin(p.y * 0.006 + uTime * 0.9 + float(i)) * 16.0, -p.y), cell, mix(70.0, 330.0, near) * uSpeed, 0.05, i, id) - seat(id, cell, 0.2, 0.12);
    float flicker = 0.62 + 0.38 * sin(uTime * (7.0 + 9.0 * rand(id + ivec3(0, 0, 60))) + rand(id + ivec3(0, 0, 70)) * 6.2832);
    float far = dot(d, d) / (size.x * size.x);
    float there = filled(id) * flicker * size.y * clamp(warm * 1.7 - rand(id + ivec3(0, 0, 80)) * 0.7, 0.0, 1.0);
    light += there * (mix(uColor, vec3(1.0, 0.93, 0.7), 0.65) * exp(-far * 0.9) * 3.6 + uColor * exp(-far * 0.045) * 0.5);
  }
  outColor = dithered(vec4(lit(c, light), c.a));
}`;

export const DUST = `
uniform float uMote;
uniform vec3 uColor;
${SHARED}
void main() {
  vec4 c = at(vPos);
  vec2 p = here();
  vec3 light = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float near = float(i) / 8.0, way = float(i) * 2.4;
    float cell = mix(82.0, 360.0, near) * max(1.0, uMote * 0.6 + 0.4);
    vec2 size = shownSize(mix(1.6, 12.0, pow(near, 2.0)) * uMote);
    vec2 drift = vec2(cos(way), sin(way) * 0.6 + 0.25) * mix(7.0, 30.0, near) * uSpeed * uTime;
    vec2 q = (p - drift) / cell + float(i) * vec2(1.71, 6.13);
    ivec3 id = ivec3(ivec2(floor(q)), i);
    vec2 phase = vec2(rand(id + ivec3(0, 0, 40)), rand(id + ivec3(0, 0, 50))) * 6.2832;
    vec2 d = (fract(q) - 0.5 - (vec2(rand(id + ivec3(0, 0, 20)), rand(id + ivec3(0, 0, 30))) - 0.5) * 0.5 - sin(uTime * uSpeed * 0.5 + phase) * 0.09) * cell;
    // It shines while it turns towards the light.
    float turned = 0.5 + 0.5 * sin(uTime * uSpeed * (0.5 + 1.3 * rand(id + ivec3(0, 0, 60))) + phase.x);
    float shine = 0.25 + 0.75 * turned * turned;
    light += uColor * (1.0 - smoothstep(size.x * 0.1, size.x * 1.2, length(d))) * size.y * filled(id) * shine * mix(3.4, 0.85, sqrt(near));
  }
  outColor = dithered(vec4(lit(c, light), c.a));
}`;

export const MIST = `
uniform float uHeight;
uniform vec3 uColor;
${SHARED}
void main() {
  vec4 c = at(vPos);
  vec2 p = here() / 640.0;
  float t = uTime * uSpeed;
  float bank = clouds(p * vec2(1.0, 1.7) + vec2(-t * 0.11, t * 0.012) + 9.0, 3);
  float veil = clouds(p * vec2(1.8, 2.6) + vec2(t * 0.07, 4.0), 23);
  float thick = smoothstep(0.24, 0.78, bank * 0.62 + veil * 0.42);
  // It lies on the ground, with a ragged upper edge.
  float up = 1.0 - toFrame(vPos).y;
  float low = uHeight >= 1.0 ? 1.0 : 1.0 - smoothstep(uHeight * 0.35, uHeight * 1.05 + 0.02, up + (bank - 0.5) * 0.28);
  float cover = min(thick * low * uAmount * 1.25, 0.96);
  outColor = dithered(vec4(mix(c.rgb, uColor * c.a, cover), c.a));
}`;
