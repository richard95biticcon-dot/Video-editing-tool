/** Looks at a picture once, so that words, a logo or a product can be placed on it later without covering what it shows. */
import { tonesOf, type Tones } from '@cutroom/core';
import type { Size } from './convert';
import { fromUs, type Ffmpeg, type RunOptions } from './ffmpeg';

/** The longer side of the copy that is looked at. Small enough to take no time, large enough for the outline of a logo. */
const SIDE = 240;

/** Reads a picture of ours. Null when nothing can be made out in it. */
export async function readTones(ffmpeg: Ffmpeg, path: string, size: Size, options: RunOptions = {}): Promise<Tones | null> {
  const [width, height] = [size.width, size.height].map((side) => Math.max(1, Math.round((side * SIDE) / Math.max(size.width, size.height)))) as [number, number];
  const chunks: Buffer[] = [];
  // The quick way to turn a photo into red, green and blue is two steps off, and a card in the colour of its ground then shows where the photo ends.
  const small = `scale=${width}:${height}:flags=area+accurate_rnd+full_chroma_int+full_chroma_inp,format=rgba`;
  for await (const chunk of ffmpeg.read([...fromUs(path), '-frames:v', '1', '-vf', small, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], options)) chunks.push(chunk);
  const data = Buffer.concat(chunks);
  return data.length >= width * height * 4 ? tonesOf({ data, width, height }) : null;
}
