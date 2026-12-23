import { SILENCE_DB, exactFps, momentIn, roundOf, sourceTimeAt, type Asset, type Clip } from '@cutroom/core';
import { memo, useEffect, useRef } from 'react';
import { usePeaks, useSheet } from '../../lib/media';

interface Props {
  clip: Clip;
  asset: Asset;
  fps: number;
  /** Pixels per frame. */
  ppf: number;
  height: number;
  /** Visible part of the clip in its own pixels. Only this much is drawn, however long the clip is. */
  from: number;
  to: number;
}

/** Filmstrip and waveform. Both follow speed changes, ramps, reversing and fades, because they ask core for each source time. */
export const ClipPicture = memo(function ClipPicture({ clip, asset, fps, ppf, height, from, to }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useSheet(clip.kind === 'audio' ? undefined : asset);
  const peaks = usePeaks(asset.hasAudio ? asset : undefined);
  const width = Math.max(1, Math.round(to - from));

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    element.width = Math.round(width * dpr);
    element.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    const picture = clip.kind !== 'audio';
    const sound = peaks && !clip.audio.muted && clip.speed !== 0;
    const waveHeight = picture ? Math.min(18, height * 0.34) : height;
    if (picture && sheet) drawFilm(ctx, sheet, height);
    if (sound) drawWave(ctx, height - waveHeight, waveHeight, picture);

    function drawFilm(c: CanvasRenderingContext2D, image: ImageBitmap, h: number): void {
      const cell = asset.thumbs ?? { cols: 1, rows: 1, count: 1, interval: Infinity, width: image.width, height: image.height };
      const w = Math.max(12, (cell.width / cell.height) * h);
      for (let i = Math.floor(from / w); i * w < to; i++) {
        const time = asset.thumbs ? momentIn(asset, sourceTimeAt(clip, Math.min(clip.duration - 1, (i * w) / ppf), fps)) : 0;
        const index = Math.min(cell.count - 1, Math.max(0, Math.round(time / cell.interval) || 0));
        c.drawImage(image, (index % cell.cols) * cell.width, Math.floor(index / cell.cols) * cell.height, cell.width, cell.height, i * w - from, 0, w, h);
      }
      c.fillStyle = 'rgb(12 14 20 / 0.25)';
      c.fillRect(0, 0, width, h);
    }

    function drawWave(c: CanvasRenderingContext2D, top: number, h: number, overPicture: boolean): void {
      if (!peaks) return;
      const perSecond = peaks.sampleRate / peaks.bucket;
      const volume = clip.audio.volume <= SILENCE_DB ? 0 : 10 ** (clip.audio.volume / 20);
      if (overPicture) {
        c.fillStyle = 'rgb(8 10 14 / 0.62)';
        c.fillRect(0, top, width, h);
      }
      c.fillStyle = overPicture ? 'rgb(140 225 190 / 0.95)' : 'rgb(255 255 255 / 0.62)';
      const middle = overPicture ? top + h : top + h / 2;
      const reach = overPicture ? h - 1 : h / 2 - 1;
      const round = roundOf(asset, clip)?.round ?? Infinity;
      let last = sourceTimeAt(clip, from / ppf, fps);
      for (let x = 0; x < width; x++) {
        const frame = (from + x + 1) / ppf;
        const now = sourceTimeAt(clip, frame, fps);
        const [early, late] = [Math.min(last, now), Math.max(last, now)];
        const at = momentIn(asset, early, clip);
        const a = Math.floor(at * perSecond);
        const b = Math.max(a + 1, Math.ceil((at + late - early) * perSecond));
        last = now;
        // A line where a sound begins again, as long as there is room between two of them.
        if (Math.floor(early / round) !== Math.floor(late / round) && round > 8 * (late - early)) c.fillRect(x, top, 1, h);
        let peak = 0;
        for (let i = Math.max(0, a); i < b && i < peaks.data.length; i++) if (peaks.data[i]! > peak) peak = peaks.data[i]!;
        const fade = Math.min(1, clip.audio.fadeIn ? frame / clip.audio.fadeIn : 1, clip.audio.fadeOut ? (clip.duration - frame) / clip.audio.fadeOut : 1);
        // Stored on a square-root scale; gain works on amplitude, so its square root applies here.
        const size = Math.min(1, (peak / 255) * Math.sqrt(volume * Math.max(0, fade))) * reach;
        if (overPicture) c.fillRect(x, middle - size, 1, size);
        else c.fillRect(x, middle - size, 1, Math.max(1, size * 2));
      }
    }
  }, [clip, asset, fps, ppf, height, from, to, width, sheet, peaks]);

  return <canvas ref={canvas} aria-hidden style={{ position: 'absolute', left: from, top: 0, width, height }} />;
});

/** Where a level sits on a clip that is `height` tall: 0 dB at a third from the top, silence at the bottom. */
export function levelToY(db: number, height: number): number {
  const amount = db <= SILENCE_DB ? 0 : Math.sqrt(10 ** (db / 20));
  const top = Math.sqrt(10 ** (12 / 20));
  return height - (amount / top) * (height - 4) - 2;
}

export function yToLevel(y: number, height: number): number {
  const top = Math.sqrt(10 ** (12 / 20));
  const amount = ((height - 2 - y) / (height - 4)) * top;
  if (amount <= 0.03) return SILENCE_DB;
  return Math.min(12, Math.max(SILENCE_DB, 20 * Math.log10(amount ** 2)));
}

export const frameSeconds = (frames: number, fps: number): number => frames / exactFps(fps);
