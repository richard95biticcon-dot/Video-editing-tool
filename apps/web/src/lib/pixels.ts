/** Reading single colours out of a picture. */
import type { Pixels } from '../brandkit/colors';

/** Channels may be this far off, all three together, and still belong to the same thing. */
const ALIKE = 60;

/**
 * The colour at a place, given as fractions from the top left corner. Footage is never the same in two neighbouring pixels, so everything
 * within `around` pixels that is like the one in the middle is averaged. What lies on the other side of an edge is not.
 */
export function colorAt({ data, width, height }: Pixels, x: number, y: number, around: number): string {
  const [cx, cy] = [Math.min(width - 1, Math.max(0, Math.floor(x * width))), Math.min(height - 1, Math.max(0, Math.floor(y * height)))];
  const middle = (cy * width + cx) * 4;
  const sum = [0, 0, 0];
  let count = 0;
  for (let j = Math.max(0, cy - around); j <= Math.min(height - 1, cy + around); j++) {
    for (let i = Math.max(0, cx - around); i <= Math.min(width - 1, cx + around); i++) {
      const at = (j * width + i) * 4;
      if (sum.reduce((off, _, c) => off + Math.abs(data[at + c]! - data[middle + c]!), 0) > ALIKE) continue;
      sum.forEach((_, c) => (sum[c]! += data[at + c]!));
      count++;
    }
  }
  return `#${sum.map((v) => Math.round(v / count).toString(16).padStart(2, '0')).join('')}`;
}
