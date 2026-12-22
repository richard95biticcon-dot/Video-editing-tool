/** Arithmetic on pixel arrays. No canvas and no DOM, so it runs in a worker and in a test alike. */

export interface Picture {
  width: number;
  height: number;
  /** RGBA, colour not multiplied by alpha. */
  data: Uint8ClampedArray;
}

/** How many pixels the slow part of a job looks at. Larger pictures are averaged down by a whole number first. */
const STUDY_PIXELS = 2_600_000;

export const studyFactor = (width: number, height: number, limit = STUDY_PIXELS): number => Math.max(1, Math.ceil(Math.sqrt((width * height) / limit)));

/** Averages blocks of `factor` × `factor` pixels. The last block of a row or column may be smaller. */
export function shrink({ width, height, data }: Picture, factor: number): Picture {
  if (factor === 1) return { width, height, data };
  const w = Math.ceil(width / factor);
  const h = Math.ceil(height / factor);
  const out = new Uint8ClampedArray(w * h * 4);
  const sum = new Uint32Array(w * 4);
  for (let y = 0; y < h; y++) {
    sum.fill(0);
    const rows = Math.min(factor, height - y * factor);
    for (let row = 0; row < rows; row++) {
      let from = (y * factor + row) * width * 4;
      for (let x = 0; x < width; x++, from += 4) {
        const to = ((x / factor) | 0) * 4;
        sum[to]! += data[from]!;
        sum[to + 1]! += data[from + 1]!;
        sum[to + 2]! += data[from + 2]!;
        sum[to + 3]! += data[from + 3]!;
      }
    }
    for (let x = 0; x < w; x++) {
      const count = rows * Math.min(factor, width - x * factor);
      for (let c = 0; c < 4; c++) out[(y * w + x) * 4 + c] = sum[x * 4 + c]! / count;
    }
  }
  return { width: w, height: h, data: out };
}

/** Red, green and blue after a light 3 × 3 smoothing, in sixteenths of a level, so nothing is lost to rounding. */
export function smoothed({ width, height, data }: Picture): Uint16Array {
  const across = new Uint16Array(width * height * 3);
  for (let y = 0, i = 0, k = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4, k += 3) {
      const left = x > 0 ? i - 4 : i;
      const right = x < width - 1 ? i + 4 : i;
      across[k] = data[left]! + 2 * data[i]! + data[right]!;
      across[k + 1] = data[left + 1]! + 2 * data[i + 1]! + data[right + 1]!;
      across[k + 2] = data[left + 2]! + 2 * data[i + 2]! + data[right + 2]!;
    }
  }
  const out = new Uint16Array(across.length);
  const row = width * 3;
  for (let y = 0; y < height; y++) {
    const above = y > 0 ? -row : 0;
    const below = y < height - 1 ? row : 0;
    for (let k = y * row; k < (y + 1) * row; k++) out[k] = across[k + above]! + 2 * across[k]! + across[k + below]!;
  }
  return out;
}

/** Mean over a square of side 2r + 1, clipped at the borders. Takes the same time for every r. */
export function boxMean(source: Float32Array, width: number, height: number, r: number, out = new Float32Array(source.length)): Float32Array {
  const middle = new Float32Array(source.length);
  for (let y = 0; y < height; y++) slide(source, middle, y * width, 1, width, r);
  for (let x = 0; x < width; x++) slide(middle, out, x, width, height, r);
  return out;
}

function slide(from: Float32Array, to: Float32Array, start: number, step: number, length: number, r: number): void {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < Math.min(r, length); i++, count++) sum += from[start + i * step]!;
  for (let i = 0; i < length; i++) {
    if (i + r < length) {
      sum += from[start + (i + r) * step]!;
      count++;
    }
    if (i - r - 1 >= 0) {
      sum -= from[start + (i - r - 1) * step]!;
      count--;
    }
    to[start + i * step] = sum / count;
  }
}

/** The highest or lowest value in a square of side 2r + 1 around every pixel. */
export function extreme(values: Uint8Array, width: number, height: number, r: number, highest: boolean): Uint8Array {
  // Lowest is highest upside down, so one loop does both.
  const flip = highest ? 0 : 255;
  const across = new Uint8Array(values.length);
  for (let y = 0; y < height; y++) {
    const start = y * width;
    for (let x = 0; x < width; x++) {
      let v = 0;
      for (let k = Math.max(0, x - r), end = Math.min(width - 1, x + r); k <= end; k++) v = Math.max(v, values[start + k]! ^ flip);
      across[start + x] = v;
    }
  }
  const out = new Uint8Array(values.length);
  for (let y = 0; y < height; y++) {
    const row = out.subarray(y * width, (y + 1) * width);
    for (let k = Math.max(0, y - r), end = Math.min(height - 1, y + r); k <= end; k++) {
      const from = k * width;
      for (let x = 0; x < width; x++) row[x] = Math.max(row[x]!, across[from + x]!);
    }
    for (let x = 0; x < width; x++) row[x]! ^= flip;
  }
  return out;
}

/** How far the closest marked pixel is, in steps of 1 straight and 1.4 across. */
export function distanceTo(marked: Uint8Array, width: number, height: number): Float32Array {
  const far = Float32Array.from(marked, (is) => (is ? 0 : 1e9));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 1e9 : far[y * width + x]!);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (far[i]! > 0) far[i] = Math.min(far[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4);
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (far[i]! > 0) far[i] = Math.min(far[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
    }
  }
  return far;
}

export interface Region {
  /** Pixels in it. */
  size: number;
  touchesBorder: boolean;
  /** One pixel of it, to find it again. */
  first: number;
}

/** Connected parts of what is marked. `of` holds 1 + the index in `regions` for every marked pixel. */
export function regionsOf(marked: Uint8Array, width: number, height: number): { of: Int32Array; regions: Region[] } {
  const of = new Int32Array(marked.length);
  const stack = new Int32Array(marked.length);
  const regions: Region[] = [];
  for (let first = 0; first < marked.length; first++) {
    if (!marked[first] || of[first]) continue;
    const id = regions.length + 1;
    const region: Region = { size: 0, touchesBorder: false, first };
    let top = 0;
    const add = (i: number) => {
      if (marked[i] && !of[i]) {
        of[i] = id;
        stack[top++] = i;
      }
    };
    add(first);
    while (top > 0) {
      const i = stack[--top]!;
      const x = i % width;
      region.size++;
      if (x > 0) add(i - 1);
      if (x < width - 1) add(i + 1);
      if (i >= width) add(i - width);
      if (i < marked.length - width) add(i + width);
      region.touchesBorder ||= x === 0 || x === width - 1 || i < width || i >= marked.length - width;
    }
    regions.push(region);
  }
  return { of, regions };
}
