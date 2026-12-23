/**
 * What a picture looks like, in a few numbers: enough to write on it so that it can be read, and to keep words off what it shows.
 * Measured once, from a small copy.
 */
import type { Pixels } from './covers';
import type { Area, Tones } from './types';

/** A picture is looked at in this many parts across, and as many down. */
export const PARTS = 8;
/** A part of a see-through picture in which there is nothing to see. */
const NOTHING = '------';

/** From here on a pixel counts as something one sees. */
const SEEN = 128;
/** Differences of the three colours added up. Below the first two of them are the same paint, above the second one stands out from the other. */
const SAME = 42;
const STANDS_OUT = 60;

type Color = readonly [number, number, number];

const hex = (color: readonly number[]): string => color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const away = (data: ArrayLike<number>, i: number, [r, g, b]: Color): number => Math.abs(data[i]! - r) + Math.abs(data[i + 1]! - g) + Math.abs(data[i + 2]! - b);
/** How bright one finds it, 0 to 1. */
const light = (data: ArrayLike<number>, i: number): number => (0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) / 255;

/** The average colour of each part, and how much light and dark there is in it. */
function partsOf({ data, width, height }: Pixels): Pick<Tones, 'colors' | 'busy'> {
  const sums = Array.from({ length: PARTS * PARTS }, () => ({ n: 0, all: 0, r: 0, g: 0, b: 0, light: 0, squares: 0 }));
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y / height) * PARTS) * PARTS;
    for (let x = 0; x < width; x++) {
      const [i, sum] = [(y * width + x) * 4, sums[row + Math.floor((x / width) * PARTS)]!];
      sum.all++;
      if (data[i + 3]! < SEEN) continue;
      const bright = light(data, i);
      sum.n++;
      sum.r += data[i]!;
      sum.g += data[i + 1]!;
      sum.b += data[i + 2]!;
      sum.light += bright;
      sum.squares += bright * bright;
    }
  }
  const empty = (s: (typeof sums)[number]) => s.n < s.all * 0.1 || !s.n;
  return {
    colors: sums.map((s) => (empty(s) ? NOTHING : hex([s.r / s.n, s.g / s.n, s.b / s.n]))).join(''),
    busy: sums.map((s) => (empty(s) ? 0 : Math.min(9, Math.floor(Math.sqrt(Math.max(0, s.squares / s.n - (s.light / s.n) ** 2)) * 20)))).join(''),
  };
}

/** The one colour that is all around the edge, unless there is something else on it. */
function groundOf({ data, width, height }: Pixels): Color | null {
  const rim = Math.max(1, Math.round(Math.min(width, height) * 0.02));
  const edge: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (x < rim || y < rim || x >= width - rim || y >= height - rim) edge.push((y * width + x) * 4);
  }
  const mean = (of: number[]): Color => [0, 1, 2].map((c) => of.reduce((sum, i) => sum + data[i + c]!, 0) / of.length) as unknown as Color;
  // Dust and the noise of a compressed picture count for nothing.
  const first = mean(edge);
  const alike = edge.filter((i) => away(data, i, first) < SAME);
  if (alike.length < edge.length * 0.95) return null;
  const color = mean(alike);
  return alike.every((i) => away(data, i, color) < SAME) ? color : null;
}

/** The smallest rectangle around everything that counts. Single rows and columns with hardly anything in them are dust. */
function roomOf({ width, height }: Pixels, counts: (i: number) => boolean): Area | null {
  const [across, down] = [new Array<number>(width).fill(0), new Array<number>(height).fill(0)];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!counts((y * width + x) * 4)) continue;
      across[x]!++;
      down[y]!++;
    }
  }
  const ends = (line: number[], other: number): [number, number] => {
    const least = Math.max(2, other * 0.012);
    return [line.findIndex((n) => n >= least), line.findLastIndex((n) => n >= least) + 1];
  };
  const [[left, right], [top, bottom]] = [ends(across, height), ends(down, width)];
  return left < 0 || top < 0 ? null : areaOf(left, right, top, bottom, { width, height });
}

function areaOf(left: number, right: number, top: number, bottom: number, { width, height }: Pick<Pixels, 'width' | 'height'>): Area {
  const share = (v: number, of: number) => Math.round((v / of) * 1000) / 1000;
  return { x: share(left, width), y: share(top, height), width: share(right - left, width), height: share(bottom - top, height) };
}

/** Pixels from a point of the outline to where nothing is left. A smoothed edge lies between. */
const EDGE = 2;

/** The colours in which a see-through picture ends, where it meets what is behind it. */
function rimOf({ data, width, height }: Pixels): NonNullable<Tones['rim']> {
  const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[(y * width + x) * 4 + 3]!);
  const found = new Map<number, [number, number, number, number]>();
  let all = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha(x, y) < 200 || Math.min(alpha(x - EDGE, y), alpha(x + EDGE, y), alpha(x, y - EDGE), alpha(x, y + EDGE)) > 60) continue;
      const i = (y * width + x) * 4;
      const key = ((data[i]! >> 5) << 6) | ((data[i + 1]! >> 5) << 3) | (data[i + 2]! >> 5);
      const sum = found.get(key) ?? [0, 0, 0, 0];
      for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!;
      sum[3]++;
      found.set(key, sum);
      all++;
    }
  }
  return [...found.values()]
    .map(([r, g, b, n]) => ({ color: `#${hex([r / n, g / n, b / n])}`, share: Math.round((n / all) * 100) / 100 }))
    .filter(({ share }) => share > 0)
    .sort((a, b) => b.share - a.share)
    .slice(0, 12);
}

