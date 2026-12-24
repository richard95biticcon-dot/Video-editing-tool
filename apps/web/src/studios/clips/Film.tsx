import type { Asset } from '@cutroom/core';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { usePeaks, useSheets } from '../../lib/media';
import { useProject } from '../../state/project';
import { Thumb } from '../../kit';
import { secondOf, shotAt, useCutOf, usePictureAt } from './cuts';
import { useStage } from './playback';
import css from './strip.module.css';

/** Pictures above, sound below, for a stretch of a recording. Of one that is on a finished cut, its cameras are seen, and nothing where it was cut out. */
export function Film({ asset, from, to, width, film, wave }: { asset: Asset; from: number; to: number; width: number; film: number; wave: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cut = useCutOf(asset);
  const assets = useProject((p) => p.assets);
  const films = useMemo(() => (cut?.shots.length ? [...new Set(cut.shots.map((s) => s.assetId))].flatMap((id) => assets[id] ?? []) : [asset]), [cut, assets, asset]);
  const sheets = useSheets(films);
  const ready = sheets.filter(Boolean).length;
  const peaks = usePeaks(asset);
  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (!c || !width) return;
    const perSecond = width / (to - from);
    const ratio = Math.min(2, devicePixelRatio);
    c.canvas.width = width * ratio;
    c.canvas.height = (film + wave) * ratio;
    c.scale(ratio, ratio);
    // Without pictures, the sound gets their room as well.
    const first = films.find((f, i) => f.thumbs && sheets[i])?.thumbs;
    const top = first ? film : 0;
    const tile = first ? (first.width / first.height) * film : width;
    for (let left = 0; first && left < width; left += tile) {
      const time = from + (left + tile / 2) / perSecond;
      const shot = cut ? shotAt(cut.shots, time) : { assetId: asset.id, at: time, start: time, end: time, rate: 1 };
      const at = films.findIndex((f) => f.id === shot?.assetId);
      const [sheet, thumbs] = [sheets[at], films[at]?.thumbs];
      if (!shot || !sheet || !thumbs) continue;
      const index = Math.min(thumbs.count - 1, Math.floor(secondOf(shot, time) / thumbs.interval));
      c.drawImage(sheet, (index % thumbs.cols) * thumbs.width, Math.floor(index / thumbs.cols) * thumbs.height, thumbs.width, thumbs.height, left, 0, tile, film);
    }
    if (!peaks) return;
    c.fillStyle = getComputedStyle(c.canvas).color;
    const tallest = film + wave - top - 5;
    const buckets = peaks.sampleRate / peaks.bucket / perSecond;
    const begin = (from * peaks.sampleRate) / peaks.bucket;
    for (let left = 0; left < width; left += 3) {
      let peak = 0;
      for (let i = Math.floor(begin + left * buckets); i < begin + (left + 3) * buckets && i < peaks.data.length; i++) if (peaks.data[i]! > peak) peak = peaks.data[i]!;
      const tall = Math.max(1, (peak / 255) * tallest);
      const time = from + (left + 1) / perSecond;
      c.globalAlpha = !cut || cut.played.some((r) => time >= r.start && time < r.end) ? 1 : 0.25;
      c.fillRect(left, top + 3 + (tallest - tall) / 2, 2, tall);
    }
  }, [asset, films, ready, cut, peaks, width, from, to, film, wave]);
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

/** The picture that goes with a second of the recording. */
export function PictureAt({ asset, at, className }: { asset: Asset; at: number; className?: string | undefined }) {
  const picture = usePictureAt(asset)(at);
  return <Thumb asset={picture.asset} at={picture.at} scrub={false} badge={false} {...(className ? { className } : {})} />;
}
