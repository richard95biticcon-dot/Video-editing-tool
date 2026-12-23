/**
 * How the captions of a finished film are set: how large their letters are, where they stand and how many words come at once. Nothing is read, letters
 * are only recognised by their shape: even in colour, sharp at the edges, about as high as their neighbours, and on one line with them.
 */
import type { Pixels } from './covers';

/** Lines of letters that belong together, in pixels of the picture they are on. */
export interface Lettering {
  /** The middle of all lines. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Height of a capital letter. */
  letter: number;
  lines: number;
  words: number;
  letters: number;
  /** Brightness of the letters, 0 to 255. */
  light: number;
}

/** Something of one colour that may be a letter, or several that touch. */
interface Shape {
  left: number;
  top: number;
  right: number;
  bottom: number;
  colour: readonly [number, number, number];
  /** How much of its box it fills, 0 to 1. */
  full: number;
}

const lightOf = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const heightOf = (s: Shape): number => s.bottom - s.top;
const widthOf = (s: Shape): number => s.right - s.left;

/** The share of the numbers that lies below what comes back. */
function at(numbers: readonly number[], share: number): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
}

/** How far numbers lie around their mean, as a share of it. */
function spread(numbers: readonly number[]): number {
  const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
  return Math.sqrt(numbers.reduce((sum, n) => sum + (n - mean) ** 2, 0) / numbers.length) / mean;
}

/** Shares of the short side of a picture between which letters of captions are high. */
const [LOWEST, HIGHEST] = [0.014, 0.15];
/** Steps of brightness by which a letter stands out from what is around it. */
const STANDS_OUT = 26;

/** The mean brightness around every pixel. */
function around(light: Float32Array, width: number, height: number, reach: number): Float32Array {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += light[y * width + x]!;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1]! + row;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const [above, below] = [Math.max(0, y - reach) * (width + 1), Math.min(height, y + reach + 1) * (width + 1)];
    for (let x = 0; x < width; x++) {
      const [left, right] = [Math.max(0, x - reach), Math.min(width, x + reach + 1)];
      out[y * width + x] = (sums[below + right]! - sums[below + left]! - sums[above + right]! + sums[above + left]!) / ((right - left) * ((below - above) / (width + 1)));
    }
  }
  return out;
}

/** Everything that is brighter than its surroundings, or darker with `sign` below 0, and could be a letter by its size, its colour and its edges. */
function shapesIn({ width, height, data }: Pixels, light: Float32Array, mean: Float32Array, sign: 1 | -1): Shape[] {
  const short = Math.min(width, height);
  const [least, most] = [Math.max(5, LOWEST * short), HIGHEST * short];
  const out: Shape[] = [];
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const stands = (i: number): boolean => sign * (light[i]! - mean[i]!) > STANDS_OUT;
  for (let from = 0; from < seen.length; from++) {
    if (seen[from] || !stands(from)) continue;
    let [size, area, edge, sharp, step, sum, squares] = [1, 0, 0, 0, 0, 0, 0];
    let [left, top, right, bottom] = [width, height, 0, 0];
    const rgb: [number, number, number] = [0, 0, 0];
    stack[0] = from;
    seen[from] = 1;
    while (size) {
      const i = stack[--size]!;
      const [x, y] = [i % width, Math.floor(i / width)];
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
      area++;
      sum += light[i]!;
      squares += light[i]! ** 2;
      for (const c of [0, 1, 2] as const) rgb[c] += data[i * 4 + c]!;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
          const next = i + dy * width + dx;
          if (stands(next)) {
            if (seen[next]) continue;
            seen[next] = 1;
            stack[size++] = next;
          } else if (!dx || !dy) {
            edge++;
            // Two pixels further out the edge is over, however softly the film was compressed.
            const [far, down] = [Math.min(width - 1, Math.max(0, x + 2 * dx)), Math.min(height - 1, Math.max(0, y + 2 * dy))];
            const here = sign * (light[i]! - light[down * width + far]!);
            step += here;
            if (here > STANDS_OUT) sharp++;
          }
        }
      }
    }
    const [w, h] = [right - left, bottom - top];
    if (h < least || h > most || w > 9 * h || w < 0.08 * h || area < 0.1 * w * h || !edge) continue;
    // The gap between two bright letters is dark, but it is open above and below. And soft edges are half of a small letter, so how even it is
    // counts beside how far it stands out.
    const contrast = step / edge;
    if (sharp < 0.75 * edge || contrast < 34 || Math.sqrt(Math.max(0, squares / area - (sum / area) ** 2)) > 0.36 * contrast) continue;
    // Twice the area by the length of the edge is the width of the stroke.
    const stroke = (2 * area) / edge;
    if (stroke > 0.5 * h || stroke < 0.04 * h) continue;
    out.push({ left, top, right, bottom, colour: [rgb[0] / area, rgb[1] / area, rgb[2] / area], full: area / (w * h) });
  }
  return out;
}

