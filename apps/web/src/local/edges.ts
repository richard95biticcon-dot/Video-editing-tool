/**
 * Turns a hard yes-or-no cutout into one with soft edges. Along the outline a picture mixes the colours of both sides. Knowing
 * those two colours tells how much of each is in a pixel, and lets the backdrop's share be taken out of it.
 */
import { boxMean, nearestMarked, type Picture } from './pixels';

export interface Cut {
  /** The picture averaged down by `factor`; the decision below was made on this size. */
  small: Picture;
  factor: number;
  /** 1 where the backdrop is taken away. */
  gone: Uint8Array;
  /** Red, green, blue of the backdrop where it cannot be seen next to the outline. Absent: taken from the closest place. */
  empty?: Float32Array;
  /** Usual unevenness of the backdrop in levels. */
  noise: number;
  /** Strength of the shadow to keep per small pixel, 0..1. */
  shadow?: Float32Array;
}

/** How far into the product a blurred edge may reach, in small pixels. */
const DEEPEST = 12;
/** Backdrop pixels this close to the outline may still hold a trace of the product. */
const OUTSIDE = 2.5;

/** What was measured for every pixel of the outline, by pixel index. */
interface Outline {
  /** For every pixel the closest one of the outline, or -1. */
  nearest: Int32Array;
  front: Float32Array;
  back: Float32Array;
  /** Pixels from the outline inwards until the product shows its own colour. */
  soft: Float32Array;
}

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

function outline({ small, gone, empty }: Cut): Outline {
  const { width, height } = small;
  const edge = new Uint8Array(gone.length);
  const found: number[] = [];
  for (let i = 0; i < gone.length; i++) {
    if (gone[i]) continue;
    const x = i % width;
    if ((x > 0 && gone[i - 1]) || (x < width - 1 && gone[i + 1]) || (i >= width && gone[i - width]) || (i < gone.length - width && gone[i + width])) {
      edge[i] = 1;
      found.push(i);
    }
  }
  const front = new Float32Array(gone.length * 3);
  const back = new Float32Array(gone.length * 3);
  const soft = new Float32Array(gone.length);
  const slope = boxMean(boxMean(Float32Array.from(gone), width, height, 2), width, height, 1);
  const color = new Float32Array(3);
  const ground = new Float32Array(3);
  const steps = new Float32Array((DEEPEST + 3) * 3);

  for (const i of found) {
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
      for (let c = 0; c < 3; c++) ground[c]! += small.data[(by * width + bx) * 4 + c]!;
      seen++;
    }
    if (seen) for (let c = 0; c < 3; c++) ground[c]! /= seen;
    else if (empty) ground.set(empty.subarray(i * 3, i * 3 + 3));
    else {
      const beside = [i - 1, i + 1, i - width, i + width].find((k) => gone[k]) ?? i;
      for (let c = 0; c < 3; c++) ground[c] = small.data[beside * 4 + c]!;
    }
    back.set(ground, i * 3);

    // Walk inwards until the colour stops moving away from the backdrop.
    for (let s = 0; s < DEEPEST + 3; s++) {
      sample(small, x + nx * s, y + ny * s, color);
      steps.set(color, s * 3);
    }
    const away = (s: number) => apart(steps, ground, s * 3);
    let s = 0;
    while (s < DEEPEST && Math.max(away(s + 1), away(s + 2)) > away(s) * 1.06 + 1) s++;
    soft[i] = s;
    front.set(steps.subarray(s * 3, s * 3 + 3), i * 3);
  }
  return { nearest: nearestMarked(edge, width, height), ...even(found, width, height, edge, front, back, soft) };
}

