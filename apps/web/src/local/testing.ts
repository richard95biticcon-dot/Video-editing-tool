/** Made-up films for tests, in which every movement is known. */
import { pyramid, type Pyramid } from './flow';

const hash = (x: number, y: number, seed: number): number => {
  const mixed = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  const h = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const ease = (t: number): number => t * t * (3 - 2 * t);

function noise(x: number, y: number, seed: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [ease(x - ix), ease(y - iy)];
  return (hash(ix, iy, seed) * (1 - fx) + hash(ix + 1, iy, seed) * fx) * (1 - fy) + (hash(ix, iy + 1, seed) * (1 - fx) + hash(ix + 1, iy + 1, seed) * fx) * fy;
}

/** Something with large and small detail everywhere. Another seed is another place in the world. */
export const texture = (x: number, y: number, seed: number): number => 40 + 90 * noise(x / 29, y / 29, seed) + 60 * noise(x / 11, y / 11, seed + 1) + 30 * noise(x / 5, y / 5, seed + 2);

/** A frame with the grain of a camera, a new one every time. */
export function frameOf(width: number, height: number, brightness: (x: number, y: number) => number, grain: number): Pyramid {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = brightness(x, y) + 8 * (hash(x, y, 1000 + grain) - 0.5);
  return pyramid({ width, height, data }, 4);
}
