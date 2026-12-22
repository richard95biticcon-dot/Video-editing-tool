/**
 * Turns HDR and wide-gamut pictures into ordinary BT.709 with a lookup table made here, because many ffmpeg builds have
 * no tone mapping, and because a table gives the same look on every computer. The curve keeps faces and white backgrounds
 * where BT.2408 puts them (HLG 0.38 -> 0.42, HLG 0.75 and PQ 0.58 -> 0.84) and rolls off only the highlights above.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { exists, writeAtomic } from './files';
import type { Hdr } from './probe';

const SIZE = 33;
/** Raise this when the maths changes, so that old tables are not used again. */
const VERSION = 1;
/** Brightness of white paper, cd/m2. */
const WHITE = 203;
const PEAK: Record<Hdr, number> = { hlg: 1000 / WHITE, pq: 10_000 / WHITE, wide: 1, p3: 1 };
/** Below this the curve leaves everything untouched. */
const KNEE = 0.3;

type Rgb = [number, number, number];

const pq = (v: number): number => {
  const p = v ** (32 / 2523);
  return 10_000 * (Math.max(p - 107 / 128, 0) / (2413 / 128 - (2392 / 128) * p)) ** (16_384 / 2610);
};
const hlg = (v: number): number => (v <= 0.5 ? (v * v) / 3 : (Math.exp((v - 0.55991073) / 0.17883277) + 0.28466892) / 12);

const srgb = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function toLight(rgb: Rgb, kind: Hdr): Rgb {
  if (kind === 'p3') return rgb.map(srgb) as Rgb;
  if (kind === 'wide') return rgb.map((v) => v ** 2.4) as Rgb;
  if (kind === 'pq') return rgb.map((v) => pq(v) / WHITE) as Rgb;
  const [r, g, b] = rgb.map(hlg) as Rgb;
  const scale = (0.2627 * r + 0.678 * g + 0.0593 * b) ** 0.2 * PEAK.hlg;
  return [r * scale, g * scale, b * scale];
}

const fromP3 = ([r, g, b]: Rgb): Rgb => [1.22494 * r - 0.22494 * g, 1.042057 * g - 0.042057 * r, 1.098274 * b - 0.019638 * r - 0.078636 * g];
const narrow = ([r, g, b]: Rgb): Rgb => [
  1.660491 * r - 0.587641 * g - 0.07285 * b,
  -0.12455 * r + 1.1329 * g - 0.008349 * b,
  -0.018151 * r - 0.100579 * g + 1.11873 * b,
];

function rollOff(x: number, peak: number): number {
  if (x <= KNEE) return x;
  const a = (-KNEE * KNEE * (peak - 1)) / (KNEE * KNEE - 2 * KNEE + peak);
  const b = (KNEE * KNEE - 2 * KNEE * peak + peak) / (peak - 1);
  return ((b * b + 2 * b * KNEE + KNEE * KNEE) / (b - a)) * ((x + a) / (x + b));
}

/** Input and output are signal values 0..1. */
export function toSdr(rgb: Rgb, kind: Hdr): Rgb {
  const clip = (v: number): number => Math.min(1, Math.max(0, v));
  if (kind === 'p3') return fromP3(toLight(rgb, kind)).map((v) => toSrgb(clip(v))) as Rgb;
  const light = narrow(toLight(rgb, kind));
  const top = Math.max(...light, 1e-6);
  // One factor for all three channels, so that bright colours keep their hue.
  const factor = kind === 'wide' ? 1 : rollOff(top, PEAK[kind]) / top;
  return light.map((v) => clip(v * factor) ** (1 / 2.4)) as Rgb;
}

/** Makes sure the table exists in `folder` and returns its file name. */
export async function hdrTable(folder: string, kind: Hdr): Promise<string> {
  const name = `${kind}-${VERSION}.cube`;
  const path = join(folder, name);
  if (await exists(path)) return name;
  const rows = [`LUT_3D_SIZE ${SIZE}`];
  const at = (i: number) => i / (SIZE - 1);
  for (let b = 0; b < SIZE; b++) for (let g = 0; g < SIZE; g++) for (let r = 0; r < SIZE; r++) rows.push(toSdr([at(r), at(g), at(b)], kind).map((v) => v.toFixed(6)).join(' '));
  await mkdir(folder, { recursive: true });
  await writeAtomic(path, `${rows.join('\n')}\n`);
  return name;
}
