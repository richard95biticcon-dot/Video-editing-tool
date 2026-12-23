/** Exact pictures out of a file, for where a thumbnail from its overview is not precise enough. */
import type { Area, Asset } from '@cutroom/core';
import { useEffect, useRef, useState } from 'react';
import { pixelsOf } from '../ai/frames';

/** Long enough to wait for the end of a movement, too short to notice. */
const SETTLED = 120;

/** What a file shows at some moments. The pictures from before stay until the next ones are there. */
export function useStills(asset: Asset, times: readonly number[], width: number): readonly ImageData[] {
  const [stills, setStills] = useState<readonly ImageData[]>([]);
  const key = times.map((time) => time.toFixed(3)).join(' ');
  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(() => {
      pixelsOf(asset, times, { width, signal: stop.signal }).then((next) => stop.signal.aborted || setStills(next), () => stop.signal.aborted || setStills([]));
    }, SETTLED);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [asset.id, asset.files.proxy, key, width]);
  return stills;
}

/**
 * The same for places that show more and more moments of a file: by the second of the file, and none of them is read twice. Those that cannot be
 * read are missing.
 */
export function useMoments(asset: Asset, times: readonly number[], width: number): ReadonlyMap<number, ImageData> {
  const [seen, setSeen] = useState<ReadonlyMap<number, ImageData>>(new Map());
  const missing = times.filter((time) => !seen.has(time));
  useEffect(() => {
    if (!missing.length) return;
    const stop = new AbortController();
    const show = (images: ImageData[]) => setSeen((now) => new Map([...now, ...images.map((image, i) => [missing[i]!, image] as const)]));
    pixelsOf(asset, missing, { width, signal: stop.signal }).then((images) => stop.signal.aborted || show(images), () => {});
    return () => stop.abort();
  }, [asset.id, asset.files.proxy, missing.join(), width]);
  return seen;
}

const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };

/** `part`: only this piece of the picture, in fractions of it. */
export function Still({ image, part = WHOLE, className }: { image: ImageData | undefined; part?: Area; className?: string | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { x, y, width, height } = part;
  useEffect(() => {
    const c = canvas.current!;
    if (!image) return c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    c.width = Math.round(image.width * width);
    c.height = Math.round(image.height * height);
    c.getContext('2d')!.putImageData(image, -Math.round(image.width * x), -Math.round(image.height * y));
  }, [image, x, y, width, height]);
  return <canvas ref={canvas} className={className} />;
}
