/**
 * What the backdrop of a packshot would look like without the product: a smooth surface per channel, because studio light is
 * never perfectly even. It is found from the borders and does not mind a product that runs out of the picture on one side.
 */

/** Weights of 1, x, y, x², xy, y² for red, green and blue. x and y run from -1 to 1. */
export type Surface = [Float64Array, Float64Array, Float64Array];

export interface Backdrop {
  surface: Surface;
  /** Usual distance of a backdrop pixel from the surface, in levels of 0..255: grain, compression, cloth. */
  noise: number;
  /** Share of the border that belongs to it, 0..1. */
  share: number;
}

interface Samples {
  x: Float32Array;
  y: Float32Array;
  /** Red, green, blue one after the other. */
  color: Float32Array;
  /** 0 top, 1 right, 2 bottom, 3 left. */
  side: Uint8Array;
}

const TERMS = 6;
/** Pixels further from the surface than this say nothing about it while it is being found. */
const FAR = 26;

export function surfaceAt(surface: Surface, x: number, y: number, out: Float32Array | number[]): void {
  for (let c = 0; c < 3; c++) {
    const k = surface[c]!;
    out[c] = k[0]! + k[1]! * x + k[2]! * y + k[3]! * x * x + k[4]! * x * y + k[5]! * y * y;
  }
}

/** Pixels along all four sides. `pixels` holds sixteenths of a level, see `smoothed`. */
function border(pixels: Uint16Array, width: number, height: number): Samples {
  const deep = Math.max(2, Math.round(Math.min(width, height) * 0.02));
  const step = Math.max(1, Math.floor((width + height) / 700));
  const found: number[][] = [];
  const add = (px: number, py: number, side: number) => {
    const i = (py * width + px) * 3;
    found.push([(px / (width - 1)) * 2 - 1, (py / (height - 1)) * 2 - 1, pixels[i]! / 16, pixels[i + 1]! / 16, pixels[i + 2]! / 16, side]);
  };
  for (let d = 0; d < deep; d += Math.max(1, deep >> 2)) {
    for (let x = d; x < width - d; x += step) {
      add(x, d, 0);
      add(x, height - 1 - d, 2);
    }
    for (let y = d; y < height - d; y += step) {
      add(width - 1 - d, y, 1);
      add(d, y, 3);
    }
  }
  const samples: Samples = { x: new Float32Array(found.length), y: new Float32Array(found.length), color: new Float32Array(found.length * 3), side: new Uint8Array(found.length) };
  found.forEach(([x, y, r, g, b, side], i) => {
    samples.x[i] = x!;
    samples.y[i] = y!;
    samples.color.set([r!, g!, b!], i * 3);
    samples.side[i] = side!;
  });
  return samples;
}

/** Weighted least squares with the first `terms` terms. The curved terms are held back a little so few samples cannot bend it. */
function fit({ x, y, color }: Samples, weight: Float32Array, terms: number): Surface {
  const matrix = Array.from({ length: terms }, () => new Float64Array(terms + 3));
  const basis = new Float64Array(TERMS);
  let total = 0;
  for (let i = 0; i < x.length; i++) {
    const w = weight[i]!;
    if (w === 0) continue;
    total += w;
    basis.set([1, x[i]!, y[i]!, x[i]! ** 2, x[i]! * y[i]!, y[i]! ** 2]);
    for (let a = 0; a < terms; a++) {
      const row = matrix[a]!;
      const wa = w * basis[a]!;
      for (let b = 0; b < terms; b++) row[b]! += wa * basis[b]!;
      for (let c = 0; c < 3; c++) row[terms + c]! += wa * color[i * 3 + c]!;
    }
  }
  for (let a = 0; a < terms; a++) matrix[a]![a]! += total * (a > 2 ? 2e-3 : 1e-7) + 1e-9;
  const solved = eliminate(matrix, terms);
  return [0, 1, 2].map((c) => Float64Array.from({ length: TERMS }, (_, a) => (a < terms ? solved[a]![terms + c]! : 0))) as Surface;
}

/** Gauss-Jordan with pivoting. The right-hand sides stand in the last columns. */
function eliminate(matrix: Float64Array[], size: number): Float64Array[] {
  for (let col = 0; col < size; col++) {
    let best = col;
    for (let row = col + 1; row < size; row++) if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[best]![col]!)) best = row;
    [matrix[col], matrix[best]] = [matrix[best]!, matrix[col]!];
    const pivot = matrix[col]!;
    const scale = 1 / pivot[col]!;
    for (let k = 0; k < pivot.length; k++) pivot[k]! *= scale;
    for (let row = 0; row < size; row++) {
      const times = matrix[row]![col]!;
      if (row === col || times === 0) continue;
      for (let k = col; k < pivot.length; k++) matrix[row]![k]! -= times * pivot[k]!;
    }
  }
  return matrix;
}

