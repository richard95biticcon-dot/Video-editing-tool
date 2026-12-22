import { decodePeaks, type Asset, type Peaks } from '@cutroom/core';
import { useEffect, useState } from 'react';

/** Loaded once per URL and shared by every clip that shows it. A failed load is forgotten, so it can be tried again. */
function shared<T>(load: (url: string) => Promise<T>): (url: string | undefined) => T | null {
  const ready = new Map<string, T>();
  const pending = new Map<string, Promise<T>>();
  return function useShared(url) {
    const [, redraw] = useState(0);
    useEffect(() => {
      if (!url || ready.has(url)) return;
      let live = true;
      let job = pending.get(url);
      if (!job) {
        job = load(url);
        pending.set(url, job);
        job.then((value) => ready.set(url, value), () => {}).finally(() => pending.delete(url));
      }
      job.then(() => live && redraw((n) => n + 1), () => {});
      return () => {
        live = false;
      };
    }, [url]);
    return (url && ready.get(url)) || null;
  };
}

export async function loadPeaks(url: string): Promise<Peaks> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Waveform ${response.status}`);
  return decodePeaks(new Uint8Array(await response.arrayBuffer()));
}
const usePeaksUrl = shared<Peaks>(loadPeaks);

const usePictureUrl = shared<ImageBitmap>(async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Picture ${response.status}`);
  return createImageBitmap(await response.blob());
});

export const usePeaks = (asset: Asset | undefined): Peaks | null => usePeaksUrl(asset?.files.peaks);
/** Thumbnail sheet of a video, or the still itself. */
export const useSheet = (asset: Asset | undefined): ImageBitmap | null => usePictureUrl(asset?.thumbs ? asset.files.thumbs : (asset?.files.poster ?? undefined));
