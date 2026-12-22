/** Moves the edges of a rough mask to where the picture has its edges (guided filter, He, Sun and Tang). */
import { boxMean, type Picture } from './pixels';

/**
 * `mask` holds 0..1 and has the size of the picture. `r` is how many pixels an edge of the mask may be off. Differences in the
 * picture smaller than `flat` (0..1) are not taken for an edge.
 */
export function guided(mask: Float32Array, { width, height, data }: Picture, r: number, flat: number): Float32Array {
  const mean = (values: Float32Array) => boxMean(values, width, height, r);
  const product = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]!);
  const channels = [0, 1, 2].map((c) => Float32Array.from({ length: mask.length }, (_, i) => data[i * 4 + c]! / 255));
  const [red, green, blue] = channels as [Float32Array, Float32Array, Float32Array];
  const means = channels.map(mean) as [Float32Array, Float32Array, Float32Array];
  const meanMask = mean(mask);
  const spread = (a: number, b: number) => {
    const both = mean(product(channels[a]!, channels[b]!));
    return both.map((v, i) => v - means[a]![i]! * means[b]![i]!);
  };
  const [rr, rg, rb, gg, gb, bb] = [spread(0, 0), spread(0, 1), spread(0, 2), spread(1, 1), spread(1, 2), spread(2, 2)] as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
  const shared = channels.map((channel, c) => mean(product(channel, mask)).map((v, i) => v - means[c]![i]! * meanMask[i]!)) as [Float32Array, Float32Array, Float32Array];

  // Per window: mask = a · colour + b, solved with the inverse of the 3 × 3 matrix of the colours' spread.
  const a = [0, 1, 2].map(() => new Float32Array(mask.length)) as [Float32Array, Float32Array, Float32Array];
  const b = new Float32Array(mask.length);
  const e = flat * flat;
  for (let i = 0; i < mask.length; i++) {
    const m00 = rr[i]! + e;
    const m11 = gg[i]! + e;
    const m22 = bb[i]! + e;
    const m01 = rg[i]!;
    const m02 = rb[i]!;
    const m12 = gb[i]!;
    const c00 = m11 * m22 - m12 * m12;
    const c01 = m02 * m12 - m01 * m22;
    const c02 = m01 * m12 - m02 * m11;
    const c11 = m00 * m22 - m02 * m02;
    const c12 = m01 * m02 - m00 * m12;
    const c22 = m00 * m11 - m01 * m01;
    const scale = 1 / (m00 * c00 + m01 * c01 + m02 * c02);
    const [s0, s1, s2] = [shared[0][i]!, shared[1][i]!, shared[2][i]!];
    a[0][i] = (c00 * s0 + c01 * s1 + c02 * s2) * scale;
    a[1][i] = (c01 * s0 + c11 * s1 + c12 * s2) * scale;
    a[2][i] = (c02 * s0 + c12 * s1 + c22 * s2) * scale;
    b[i] = meanMask[i]! - a[0][i]! * means[0][i]! - a[1][i]! * means[1][i]! - a[2][i]! * means[2][i]!;
  }
  const [ar, ag, ab] = a.map(mean) as [Float32Array, Float32Array, Float32Array];
  return mean(b).map((v, i) => Math.min(1, Math.max(0, v + ar[i]! * red[i]! + ag[i]! * green[i]! + ab[i]! * blue[i]!)));
}
