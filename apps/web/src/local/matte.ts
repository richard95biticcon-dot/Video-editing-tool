/** Arithmetic for separating people from the background of a video: steady over time and exact at the edges. */
import { boxMean } from './pixels';

/** A square of the frame that is looked at, in fractions of its width and height. */
export interface Window {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Follows a change at once where it is large, because something moved, and only slowly where it is small, because that is
 * the model being undecided. This is what stops the edges from flickering.
 */
export function settle(before: Float32Array, now: Float32Array): Float32Array {
  return now.map((v, i) => {
    const change = Math.abs(v - before[i]!);
    return before[i]! + (v - before[i]!) * Math.min(1, 0.3 + change * 2);
  });
}

/**
 * The part of the frame around everything that belongs to a person, with room to move, or null for the whole frame. It always
 * reaches down to the lower edge, because a body that is cut off there looks complete to the model.
 */
export function windowAround(mask: Float32Array, width: number, height: number, last: Window | null): Window | null {
  let [left, top, right] = [width, height, -1];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (mask[y * width + x]! < 0.5) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
    }
  }
  if (right < 0) return null;
  // Somebody who reaches the rim of what was looked at goes on beyond it.
  const rim = 3;
  if (last && ((last.x > 0 && left < last.x * width + rim) || (last.y > 0 && top < last.y * height + rim) || (last.x + last.w < 1 && right > (last.x + last.w) * width - rim))) return null;
  const room = (right - left) * 0.2 + width * 0.04;
  const x = Math.max(0, left - room) / width;
  const y = Math.max(0, top - (height - top) * 0.15 - height * 0.04) / height;
  const wanted = { x, y, w: Math.min(1, (right + room) / width) - x, h: 1 - y };
  if (wanted.w * wanted.h > 0.8) return null;
  if (!last) return wanted;
  // The view of the model moves gently, or its answer would jump with it.
  const mix = (key: keyof Window) => last[key] + (wanted[key] - last[key]) * 0.3;
  return { x: mix('x'), y: mix('y'), w: mix('w'), h: mix('h') };
}

export interface Lines {
  width: number;
  height: number;
  /** In each window of the small copy: mask = a · brightness + b. */
  a: Float32Array;
  b: Float32Array;
}

/** First half of a guided filter: how the mask follows the brightness of the picture around each pixel of a small copy. */
export function linesOf(mask: Float32Array, light: Float32Array, width: number, height: number, r: number, flat: number): Lines {
  const mean = (values: Float32Array) => boxMean(values, width, height, r);
  const [meanLight, meanMask] = [mean(light), mean(mask)];
  const both = mean(light.map((v, i) => v * mask[i]!));
  const square = mean(light.map((v) => v * v));
  const a = both.map((v, i) => (v - meanLight[i]! * meanMask[i]!) / (square[i]! - meanLight[i]! ** 2 + flat * flat));
  const b = a.map((v, i) => meanMask[i]! - v * meanLight[i]!);
  return { width, height, a: mean(a), b: mean(b) };
}

/** Second half: the mask in full size, as the brightness of limited-range video (16 to 235). `luma` holds the picture's own. */
export function applyLines({ width: w, height: h, a, b }: Lines, luma: Uint8Array, stride: number, width: number, height: number, out: Uint8Array): void {
  const rowA = new Float32Array(w + 1);
  const rowB = new Float32Array(w + 1);
  const at = new Int32Array(width);
  const part = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const fx = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / width - 0.5));
    at[x] = fx | 0;
    part[x] = fx - (fx | 0);
  }
  for (let y = 0; y < height; y++) {
    const fy = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / height - 0.5));
    const above = (fy | 0) * w;
    const below = Math.min(h - 1, (fy | 0) + 1) * w;
    const t = fy - (fy | 0);
    for (let x = 0; x < w; x++) {
      rowA[x] = a[above + x]! * (1 - t) + a[below + x]! * t;
      rowB[x] = b[above + x]! * (1 - t) + b[below + x]! * t;
    }
    rowA[w] = rowA[w - 1]!;
    rowB[w] = rowB[w - 1]!;
    for (let x = 0, i = y * width, k = y * stride; x < width; x++, i++, k++) {
      const x0 = at[x]!;
      const s = part[x]!;
      const line = (rowA[x0]! * (1 - s) + rowA[x0 + 1]! * s) * (luma[k]! / 255) + rowB[x0]! * (1 - s) + rowB[x0 + 1]! * s;
      // A little steeper than the filter's answer, so that inside is fully inside and outside is gone.
      const v = (line - 0.5) * 1.35 + 0.5;
      out[i] = 16.5 + 219 * (v < 0 ? 0 : v > 1 ? 1 : v);
    }
  }
}
