import { decodePeaks, type Asset, type Peaks } from '@cutroom/core';
import { useEffect, useState } from 'react';

/** Loaded once per URL and shared by every clip that shows it. A failed load is forgotten, so it can be tried again. */
function shared<T>(load: (url: string) => Promise<T>): (urls: readonly (string | undefined)[]) => (T | null)[] {
  const ready = new Map<string, T>();
  const pending = new Map<string, Promise<T>>();
  return function useShared(urls) {
    const [, redraw] = useState(0);
    useEffect(() => {
      let live = true;
      for (const url of urls) {
        if (!url || ready.has(url)) continue;
        let job = pending.get(url);
        if (!job) {
          job = load(url);
          pending.set(url, job);
          job.then((value) => ready.set(url, value), () => {}).finally(() => pending.delete(url));
        }
        job.then(() => live && redraw((n) => n + 1), () => {});
      }
      return () => {
        live = false;
      };
    }, [urls.join('\n')]);
    return urls.map((url) => (url && ready.get(url)) || null);
  };
}

export async function loadPeaks(url: string): Promise<Peaks> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Waveform ${response.status}`);
  return decodePeaks(new Uint8Array(await response.arrayBuffer()));
}
const usePeaksOf = shared<Peaks>(loadPeaks);

const usePictures = shared<ImageBitmap>(async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Picture ${response.status}`);
  return createImageBitmap(await response.blob());
});

export const usePeaks = (asset: Asset | undefined): Peaks | null => usePeaksOf([asset?.files.peaks])[0]!;
/** Thumbnail sheet of a video, or the still itself. */
export const useSheet = (asset: Asset | undefined): ImageBitmap | null => useSheets([asset])[0]!;
export const useSheets = (assets: readonly (Asset | undefined)[]): (ImageBitmap | null)[] => usePictures(assets.map((asset) => (asset?.thumbs ? asset.files.thumbs : (asset?.files.poster ?? undefined))));