const apart = (a: Shape, b: Shape): number => Math.hypot(...a.colour.map((v, i) => v - b.colour[i]!));

interface Line {
  shapes: Shape[];
  letter: number;
  left: number;
  right: number;
  bottom: number;
  words: number;
  letters: number;
}

/** Shapes beside each other that have the height and the ground line of letters. */
function linesOf(shapes: Shape[]): Line[] {
  const sorted = [...shapes].sort((a, b) => a.left - b.left);
  const group = sorted.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
  sorted.forEach((a, i) => {
    const ha = heightOf(a);
    for (let k = i + 1; k < sorted.length; k++) {
      const b = sorted[k]!;
      if (b.left - a.right > 2 * ha) break;
      const hb = heightOf(b);
      const [low, high] = [Math.min(ha, hb), Math.max(ha, hb)];
      const beside = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (high > 2.1 * low || beside < 0.6 * low || b.left - a.right > 0.9 * high || Math.abs(a.bottom - b.bottom) > 0.4 * high || apart(a, b) > 150) continue;
      group[root(k)] = root(i);
    }
  });
  const found = new Map<number, Shape[]>();
  sorted.forEach((s, i) => found.set(root(i), [...(found.get(root(i)) ?? []), s]));
  return [...found.values()].flatMap((all): Line[] => {
    const letter = at(all.map(heightOf), 0.8);
    const ground = at(all.map((s) => s.bottom), 0.5);
    const letters = all.reduce((sum, s) => sum + Math.max(1, Math.round(widthOf(s) / (0.8 * letter))), 0);
    const [left, right] = [Math.min(...all.map((s) => s.left)), Math.max(...all.map((s) => s.right))];
    if (letters < 3 || all.length < 2 || right - left < 1.2 * letter) return [];
    // Leaves and stones lie beside each other as well, but on no line. Commas and the tails of a "g" are the few that may leave it.
    const share = (fits: (s: Shape) => boolean): number => all.filter(fits).length / all.length;
    if (share((s) => Math.abs(s.bottom - ground) <= Math.max(1.5, 0.1 * letter)) < 0.6) return [];
    if (share((s) => heightOf(s) > 0.6 * letter) < 0.7) return [];
    // A fence is the same shape again and again. Capitals can be equally wide, but an L never fills its box like an O.
    if (all.length > 4 && spread(all.map(widthOf)) < 0.12 && spread(all.map((s) => s.full)) < 0.08) return [];
    let words = 1;
    let end = all[0]!.right;
    for (const s of all) {
      if (s.left - end > 0.3 * letter) words++;
      end = Math.max(end, s.right);
    }
    return [{ shapes: all, letter, left, right, bottom: ground, words, letters }];
  });
}