/** Neighbours on the outline agree with each other, which takes grain and compression out of the measurement. */
function even(found: number[], width: number, height: number, edge: Uint8Array, front: Float32Array, back: Float32Array, soft: Float32Array): Omit<Outline, 'nearest'> {
  const out = { front: front.slice(), back: back.slice(), soft: soft.slice() };
  const depths: number[] = [];
  for (const i of found) {
    const x = i % width;
    const y = (i / width) | 0;
    let n = 0;
    depths.length = 0;
    const sum = [0, 0, 0, 0, 0, 0];
    for (let ky = Math.max(0, y - 2); ky <= Math.min(height - 1, y + 2); ky++) {
      for (let kx = Math.max(0, x - 2); kx <= Math.min(width - 1, x + 2); kx++) {
        const k = ky * width + kx;
        if (!edge[k]) continue;
        n++;
        depths.push(soft[k]!);
        for (let c = 0; c < 3; c++) {
          sum[c]! += front[k * 3 + c]!;
          sum[c + 3]! += back[k * 3 + c]!;
        }
      }
    }
    for (let c = 0; c < 3; c++) {
      out.front[i * 3 + c] = sum[c]! / n;
      out.back[i * 3 + c] = sum[c + 3]! / n;
    }
    out.soft[i] = depths.sort((a, b) => a - b)[depths.length >> 1]!;
  }
  return out;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ramp = (from: number, to: number, v: number): number => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The picture with its backdrop taken away: RGBA in the full size, colours not multiplied by alpha. */
export function finish(picture: Picture, cut: Cut): Picture {
  const { width, height, data } = picture;
  const { small, factor, gone, noise, shadow } = cut;
  const { nearest, front, back, soft } = outline(cut);
  const w = small.width;
  // Where both sides have nearly the same colour, only the shape of the outline can tell how much a pixel holds.
  const shape = boxMean(Float32Array.from(gone, (is) => 1 - is), w, small.height, 1);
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

  for (let p = 0; p < gone.length; p++) {
    const px = p % w;
    const py = (p / w) | 0;
    const f = nearest[p]!;
    const far = f < 0 ? Infinity : Math.hypot((f % w) - px, ((f / w) | 0) - py);
    const mixed = far <= (gone[p] ? OUTSIDE : soft[f]! + 0.5);
    if (!mixed && !gone[p]) continue;

    const contrast = mixed ? apart(front, back, f * 3, f * 3) : 0;
    const trust = ramp(3 + 2 * noise, 9 + 5 * noise, contrast);
    const slack = Math.min(0.3, 0.02 + (1.5 * noise) / (contrast + 1));
    let square = 1;
    if (mixed) {
      square = 0;
      for (let c = 0; c < 3; c++) square += (front[f * 3 + c]! - back[f * 3 + c]!) ** 2;
    }
    for (let y = py * factor; y < Math.min(height, (py + 1) * factor); y++) {
      for (let x = px * factor; x < Math.min(width, (px + 1) * factor); x++) {
        const i = (y * width + x) * 4;
        const dark = shadow ? between(shadow, x, y) : 0;
        let alpha = 0;
        if (mixed) {
          let along = 0;
          for (let c = 0; c < 3; c++) along += (data[i + c]! - back[f * 3 + c]!) * (front[f * 3 + c]! - back[f * 3 + c]!);
          const byColor = clamp01((along / (square || 1) - slack) / (1 - 2 * slack));
          const byShape = trust < 1 ? clamp01((between(shape, x, y) - 0.5) * 1.5 + 0.5) : 0;
          alpha = byColor * trust + byShape * (1 - trust);
        }
        const total = alpha + (1 - alpha) * dark;
        for (let c = 0; c < 3; c++) {
          if (alpha === 0) out[i + c] = 0;
          else if (alpha < 1) {
            const own = clamp01((data[i + c]! - (1 - alpha) * back[f * 3 + c]!) / alpha / 255) * 255;
            // The fainter the pixel, the less its own colour says.
            const pure = own + (front[f * 3 + c]! - own) * (1 - alpha);
            out[i + c] = (pure * alpha) / total;
          }
        }
        out[i + 3] = total * data[i + 3]!;
      }
    }
  }
  return { width, height, data: out };
}
