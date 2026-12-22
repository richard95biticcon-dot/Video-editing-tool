/** Exact pictures out of a file, for where a thumbnail from its overview is not precise enough. */
import type { Asset } from '@cutroom/core';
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

export function Still({ image, className }: { image: ImageData | undefined; className?: string | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    if (!image) return c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    c.width = image.width;
    c.height = image.height;
    c.getContext('2d')!.putImageData(image, 0, 0);
  }, [image]);
  return <canvas ref={canvas} className={className} />;
}