type Span = readonly [from: number, to: number];
/** So much of everything that is sharp in a picture lies in its main part. */
const MOST = 0.75;
/** What is no farther away from that than it is long belongs to it as well, if it has at least this much of the sharpest line: the flame above a candle with a label. */
const FAINT = 0.03;

/** The shortest stretch of a line that holds most of it, and of two such stretches the one with more, with what belongs to it at both ends. */
function mainStretch(line: readonly number[]): Span {
  const sums = [0];
  for (const v of line) sums.push(sums.at(-1)! + v);
  const holds = ([from, to]: Span) => sums[to]! - sums[from]!;
  const wanted = sums.at(-1)! * MOST;
  for (let length = 1; wanted && length < line.length; length++) {
    let best: Span = [0, length];
    for (let from = 1; from + length <= line.length; from++) if (holds([from, from + length]) > holds(best)) best = [from, from + length];
    if (holds(best) >= wanted) return best;
  }
  return [0, line.length];
}

function withEnds(line: readonly number[], [from, to]: Span): Span {
  const [least, long] = [Math.max(...line) * FAINT, to - from];
  return [Math.min(from, line.findIndex((v, i) => i >= from - long && v >= least)), Math.max(to, line.findLastIndex((v, i) => i < to + long && v >= least) + 1)];
}

/** Where one looks first in a picture without a ground of its own: most of its sharp edges are there, while what is out of focus has none. */
function mainOf({ data, width, height }: Pixels): Area {
  const step = (i: number, j: number) => Math.abs(data[i]! - data[j]!) + Math.abs(data[i + 1]! - data[j + 1]!) + Math.abs(data[i + 2]! - data[j + 2]!);
  const sharp = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return x && y ? (step(i, i - 4) + step(i, i - width * 4)) ** 2 : 0;
  };
  const sums = (length: number, [from, to]: Span, at: (along: number, beside: number) => number) => Array.from({ length }, (_, along) => {
    let sum = 0;
    for (let beside = from; beside < to; beside++) sum += at(along, beside);
    return sum;
  });
  const columns = (rows: Span) => sums(width, rows, sharp);
  const rows = (cols: Span) => sums(height, cols, (y, x) => sharp(x, y));
  const across = mainStretch(columns([0, height]));
  const [top, bottom] = withEnds(rows(across), mainStretch(rows([0, width])));
  const [left, right] = withEnds(columns([top, bottom]), across);
  return areaOf(left, right, top, bottom, { width, height });
}

export function tonesOf(pixels: Pixels): Tones {
  const { data, width, height } = pixels;
  let through = 0;
  for (let i = 3; i < width * height * 4; i += 4) if (data[i]! < SEEN) through++;
  const clear = through > width * height * 0.01;
  const ground = clear ? null : groundOf(pixels);
  const subject = clear ? roomOf(pixels, (i) => data[i + 3]! >= 40) : ground ? roomOf(pixels, (i) => away(data, i, ground) > STANDS_OUT) : null;
  return {
    ...partsOf(pixels),
    ...(ground ? { ground: `#${hex(ground)}` } : {}),
    ...(subject ? { subject } : { main: mainOf(pixels) }),
    ...(clear ? { rim: rimOf(pixels) } : {}),
  };
}

/** How much there is to see in a rectangle of a picture, 0 to 1. Squared, because one printed label counts for more than soft light all around it. */
export function detailIn({ busy }: Pick<Tones, 'busy'>, { x, y, width, height }: Area): number {
  const share = (part: number, from: number, length: number) => Math.max(0, Math.min(part + 1, (from + length) * PARTS) - Math.max(part, from * PARTS)) / (length * PARTS);
  return [...busy].reduce((sum, level, i) => sum + (Number(level) / 9) ** 2 * share(i % PARTS, x, width) * share(Math.floor(i / PARTS), y, height), 0);
}

const apart = (a: Area, b: Area): boolean => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

/** What there is to see in a rectangle of a picture: its colours, each with how much of it that is, how busy it is from 0 to 9, and how much of it one looks through. */
export function tonesIn({ colors, busy, ground, subject }: Omit<Tones, 'rim'>, area: Area): { shares: Record<string, number>; busy: number; open: number } {
  // The parts are coarse, but where the one thing there is to see begins is known exactly.
  if (subject && apart(area, subject)) return ground ? { shares: { [ground]: 1 }, busy: 0, open: 0 } : { shares: {}, busy: 0, open: 1 };
  const range = (from: number, length: number) => {
    const first = Math.min(PARTS - 1, Math.max(0, Math.floor(from * PARTS + 0.15)));
    const last = Math.min(PARTS - 1, Math.max(first, Math.ceil((from + length) * PARTS - 0.15) - 1));
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  };
  const cells = range(area.y, area.height).flatMap((y) => range(area.x, area.width).map((x) => y * PARTS + x));
  const seen = cells.filter((i) => colors.slice(i * 6, i * 6 + 6) !== NOTHING);
  const shares: Record<string, number> = {};
  for (const i of seen) shares[`#${colors.slice(i * 6, i * 6 + 6)}`] = (shares[`#${colors.slice(i * 6, i * 6 + 6)}`] ?? 0) + 1 / seen.length;
  return {
    shares,
    busy: Math.max(0, ...seen.map((i) => Number(busy[i]))),
    open: 1 - seen.length / cells.length,
  };
}
