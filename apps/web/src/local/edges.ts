/**
 * Turns a hard yes-or-no cutout into one with soft edges. Along the outline a picture mixes the colours of both sides. Knowing
 * those two colours tells how much of each is in a pixel, and lets the backdrop's share be taken out of it.
 */
import { boxMean, extreme, type Picture } from './pixels';

export interface Cut {
  /** The picture averaged down by `factor`; the decision below was made on this size. */
  small: Picture;
  factor: number;
  /** 1 where the backdrop is taken away. */
  gone: Uint8Array;
  /** How much of each small pixel is kept as far as its place tells, 0..1. Absent: worked out from `gone`. */
  shape?: Float32Array;
  /** Red, green, blue of the backdrop, for places where none of it is visible next to the outline. */
  empty?: Float32Array;
  /** Usual unevenness of the backdrop in levels. */
  noise: number;
  /** Strength of the shadow to keep per small pixel, 0..1. */
  shadow?: Float32Array;
}

/** How far into the product a soft edge may reach, in small pixels. */
const DEEPEST = 12;
/** Backdrop pixels this close to the outline may still hold a trace of the product. */
const OUTSIDE = 2.5;
/** This far inside, a pixel shows nothing but the product. */
const INSIDE = 7;
/** A hair stands out from the backdrop by at least this many levels where it fills the whole pixel. */
const FAINT = 60;

