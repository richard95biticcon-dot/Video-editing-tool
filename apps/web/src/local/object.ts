/** Turns the rough mask that a model drew around an object into a cutout with clean edges. */
import { finish } from './edges';
import { guided } from './guided';
import { boxMean, regionsOf, shrink, studyFactor, type Picture } from './pixels';

export interface Mask {
  width: number;
  height: number;
  /** 0..1 */
  data: Float32Array;
}

/** Black over everything but what a mask holds, to lay over the picture. */
export function coverOf({ width, height, data }: Mask): Promise<ImageBitmap> {
  const cover = new ImageData(width, height);
  data.forEach((v, i) => (cover.data[i * 4 + 3] = Math.round((1 - v) * 255)));
  return createImageBitmap(cover);
}

/** Bilinear, with the centres of both grids lined up. */
export function resize({ width: w, height: h, data }: Mask, width: number, height: number): Float32Array {
  if (w === width && h === height) return data;
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const fy = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / height - 0.5));
    const above = Math.floor(fy) * w;
    const below = Math.min(h - 1, Math.floor(fy) + 1) * w;
    const ty = fy - Math.floor(fy);
    for (let x = 0; x < width; x++) {
      const fx = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / width - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w - 1, x0 + 1);
      const tx = fx - x0;
      out[y * width + x] = (data[above + x0]! * (1 - tx) + data[above + x1]! * tx) * (1 - ty) + (data[below + x0]! * (1 - tx) + data[below + x1]! * tx) * ty;
    }
  }
  return out;
}

/** Drops crumbs and fills pinholes smaller than this share of the picture. */
const CRUMB = 1 / 5_000;

export function cutObject(picture: Picture, mask: Mask): Picture {
  const factor = studyFactor(picture.width, picture.height);
  const small = shrink(picture, factor);
  const { width, height } = small;
  const reach = Math.max(2, Math.round(Math.max(width, height) / 220));
  const shape = boxMean(guided(resize(mask, width, height), small, reach, 0.06), width, height, 1);
  const gone = Uint8Array.from(shape, (v) => (v < 0.5 ? 1 : 0));
  for (const side of [0, 1]) {
    const { of, regions } = regionsOf(gone.map((is) => (is === side ? 1 : 0)), width, height);
    for (let i = 0; i < gone.length; i++) if (of[i] && regions[of[i]! - 1]!.size < gone.length * CRUMB) gone[i] = 1 - side;
  }
  return finish(picture, { small, factor, gone, shape, noise: 3 });
}
