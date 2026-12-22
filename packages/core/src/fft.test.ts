import { expect, it } from 'vitest';
import { Fft } from './fft';

it('finds the pitch of a tone', () => {
  const [re, im] = [Float64Array.from({ length: 256 }, (_, i) => Math.cos((2 * Math.PI * 10 * i) / 256)), new Float64Array(256)];
  new Fft(256).run(re, im);
  const size = Array.from(re, (x, k) => Math.hypot(x, im[k]!));
  expect(size.flatMap((s, k) => (s > 1e-6 ? [k] : []))).toEqual([10, 246]);
  expect(size[10]).toBeCloseTo(128, 6);
});

it('puts the sound together again as it was', () => {
  const sound = Array.from({ length: 1024 }, (_, i) => Math.sin(i * i * 0.01) * 0.7);
  const [re, im] = [Float64Array.from(sound), new Float64Array(1024)];
  const fft = new Fft(1024);
  fft.run(re, im);
  fft.back(re, im);
  expect(Math.max(...sound.map((x, i) => Math.abs(x - re[i]!) + Math.abs(im[i]!)))).toBeLessThan(1e-12);
});
