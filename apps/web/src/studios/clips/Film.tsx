import type { Asset } from '@cutroom/core';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { usePeaks, useSheet } from '../../lib/media';
import { useStage } from './playback';
import css from './strip.module.css';

/** Pictures above, sound below, for a stretch of a recording. */
export function Film({ asset, from, to, width, film, wave }: { asset: Asset; from: number; to: number; width: number; film: number; wave: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useSheet(asset);
  const peaks = usePeaks(asset);
  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (!c || !width) return;
    const perSecond = width / (to - from);
    const ratio = Math.min(2, devicePixelRatio);
    c.canvas.width = width * ratio;
    c.canvas.height = (film + wave) * ratio;
    c.scale(ratio, ratio);
    const { thumbs } = asset;
    // Without pictures, the sound gets their room as well.
    const top = sheet && thumbs ? film : 0;
    if (sheet && thumbs) {
      const tile = (thumbs.width / thumbs.height) * film;
      for (let left = 0; left < width; left += tile) {
        const index = Math.min(thumbs.count - 1, Math.floor((from + (left + tile / 2) / perSecond) / thumbs.interval));
        c.drawImage(sheet, (index % thumbs.cols) * thumbs.width, Math.floor(index / thumbs.cols) * thumbs.height, thumbs.width, thumbs.height, left, 0, tile, film);
      }
    }
    if (!peaks) return;
    c.fillStyle = getComputedStyle(c.canvas).color;
    const tallest = film + wave - top - 5;
    const buckets = peaks.sampleRate / peaks.bucket / perSecond;
    const first = (from * peaks.sampleRate) / peaks.bucket;
    for (let left = 0; left < width; left += 3) {
      let peak = 0;
      for (let i = Math.floor(first + left * buckets); i < first + (left + 3) * buckets && i < peaks.data.length; i++) if (peaks.data[i]! > peak) peak = peaks.data[i]!;
      const tall = Math.max(1, (peak / 255) * tallest);
      c.fillRect(left, top + 3 + (tallest - tall) / 2, 2, tall);
    }
  }, [asset, sheet, peaks, width, from, to, film, wave]);
  return <canvas ref={canvas} style={{ height: film + wave }} />;
}

/** Width of an element in whole pixels, kept up to date. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** Where the voice is. Moved by hand, because it changes every frame while playing. */
export function Needle({ from, to, width }: { from: number; to: number; width: number }) {
  const needle = useRef<HTMLElement>(null);
  useEffect(() => {
    const move = () => {
      const { time } = useStage.getState();
      if (!needle.current) return;
      needle.current.hidden = time < from || time > to;
      needle.current.style.transform = `translateX(${((time - from) / (to - from)) * width}px)`;
    };
    move();
    return useStage.subscribe(move);
  }, [from, to, width]);
  return <i ref={needle} className={css.needle} />;
}