function distances(samples: Samples, surface: Surface): Float32Array {
  const out = new Float32Array(samples.x.length);
  const at = [0, 0, 0];
  for (let i = 0; i < out.length; i++) {
    surfaceAt(surface, samples.x[i]!, samples.y[i]!, at);
    out[i] = Math.sqrt(((samples.color[i * 3]! - at[0]!) ** 2 + (samples.color[i * 3 + 1]! - at[1]!) ** 2 + (samples.color[i * 3 + 2]! - at[2]!) ** 2) / 3);
  }
  return out;
}

/** How far colours stray from the smooth surface that fits them best, in levels. `at` holds x and y in turn, `color` red, green and blue. */
export function roughness(at: ArrayLike<number>, color: ArrayLike<number>): number {
  const count = at.length / 2;
  const samples: Samples = { x: new Float32Array(count), y: new Float32Array(count), color: Float32Array.from(color), side: new Uint8Array(count) };
  const range = [0, 1].map((k) => {
    let low = Infinity;
    let high = -Infinity;
    for (let i = k; i < at.length; i += 2) {
      low = Math.min(low, at[i]!);
      high = Math.max(high, at[i]!);
    }
    return { middle: (low + high) / 2, half: Math.max(1, (high - low) / 2) };
  });
  for (let i = 0; i < count; i++) {
    samples.x[i] = (at[i * 2]! - range[0]!.middle) / range[0]!.half;
    samples.y[i] = (at[i * 2 + 1]! - range[1]!.middle) / range[1]!.half;
  }
  const off = distances(samples, fit(samples, new Float32Array(count).fill(1), TERMS));
  return Math.sqrt(off.reduce((sum, d) => sum + d * d, 0) / count);
}

const quantile = (values: Float32Array | number[], q: number): number => {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
};

/** The commonest colour of the border, as a level surface. */
function commonest({ color }: Samples): Surface {
  const count = new Map<number, number>();
  let best = 0;
  for (let i = 0; i < color.length; i += 3) {
    const key = ((color[i]! >> 4) << 8) | ((color[i + 1]! >> 4) << 4) | (color[i + 2]! >> 4);
    const n = (count.get(key) ?? 0) + 1;
    count.set(key, n);
    if (n > (count.get(best) ?? 0)) best = key;
  }
  return [best >> 8, (best >> 4) & 15, best & 15].map((v) => Float64Array.from([v * 16 + 8, 0, 0, 0, 0, 0])) as Surface;
}

export function findBackdrop(pixels: Uint16Array, width: number, height: number): Backdrop {
  const samples = border(pixels, width, height);
  const cost = (surface: Surface) => distances(samples, surface).reduce((sum, d) => sum + Math.min(d, FAR) ** 2, 0);
  // A product may cover one or two sides, so tilted planes are tried from every set of sides, and a level one at the commonest colour.
  const sides = [[0, 1, 2, 3], [0, 1, 3], [0, 1, 2], [0, 2, 3], [1, 2, 3], [1, 3], [0, 1], [0, 3]];
  const starts = [commonest(samples), ...sides.map((set) => fit(samples, Float32Array.from(samples.side, (s) => (set.includes(s) ? 1 : 0)), 3))];
  let surface = starts.reduce((a, b) => (cost(b) < cost(a) ? b : a));

  let spread = FAR;
  for (let round = 0; round < 9; round++) {
    const d = distances(samples, surface);
    // Tukey's weights: samples that do not belong count less and less, then not at all.
    const weight = Float32Array.from(d, (v) => (v < spread ? (1 - (v / spread) ** 2) ** 2 : 0));
    surface = fit(samples, weight, round < 3 ? 3 : TERMS);
    const near = distances(samples, surface).filter((v) => v < FAR);
    spread = Math.min(FAR, Math.max(4, 5 * quantile(near, 0.5)));
  }
  const d = distances(samples, surface);
  const belongs = d.filter((v) => v < spread * 1.2);
  return { surface, noise: quantile(belongs, 0.6), share: belongs.length / Math.max(1, d.length) };
}