/** The words on a picture, line by line put together as they stand. */
export function letteringIn(picture: Pixels): Lettering[] {
  const { width, height, data } = picture;
  const light = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++) light[i] = lightOf(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
  const mean = around(light, width, height, Math.round(0.05 * Math.min(width, height)));
  return ([1, -1] as const).flatMap((sign) => {
    const lines = linesOf(shapesIn(picture, light, mean, sign)).sort((a, b) => a.bottom - b.bottom);
    const blocks: Line[][] = [];
    for (const line of lines) {
      const above = blocks.find((block) => {
        const last = block.at(-1)!;
        const [low, high] = [Math.min(last.letter, line.letter), Math.max(last.letter, line.letter)];
        const beside = Math.min(last.right, line.right) - Math.max(last.left, line.left);
        return high < 1.4 * low && line.bottom - last.bottom > low && line.bottom - last.bottom < 2.2 * high && beside > 0.4 * Math.min(last.right - last.left, line.right - line.left);
      });
      if (above) above.push(line);
      else blocks.push([line]);
    }
    return blocks.map((block): Lettering => {
      const [left, right] = [Math.min(...block.map((l) => l.left)), Math.max(...block.map((l) => l.right))];
      const shapes = block.flatMap((l) => l.shapes);
      const letter = at(shapes.map(heightOf), 0.8);
      const [top, bottom] = [block[0]!.bottom - letter, block.at(-1)!.bottom];
      const sum = (of: (l: Line) => number): number => block.reduce((n, l) => n + of(l), 0);
      return {
        x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, letter,
        lines: block.length, words: sum((l) => l.words), letters: sum((l) => l.letters), light: at(shapes.map((s) => lightOf(...s.colour)), 0.5),
      };
    });
  });
}

/** How the captions of a film look. */
export interface CaptionLook {
  /** Height of a capital letter as a share of the short side of the picture. */
  letter: number;
  /** The middle of the captions as a share of the height, from the middle of the picture, as captions have it here. */
  y: number;
  /** Words and lines that are on screen at once, when there are many. */
  words: number;
  lines: number;
  /** The share of the looked at frames that have captions. */
  seen: number;
}

/** Shares of frames that show the same kind of lettering in the same place, below which it was chance. */
const ENOUGH = 0.3;

/**
 * What many frames have in common: letters of one size in one place, and other words every time. A name in the corner stays the same, and what
 * stands on a shelf is never in the same place again. Null when there are no captions.
 */
export function captionsIn(frames: readonly (readonly Lettering[])[], { width, height }: Pick<Pixels, 'width' | 'height'>): CaptionLook | null {
  // Nobody puts them into a corner or right at the edge, but shelves, signs and buttons are there.
  const inside = (b: Lettering): boolean => Math.abs(b.y / height - 0.5) < 0.42 && Math.abs(b.x / width - 0.5) < 0.25;
  const all = frames.flatMap((blocks, frame) => blocks.filter(inside).map((block) => ({ ...block, frame })));
  const left = (b: Lettering): number => b.x - b.width / 2;
  const beside = (a: Lettering, b: Lettering): boolean => Math.abs(a.x - b.x) < 0.06 * width || Math.abs(left(a) - left(b)) < 0.03 * width;
  const alike = (a: Lettering, b: Lettering): boolean =>
    Math.abs(Math.log(a.letter / b.letter)) < 0.18 && Math.abs(a.y - b.y) < 1.1 * Math.max(a.letter, b.letter) && beside(a, b) && Math.abs(a.light - b.light) < 80;
  const sameText = (a: Lettering, b: Lettering): boolean => Math.abs(a.x - b.x) + Math.abs(a.width - b.width) < 0.3 * a.letter;
  let best: { found: Lettering[]; worth: number } | null = null;
  for (const one of all) {
    const byFrame = new Map<number, Lettering>();
    for (const other of all) if (alike(one, other) && (byFrame.get(other.frame)?.letters ?? 0) < other.letters) byFrame.set(other.frame, other);
    const found = [...byFrame.values()];
    const texts = found.filter((b, i) => !found.slice(0, i).some((c) => sameText(b, c))).length;
    if (found.length < ENOUGH * frames.length || texts < Math.max(3, 0.25 * found.length)) continue;
    const worth = texts + 0.02 * found.reduce((sum, b) => sum + b.letters, 0);
    if (worth > (best?.worth ?? 0)) best = { found, worth };
  }
  if (!best) return null;
  const { found } = best;
  const usual = (of: (b: Lettering) => number, share: number): number => at(found.map(of), share);
  return {
    letter: usual((b) => b.letter, 0.5) / Math.min(width, height), y: usual((b) => b.y, 0.5) / height - 0.5,
    words: usual((b) => b.words, 0.8), lines: usual((b) => b.lines, 0.8), seen: found.length / frames.length,
  };
}
