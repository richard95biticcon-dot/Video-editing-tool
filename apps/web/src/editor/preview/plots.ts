/** What a frame measures, as pictures: the four scopes known from colour grading, drawn from a few thousand of its pixels. */
import type { Sampled } from '@cutroom/engine';

export type ScopeKind = 'waveform' | 'parade' | 'vectors' | 'histogram';

export interface Plot {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
  /** What can be said in a few words, in the caption. */
  note: string;
}

type Pixels = Pick<Sampled, 'width' | 'height' | 'data'>;
type Rgb = readonly [number, number, number];

const [LR, LG, LB] = [0.2126, 0.7152, 0.0722];
/** Red, green and blue as in the curves. */
const CHANNELS: readonly Rgb[] = [[255, 109, 109], [95, 208, 126], [111, 155, 255]];
const LIGHT: Rgb = [226, 229, 236];
const ROWS = 128;

const empty = (width: number, height: number): Plot => ({ width, height, data: new Uint8ClampedArray(width * height * 4), note: '' });
const luma = (data: Uint8Array, i: number): number => data[i]! * LR + data[i + 1]! * LG + data[i + 2]! * LB;
const percent = (v: number): string => `${Math.round(v * 100)}%`;

/** One trace: how often each brightness comes up in every column of the frame, from `left` on and `columns` wide. */
function trace(plot: Plot, { width, height, data }: Pixels, value: (at: number) => number, color: Rgb, left: number, columns: number): void {
  const counts = new Uint16Array(columns * ROWS);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const row = Math.round((1 - value((y * width + x) * 4) / 255) * (ROWS - 1));
      counts[row * columns + Math.floor((x * columns) / width)]!++;
    }
  }
  // An even area is a bright line, a busy one a soft cloud. Both have to be seen.
  const strength = (20 * columns) / width / height;
  for (let row = 0; row < ROWS; row++) {
    for (let x = 0; x < columns; x++) {
      const count = counts[row * columns + x]!;
      if (count) plot.data.set([...color, 255 * (1 - Math.exp(-count * strength))], (row * plot.width + left + x) * 4);
    }
  }
}

function waveform(pixels: Pixels): Plot {
  const plot = empty(pixels.width, ROWS);
  trace(plot, pixels, (at) => luma(pixels.data, at), LIGHT, 0, pixels.width);
  const all = new Uint8Array(pixels.width * pixels.height).map((_, i) => luma(pixels.data, i * 4)).sort();
  const at = (share: number): string => percent(all[Math.floor(share * (all.length - 1))]! / 255);
  return { ...plot, note: `${at(0.01)} to ${at(0.99)}` };
}

/** Columns between two channels. */
const GAP = 4;

function parade(pixels: Pixels): Plot {
  const columns = Math.floor((pixels.width - 2 * GAP) / 3);
  const plot = empty(columns * 3 + 2 * GAP, ROWS);
  CHANNELS.forEach((color, c) => trace(plot, pixels, (at) => pixels.data[at + c]!, color, c * (columns + GAP), columns));
  return plot;
}

export const VECTORS = 200;
/** Where a colour lies, 0..1 from red, green and blue: right is blue, up is red, grey in the middle. */
export function vectorAt(r: number, g: number, b: number): [x: number, y: number] {
  const y = r * LR + g * LG + b * LB;
  return [VECTORS * (0.5 + (b - y) / 1.8556), VECTORS * (0.5 - (r - y) / 1.5748)];
}

function vectors({ width, height, data }: Pixels): Plot {
  const plot = empty(VECTORS, VECTORS);
  const counts = new Uint16Array(VECTORS * VECTORS);
  for (let i = 0; i < data.length; i += 4) {
    const [x, y] = vectorAt(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255);
    counts[Math.min(VECTORS - 1, Math.floor(y)) * VECTORS + Math.min(VECTORS - 1, Math.floor(x))]!++;
  }
  const strength = 12_000 / (width * height);
  counts.forEach((count, i) => {
    if (!count) return;
    // Every place is drawn in the colour it stands for.
    const [blue, red] = [(i % VECTORS) / VECTORS - 0.5, 0.5 - Math.floor(i / VECTORS) / VECTORS];
    const [r, b] = [0.62 + red * 2.2, 0.62 + blue * 2.6];
    const g = (0.62 - r * LR - b * LB) / LG;
    plot.data.set([r * 255, g * 255, b * 255, 255 * (1 - Math.exp(-count * strength))], i * 4);
  });
  return plot;
}

const BINS = 128;

function histogram({ data }: Pixels): Plot {
  const plot = empty(BINS, ROWS);
  const counts = CHANNELS.map(() => new Uint32Array(BINS));
  let [black, white] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    counts.forEach((bins, c) => bins[data[i + c]! >> 1]!++);
    if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) < 2) black++;
    else if (Math.min(data[i]!, data[i + 1]!, data[i + 2]!) > 253) white++;
  }
  // The ends can hold everything that was cut off, and would leave nothing of the rest.
  const most = Math.max(1, ...counts.flatMap((bins) => [...bins.subarray(2, BINS - 2)]));
  for (let x = 0; x < BINS; x++) {
    const tops = counts.map((bins) => Math.round((1 - Math.min(1, bins[x]! / most)) * ROWS));
    for (let row = Math.min(...tops); row < ROWS; row++) {
      const sum = [0, 0, 0];
      tops.forEach((top, c) => row >= top && CHANNELS[c]!.forEach((v, k) => (sum[k]! += v * 0.55)));
      plot.data.set([sum[0]!, sum[1]!, sum[2]!, 235], (row * BINS + x) * 4);
    }
  }
  const [dark, bright] = [black, white].map((count) => count / (data.length / 4));
  return { ...plot, note: [dark! > 0.005 && `${percent(dark!)} black`, bright! > 0.005 && `${percent(bright!)} white`].filter(Boolean).join(', ') };
}

export const SCOPES: Readonly<Record<ScopeKind, { name: string; about: string; plot: (pixels: Pixels) => Plot }>> = {
  waveform: { name: 'Waveform', about: 'Brightness from left to right through the picture: black at the bottom, white at the top.', plot: waveform },
  parade: { name: 'RGB parade', about: 'The same for red, green and blue. A grey or white thing is at the same height in all three when the light is right.', plot: parade },
  vectors: { name: 'Vectorscope', about: 'Which colours are in the picture. Grey is in the middle, strong colours lie outside. Skin of every tone lies along the skin line.', plot: vectors },
  histogram: { name: 'Histogram', about: 'How much of the picture is dark, on the left, and bright, on the right. The numbers say how much is pure black or white and has no detail left.', plot: histogram },
};
export const SCOPE_KINDS = Object.keys(SCOPES) as ScopeKind[];

/** Pixels across a sample. Together with the height it stays a small number for every shape of frame. */
export const samplesAcross = (aspect: number): number => Math.round(Math.min(256, Math.sqrt(36_000 * aspect)));
