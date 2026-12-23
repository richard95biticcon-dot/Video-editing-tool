/** Which colour can stand behind a logo. */
import { givenBy, type Project } from '@cutroom/core';
import { contrast, type Pixels } from './colors';

export interface LogoLook {
  /** The plain colour it was saved on. On any other it would stand in a box. */
  paper: string | null;
  /** The colours of its outline, where it meets what is behind it, and which share of the outline each has. */
  rim: { color: string; share: number }[];
}

const hex = (rgb: number[]): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Pixels from a point of the outline to where nothing is left of the logo. Its smoothed edge lies between. */
const EDGE = 2;

export function lookOf({ data, width, height }: Pixels): LogoLook {
  const at = (x: number, y: number) => (y * width + x) * 4;
  const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[at(x, y) + 3]!);
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)];
  const alike = (i: number) => data[i + 3]! > 200 && [0, 1, 2].reduce((sum, c) => sum + Math.abs(data[i + c]! - data[c]!), 0) < 24;
  const paper = corners.every(alike) ? hex([data[0]!, data[1]!, data[2]!]) : null;

  const found = new Map<number, [number, number, number, number]>();
  let all = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha(x, y) < 200 || Math.min(alpha(x - EDGE, y), alpha(x + EDGE, y), alpha(x, y - EDGE), alpha(x, y + EDGE)) > 60) continue;
      const i = at(x, y);
      const key = ((data[i]! >> 5) << 6) | ((data[i + 1]! >> 5) << 3) | (data[i + 2]! >> 5);
      const sum = found.get(key) ?? [0, 0, 0, 0];
      for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!;
      sum[3]++;
      found.set(key, sum);
      all++;
    }
  }
  return { paper, rim: [...found.values()].map(([r, g, b, n]) => ({ color: hex([r / n, g / n, b / n]), share: n / all })) };
}

/** What large shapes need to be told apart without looking twice. */
const CLEAR = 2.5;
/** How much of the outline has to be clear. A small part in another colour does not hide a logo. */
const ENOUGH = 0.8;

/** The wanted colour if the logo shows on it, else the first of the brand's own that does, else black or white. */
export function groundFor({ paper, rim }: LogoLook, wanted: string, project: Pick<Project, 'brand' | 'ad'>): string {
  if (paper) return paper;
  const { dark, light, accent } = givenBy(project);
  const clear = (ground: string) => rim.reduce((sum, { color, share }) => sum + (contrast(color, ground) >= CLEAR ? share : 0), 0);
  const grounds = [wanted, dark, light, accent, '#101010', '#ffffff'].map((color) => ({ color, clear: clear(color) }));
  return (grounds.find((g) => g.clear >= ENOUGH) ?? grounds.toSorted((a, b) => b.clear - a.clear)[0]!).color;
}
