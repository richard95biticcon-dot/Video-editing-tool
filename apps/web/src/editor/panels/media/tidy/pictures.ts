/** Small pictures of files from the ones the server has made already. Nothing is decoded, so a library of hundreds takes a moment. */
import type { Asset } from '@cutroom/core';
import { loadPeaks } from '../../../../lib/media';
import { markOf, outline, type Look } from './alike';

const WIDTH = 96;
/** Where in a video they are taken, as shares of its length. Not at the very ends, which are often black. */
const SHARES = [0.1, 0.3, 0.5, 0.7, 0.9];
const AT_ONCE = 6;

/** Loads a picture and cuts these parts out of it, all made small. Empty when it is not there. */
async function cut(url: string | undefined, signal: AbortSignal, tile: { width: number; height: number; cols: number } | null, wanted: readonly number[]): Promise<ImageData[]> {
  const response = url ? await fetch(url, { signal }) : null;
  if (!response?.ok) return [];
  const sheet = await createImageBitmap(await response.blob());
  const { width, height, cols } = tile ?? { width: sheet.width, height: sheet.height, cols: 1 };
  const tall = Math.max(1, Math.round((WIDTH * height) / width));
  const g = new OffscreenCanvas(WIDTH, tall).getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  const parts = wanted.map((i) => {
    g.clearRect(0, 0, WIDTH, tall);
    g.drawImage(sheet, (i % cols) * width, Math.floor(i / cols) * height, width, height, 0, 0, WIDTH, tall);
    return g.getImageData(0, 0, WIDTH, tall);
  });
  sheet.close();
  return parts;
}

/** The one larger picture there is of a file. It keeps the lines and shades that get lost in the small ones. */
export const stillOf = async (asset: Asset, signal: AbortSignal): Promise<ImageData | undefined> => (await cut(asset.files.poster ?? (asset.kind === 'image' ? asset.files.original : undefined), signal, null, [0]))[0];

/** At each of those moments of a video the pictures right before and after it. Empty when there are none yet. */
export async function moments({ thumbs, files }: Asset, signal: AbortSignal): Promise<ImageData[][]> {
  if (!thumbs) return [];
  const { count } = thumbs;
  const pairs = SHARES.map((share) => [...new Set([Math.floor(share * (count - 1)), Math.ceil(share * (count - 1))])]);
  const pictures = await cut(files.thumbs, signal, thumbs, pairs.flat());
  return pictures.length ? pairs.map((pair) => pair.map(() => pictures.shift()!)) : [];
}

/** Runs through files a few at a time. What cannot be read is left out: a damaged file is no reason to stop. */
export async function each<T>(assets: readonly Asset[], work: (asset: Asset) => Promise<T>, { signal, onDone }: { signal: AbortSignal; onDone?: (done: number) => void }): Promise<Map<string, T>> {
  const results = new Map<string, T>();
  const waiting = [...assets];
  let done = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let asset = waiting.shift(); asset; asset = waiting.shift()) {
      try {
        results.set(asset.id, await work(asset));
      } catch {
        signal.throwIfAborted();
      }
      onDone?.(++done);
    }
  }));
  return results;
}

/** What the comparison needs to know about a file. */
export async function lookAt(asset: Asset, signal: AbortSignal): Promise<Look> {
  const { peaks } = asset.files;
  const look = async (): Promise<ImageData[][]> => {
    if (asset.kind === 'video') return moments(asset, signal);
    const still = asset.kind === 'image' && (await stillOf(asset, signal));
    return still ? [[still]] : [];
  };
  const [pictures, loudness] = await Promise.all([look(), peaks && loadPeaks(peaks).then(outline)]);
  const marks = pictures.map((these) => these.map(markOf));
  return { asset, marks, ...(loudness ? { loudness } : {}) };
}

/** A face this wide belongs to somebody who is the subject, not to a passer-by. */
const LARGE = 0.12;

/** Share of the time with a large face, when somebody looked for faces. */
export function faceShare({ faces }: Asset): number | undefined {
  if (!faces?.samples.length) return undefined;
  return faces.samples.filter((boxes) => boxes.some((b) => b.w > LARGE)).length / faces.samples.length;
}
