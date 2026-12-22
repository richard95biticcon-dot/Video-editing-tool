/** Takes a stretch of sound apart into its pitches and puts it together again. */
export class Fft {
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;

  /** `size` is a power of two. */
  constructor(readonly size: number) {
    this.cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size));
    this.sin = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / size));
  }

  /** In place, on the real and the imaginary halves of `size` numbers. */
  run(re: Float64Array, im: Float64Array): void {
    const { size, cos, sin } = this;
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i >= j) continue;
      const [x, y] = [re[i]!, im[i]!];
      re[i] = re[j]!;
      im[i] = im[j]!;
      re[j] = x;
      im[j] = y;
    }
    for (let width = 2; width <= size; width *= 2) {
      const step = size / width;
      const middle = width / 2;
      for (let at = 0; at < size; at += width) {
        for (let k = 0; k < middle; k++) {
          const a = at + k;
          const b = a + middle;
          const c = cos[k * step]!;
          const s = sin[k * step]!;
          const x = re[b]! * c - im[b]! * s;
          const y = re[b]! * s + im[b]! * c;
          re[b] = re[a]! - x;
          im[b] = im[a]! - y;
          re[a] = re[a]! + x;
          im[a] = im[a]! + y;
        }
      }
    }
  }

  /** From pitches back to sound. */
  back(re: Float64Array, im: Float64Array): void {
    this.run(im, re);
    for (let i = 0; i < this.size; i++) {
      re[i]! /= this.size;
      im[i]! /= this.size;
    }
  }
}