/** What was measured for every pixel of the outline, by pixel index. */
interface Outline {
  /** The closest pixel of the outline for everything near it, or -1. */
  owner: Int32Array;
  /** How far away that is. */
  far: Float32Array;
  /** The two colours that mix there: red, green, blue. */
  front: Float32Array;
  back: Float32Array;
  /** The product's colour further inside, and how sure it is that a tint of the backdrop on top of it does not belong there. */
  inner: Float32Array;
  tinted: Float32Array;
  /** Pixels from the outline inwards until the product stands alone. */
  soft: Float32Array;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ramp = (from: number, to: number, v: number): number => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

function sample({ width, height, data }: Picture, x: number, y: number, out: Float32Array): void {
  const cx = Math.min(width - 1.001, Math.max(0, x));
  const cy = Math.min(height - 1.001, Math.max(0, y));
  const x0 = cx | 0;
  const y0 = cy | 0;
  const fx = cx - x0;
  const fy = cy - y0;
  const right = x0 + 1 < width ? 4 : 0;
  const down = y0 + 1 < height ? width * 4 : 0;
  const i = (y0 * width + x0) * 4;
  for (let c = 0; c < 3; c++) {
    const top = data[i + c]! * (1 - fx) + data[i + right + c]! * fx;
    const bottom = data[i + down + c]! * (1 - fx) + data[i + down + right + c]! * fx;
    out[c] = top * (1 - fy) + bottom * fy;
  }
}

const apart = (a: ArrayLike<number>, b: ArrayLike<number>, ai = 0, bi = 0): number => Math.sqrt(((a[ai]! - b[bi]!) ** 2 + (a[ai + 1]! - b[bi + 1]!) ** 2 + (a[ai + 2]! - b[bi + 2]!) ** 2) / 3);

/** How far a colour is from grey, in levels. */
const hueOf = ([r = 0, g = 0, b = 0]: Float32Array): number => {
  const gray = (r + g + b) / 3;
  return Math.sqrt(((r - gray) ** 2 + (g - gray) ** 2 + (b - gray) ** 2) / 3);
};

/**
 * Takes the light that a coloured backdrop throws onto the rim out of a colour. Only the hue decides, so shading and texture
 * stay, and a colour that is much more than a tint belongs to the product.
 */
function untint(color: Float32Array, ground: Float32Array, inner: Float32Array, strength: number): void {
  const gc = (color[0]! + color[1]! + color[2]!) / 3;
  const gg = (ground[0]! + ground[1]! + ground[2]!) / 3;
  const gi = (inner[0]! + inner[1]! + inner[2]!) / 3;
  let along = 0;
  let square = 0;
  let size = 0;
  for (let c = 0; c < 3; c++) {
    const from = inner[c]! - gi;
    const to = ground[c]! - gg - from;
    along += (color[c]! - gc - from) * to;
    square += to * to;
    size += (color[c]! - gc - from) ** 2;
  }
  if (along <= 0 || square < 300) return;
  const share = along / square;
  const onLine = 1 - ramp(0.35, 0.8, Math.sqrt(Math.max(0, size - share * along)) / (Math.sqrt(size) + 4));
  const amount = share * strength * onLine * (1 - ramp(0.45, 0.8, share));
  for (let c = 0; c < 3; c++) color[c]! -= amount * (ground[c]! - inner[c]!);
}

/** Kept pixels with a removed one beside them. */
function findEdge(gone: Uint8Array, width: number): number[] {
  const found: number[] = [];
  for (let i = 0; i < gone.length; i++) {
    if (gone[i]) continue;
    const x = i % width;
    if ((x > 0 && gone[i - 1]) || (x < width - 1 && gone[i + 1]) || (i >= width && gone[i - width]) || (i < gone.length - width && gone[i + width])) found.push(i);
  }
  return found;
}

function outline({ small, gone, empty, noise }: Cut): Outline {
  const { width, height, data } = small;
  const edge = findEdge(gone, width);
  const front = new Float32Array(gone.length * 3);
  const back = new Float32Array(gone.length * 3);
  const inner = new Float32Array(gone.length * 3);
  const tinted = new Float32Array(gone.length);
  const soft = new Float32Array(gone.length);
  const slope = boxMean(boxMean(Float32Array.from(gone), width, height, 1), width, height, 1);
  const nearDeep = deepColor(small, extreme(gone, width, height, INSIDE, true));
  const marks = new Uint8Array(gone.length);
  for (const i of edge) marks[i] = 1;

  const color = new Float32Array(3);
  const ground = new Float32Array(3);
  const deep = new Float32Array(3);
  const away = new Float32Array(DEEPEST + 5);
  for (const i of edge) {
    const x = i % width;
    const y = (i / width) | 0;
    let nx = slope[y * width + Math.max(0, x - 1)]! - slope[y * width + Math.min(width - 1, x + 1)]!;
    let ny = slope[Math.max(0, y - 1) * width + x]! - slope[Math.min(height - 1, y + 1) * width + x]!;
    const long = Math.hypot(nx, ny) || 1;
    nx /= long;
    ny /= long;

    ground.fill(0);
    let seen = 0;
    for (let s = 2; s <= 4; s++) {
      const bx = Math.round(x - nx * s);
      const by = Math.round(y - ny * s);
      if (bx < 0 || by < 0 || bx >= width || by >= height || !gone[by * width + bx]) continue;
      for (let c = 0; c < 3; c++) ground[c]! += data[(by * width + bx) * 4 + c]!;
      seen++;
    }
    if (seen) for (let c = 0; c < 3; c++) ground[c]! /= seen;
    else if (empty) ground.set(empty.subarray(i * 3, i * 3 + 3));
    else {
      const beside = [i - 1, i + 1, i - width, i + width].find((k) => gone[k]) ?? i;
      for (let c = 0; c < 3; c++) ground[c] = data[beside * 4 + c]!;
    }
    back.set(ground, i * 3);

    // Walk from just outside inwards. A blurred edge changes fast in its middle and then settles. What still changes after
    // that, but much slower, is the product's own shading.
    for (let k = 0; k < away.length; k++) {
      sample(small, x + nx * (k - 2), y + ny * (k - 2), color);
      away[k] = apart(color, ground);
    }
    let thick = 1;
    while (thick < 2 * DEEPEST && !gone[Math.min(height - 1, Math.max(0, Math.round(y + ny * thick))) * width + Math.min(width - 1, Math.max(0, Math.round(x + nx * thick)))]) thick++;
    let steepest = Math.max(away[1]! - away[0]!, away[2]! - away[1]!);
    let s = 0;
    for (; s < Math.floor((thick - 1) / 2); s++) {
      const step = Math.max(away[s + 3]! - away[s + 2]!, (away[s + 4]! - away[s + 2]!) / 2);
      if (step < 1 || step < steepest * 0.3) break;
      steepest = Math.max(steepest, step);
    }
    sample(small, x + nx * s, y + ny * s, color);

    const known = nearDeep(x, y, deep);
    if (known) {
      inner.set(deep, i * 3);
      tinted[i] = ramp(8, 20, hueOf(ground));
    }
    const mix = known ? mixture(color, ground, deep, noise, () => around(marks, x, y, width, height)) : 0;
    if (mix > 0) {
      const share = (k: number) => (apart(deep, ground) > 0 ? away[k + 2]! / apart(deep, ground) : 1);
      let t = s;
      while (t < DEEPEST && share(t) < 0.92) t++;
      s += (t - s) * mix;
      for (let c = 0; c < 3; c++) color[c]! += (deep[c]! - color[c]!) * mix;
    }
    // A pale line a few pixels wide is a hair or a wire that never fills a pixel, not something white.
    const contrast = apart(color, ground);
    const thin = 1 - ramp(3, 6, thick);
    if (thin > 0 && contrast > 1 && contrast < FAINT) {
      const more = 1 + thin * (FAINT / contrast - 1);
      for (let c = 0; c < 3; c++) color[c] = Math.min(255, Math.max(0, ground[c]! + (color[c]! - ground[c]!) * more));
    }
    soft[i] = s;
    front.set(color, i * 3);
  }
  return { ...near(edge, width, height), ...even(edge, width, height, marks, front, back, soft), inner, tinted };
}

/** Pixels of the outline in a square of 11 × 11. A straight edge has about 11, hair two or three times as many. */
function around(marks: Uint8Array, x: number, y: number, width: number, height: number): number {
  let count = 0;
  for (let ky = Math.max(0, y - 5); ky <= Math.min(height - 1, y + 5); ky++) for (let kx = Math.max(0, x - 5); kx <= Math.min(width - 1, x + 5); kx++) count += marks[ky * width + kx]!;
  return count;
}

/** Finds the colour of the closest pixel that is well inside the product. Says no when there is none around. */
function deepColor({ width, height, data }: Picture, shallow: Uint8Array): (x: number, y: number, out: Float32Array) => boolean {
  const reach = DEEPEST + 2;
  return (x, y, out) => {
    let best = Infinity;
    let at = -1;
    for (let ky = Math.max(1, y - reach); ky <= Math.min(height - 2, y + reach); ky++) {
      for (let kx = Math.max(1, x - reach); kx <= Math.min(width - 2, x + reach); kx++) {
        const d = (kx - x) ** 2 + (ky - y) ** 2;
        if (d < best && !shallow[ky * width + kx]) {
          best = d;
          at = ky * width + kx;
        }
      }
    }
    if (at < 0) return false;
    out.fill(0);
    for (const row of [at - width, at, at + width]) for (let k = row - 1; k <= row + 1; k++) for (let c = 0; c < 3; c++) out[c]! += data[k * 4 + c]! / 9;
    return true;
  };
}

/**
 * How sure it is that a colour at the edge is the product's inner colour seen through the backdrop's, 0..1, as with hair and
 * fur. Its place on the line between both speaks for it. But a pale rim on a smooth product lies there too, so it also takes
 * either a backdrop with a hue of its own, which no highlight has, or an outline as ragged as hair.
 */
function mixture(color: Float32Array, ground: Float32Array, deep: Float32Array, noise: number, ragged: () => number): number {
  const contrast = apart(deep, ground);
  if (contrast < 12 + 3 * noise) return 0;
  const between = (a: Float32Array, b: Float32Array, c: Float32Array) => {
    let along = 0;
    let square = 0;
    let size = 0;
    for (let k = 0; k < 3; k++) {
      along += (a[k]! - b[k]!) * (c[k]! - b[k]!);
      square += (c[k]! - b[k]!) ** 2;
      size += (a[k]! - b[k]!) ** 2;
    }
    const share = along / (square || 1);
    const off = Math.sqrt(Math.max(0, size - share * along) / 3);
    return share > 0.95 ? 0 : 1 - ramp(0.07, 0.2, (off - noise) / Math.sqrt(square / 3 || 1));
  };
  const tint = ramp(8, 20, hueOf(ground));
  // Texture changes how bright fur is, not its hue, so on a coloured backdrop the hue alone is the better witness.
  const byHue = tint > 0 && apart(hueOnly(deep), hueOnly(ground)) > 8 ? tint * between(hueOnly(color), hueOnly(ground), hueOnly(deep)) : 0;
  return Math.max(byHue, ramp(22, 32, ragged()) * between(color, ground, deep));
}

const hueOnly = (color: Float32Array): Float32Array => {
  const gray = (color[0]! + color[1]! + color[2]!) / 3;
  return color.map((v) => v - gray);
};

function near(edge: number[], width: number, height: number): Pick<Outline, 'owner' | 'far'> {
  const owner = new Int32Array(width * height).fill(-1);
  const far = new Float32Array(width * height).fill(Infinity);
  const reach = DEEPEST + 1;
  for (const i of edge) {
    const x = i % width;
    const y = (i / width) | 0;
    for (let ky = Math.max(0, y - reach); ky <= Math.min(height - 1, y + reach); ky++) {
      for (let kx = Math.max(0, x - reach); kx <= Math.min(width - 1, x + reach); kx++) {
        const d = (kx - x) ** 2 + (ky - y) ** 2;
        const k = ky * width + kx;
        if (d < far[k]!) {
          far[k] = d;
          owner[k] = i;
        }
      }
    }
  }
  for (let i = 0; i < far.length; i++) far[i] = Math.sqrt(far[i]!);
  return { owner, far };
}

/** Neighbours on the outline agree with each other, which takes grain and compression out of the measurement. */
function even(edge: number[], width: number, height: number, marks: Uint8Array, front: Float32Array, back: Float32Array, soft: Float32Array): Pick<Outline, 'front' | 'back' | 'soft'> {
  const out = { front: new Float32Array(front.length), back: new Float32Array(back.length), soft: new Float32Array(soft.length) };
  const depths: number[] = [];
  const sum = new Float32Array(6);
  for (const i of edge) {
    const x = i % width;
    const y = (i / width) | 0;
    depths.length = 0;
    sum.fill(0);
    for (let ky = Math.max(0, y - 2); ky <= Math.min(height - 1, y + 2); ky++) {
      for (let kx = Math.max(0, x - 2); kx <= Math.min(width - 1, x + 2); kx++) {
        const k = ky * width + kx;
        if (!marks[k]) continue;
        depths.push(soft[k]!);
        for (let c = 0; c < 3; c++) {
          sum[c]! += front[k * 3 + c]!;
          sum[c + 3]! += back[k * 3 + c]!;
        }
      }
    }
    for (let c = 0; c < 3; c++) {
      out.front[i * 3 + c] = sum[c]! / depths.length;
      out.back[i * 3 + c] = sum[c + 3]! / depths.length;
    }
    out.soft[i] = depths.sort((a, b) => a - b)[depths.length >> 1]!;
  }
  return out;
}

/** The picture with its backdrop taken away: RGBA in the full size, colours not multiplied by alpha. */
export function finish(picture: Picture, cut: Cut): Picture {
  const { width, height, data } = picture;
  const { small, factor, gone, noise, shadow } = cut;
  const { owner, far, front, back, inner, tinted, soft } = outline(cut);
  const w = small.width;
  // Where both sides have nearly the same colour, only the shape of the outline can tell how much a pixel holds.
  const shape = cut.shape ?? boxMean(Float32Array.from(gone, (is) => 1 - is), w, small.height, 1);
  const out = new Uint8ClampedArray(data);

  const between = (values: Float32Array, x: number, y: number) => {
    const fx = Math.min(w - 1, Math.max(0, (x + 0.5) / factor - 0.5));
    const fy = Math.min(small.height - 1, Math.max(0, (y + 0.5) / factor - 0.5));
    const x0 = fx | 0;
    const y0 = fy | 0;
    const i = y0 * w + x0;
    const right = x0 < w - 1 ? 1 : 0;
    const down = y0 < small.height - 1 ? w : 0;
    const tx = fx - x0;
    const ty = fy - y0;
    return (values[i]! * (1 - tx) + values[i + right]! * tx) * (1 - ty) + (values[i + down]! * (1 - tx) + values[i + down + right]! * tx) * ty;
  };

  const color = new Float32Array(3);
  const ground = new Float32Array(3);
  const inside = new Float32Array(3);
  const pure = new Float32Array(3);
  for (let p = 0; p < gone.length; p++) {
    const f = owner[p]!;
    const mixed = f >= 0 && far[p]! <= (gone[p] ? OUTSIDE : soft[f]! + 0.5);
    const tint = f >= 0 && !gone[p] ? tinted[f]! * (1 - ramp(DEEPEST / 2, DEEPEST, far[p]!)) : 0;
    if (!mixed && !gone[p] && tint === 0) continue;

    let square = 1;
    let trust = 0;
    let slack = 0;
    if (f >= 0) {
      color.set(front.subarray(f * 3, f * 3 + 3));
      ground.set(back.subarray(f * 3, f * 3 + 3));
      inside.set(inner.subarray(f * 3, f * 3 + 3));
      const contrast = apart(color, ground);
      square = 3 * contrast * contrast || 1;
      trust = ramp(3 + 2 * noise, 9 + 5 * noise, contrast);
      slack = Math.min(0.3, 0.02 + (1.5 * noise) / (contrast + 1));
    }
    const px = (p % w) * factor;
    const py = ((p / w) | 0) * factor;
    for (let y = py; y < Math.min(height, py + factor); y++) {
      for (let x = px; x < Math.min(width, px + factor); x++) {
        const i = (y * width + x) * 4;
        const dark = shadow ? between(shadow, x, y) : 0;
        let alpha = gone[p] ? 0 : 1;
        if (mixed) {
          let along = 0;
          for (let c = 0; c < 3; c++) along += (data[i + c]! - ground[c]!) * (color[c]! - ground[c]!);
          const byColor = clamp01((along / square - slack) / (1 - 2 * slack));
          const byShape = trust < 1 ? clamp01((between(shape, x, y) - 0.5) * 1.5 + 0.5) : 0;
          alpha = byColor * trust + byShape * (1 - trust);
        }
        const total = alpha + (1 - alpha) * dark;
        if (alpha > 0) {
          for (let c = 0; c < 3; c++) {
            const own = Math.min(255, Math.max(0, (data[i + c]! - (1 - alpha) * ground[c]!) / alpha));
            // The fainter the pixel, the less its own colour says.
            pure[c] = own + (color[c]! - own) * (1 - alpha);
          }
          if (tint > 0) untint(pure, ground, inside, tint);
        }
        for (let c = 0; c < 3; c++) out[i + c] = alpha > 0 ? (pure[c]! * alpha) / total : 0;
        out[i + 3] = total * data[i + 3]!;
      }
    }
  }
  return { width, height, data: out };
}
