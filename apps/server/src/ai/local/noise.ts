/** How noisy a picture is. */

const middle = (values: Float32Array): number => (values.length ? values.sort()[values.length >> 1]! : 0);
/** From the middle of the distances to the usual measure of spread. */
const SPREAD = 0.6745;
/** Phones smear their noise into blotches, which are found again in a smaller picture. Plain noise is half as strong there. */
const BLOTCHES = 1.6;
/** Every so many pixels is enough to go by. */
const LOOKS = 60_000;

/** What changes from one pixel to the next and back again across four of them. Edges are rarer than plain areas, so the middle leaves them out. */
function fineDetail(picture: Uint8Array, width: number): number {
  const height = Math.floor(picture.length / width);
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 4 / LOOKS))) * 2;
  const values: number[] = [];
  for (let y = 0; y + 1 < height; y += step) {
    for (let x = 0; x + 1 < width; x += step) {
      const at = y * width + x;
      // What is black or clipped has lost its noise.
      if (picture[at]! > 20 && picture[at]! < 230) values.push(Math.abs(picture[at]! - picture[at + 1]! - picture[at + width]! + picture[at + width + 1]!) / 2);
    }
  }
  return middle(Float32Array.from(values)) / SPREAD;
}

function half(picture: Uint8Array, width: number): Uint8Array {
  const [w, h] = [width >> 1, Math.floor(picture.length / width) >> 1];
  const small = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, at = y * 2 * width; x < w; x++, at += 2) small[y * w + x] = (picture[at]! + picture[at + 1]! + picture[at + width]! + picture[at + width + 1]! + 2) >> 2;
  return small;
}

/** What is different a moment later. Where nothing moves that is noise alone, however fine the pattern of a carpet is. */
function restless(now: Uint8Array, next: Uint8Array): number {
  const step = Math.max(1, Math.floor(now.length / LOOKS));
  const values = new Float32Array(Math.floor(now.length / step));
  for (let i = 0; i < values.length; i++) values[i] = Math.abs(now[i * step]! - next[i * step]!);
  return middle(values) / SPREAD / Math.SQRT2;
}

/**
 * The usual distance of a value from the right one, in steps of 1/255. `next` is the picture after it, when there is one. A carpet is fine but
 * does not change, noise that a phone has saved many times over hardly changes, and a camera that moves changes everything: so both count.
 */
export function noiseOf(picture: Uint8Array, next: Uint8Array | null, width: number): number {
  const fine = Math.max(fineDetail(picture, width), BLOTCHES * fineDetail(half(picture, width), width >> 1));
  return next ? Math.sqrt(fine * Math.min(fine, restless(picture, next))) : fine;
}
