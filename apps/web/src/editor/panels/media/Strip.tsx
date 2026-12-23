/** The whole file in one line: its pictures, its sound, where shots change and pauses are, and the marked part. */
import { firstOne, type Asset, type Peaks, type ThumbSheet } from '@cutroom/core';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { clock } from '../../../lib/format';
import { usePeaks, useSheet } from '../../../lib/media';
import { dragPointer } from '../../../lib/pointer';
import { drawBeats } from '../../timeline/ClipPicture';
import { thinOut } from '../../timeline/geometry';
import { useSize } from '../parts';
import css from './media.module.css';
import { mark, panWindow, zoomWindow, type Marks, type Window } from './source';

export function Strip({ asset, time, marks, large, onSeek, onMarks }: { asset: Asset; time: number; marks: Marks; large: boolean; onSeek: (seconds: number) => void; onMarks: (marks: Marks) => void }) {
  const { duration } = asset;
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = useSize(root);
  const [view, setView] = useState<Window>({ from: 0, to: duration });
  const sheet = useSheet(asset.kind === 'video' ? asset : undefined);
  const peaks = usePeaks(asset);
  const zoomed = view.to - view.from < duration - 0.01;

  useEffect(() => setView({ from: 0, to: duration }), [asset.id, duration]);

  // The strip follows playback once the moment leaves it.
  useEffect(() => {
    if (zoomed && (time < view.from || time > view.to)) setView((v) => panWindow(v, duration, time - v.from - (v.to - v.from) * 0.1));
  }, [time, zoomed, view.from, view.to, duration]);

  useEffect(() => {
    const element = root.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0;
      setView((v) => (sideways ? panWindow(v, duration, (sideways / box.width) * (v.to - v.from)) : zoomWindow(v, duration, Math.exp(event.deltaY * 0.002), v.from + ((event.clientX - box.left) / box.width) * (v.to - v.from))));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [duration]);

  useEffect(() => {
    const target = canvas.current;
    if (!target || !width) return;
    const ratio = Math.min(2, devicePixelRatio);
    target.width = Math.round(width * ratio);
    target.height = Math.round(height * ratio);
    const g = target.getContext('2d')!;
    g.scale(ratio, ratio);
    const style = getComputedStyle(target);
    const wave = asset.kind === 'video' ? (sheet && peaks ? height * 0.36 : 0) : height;
    if (sheet && asset.thumbs) drawFrames(g, sheet, asset.thumbs, view, width, height - wave);
    if (peaks) {
      g.fillStyle = style.getPropertyValue('--ok');
      drawWave(g, peaks, view, width, asset.kind === 'video' && !wave ? 0 : height - wave, wave || height);
    }
    const x = (t: number) => ((t - view.from) / (view.to - view.from)) * width;
    const beats = asset.kind === 'audio' ? (asset.beats ?? []) : [];
    if (beats.length) drawBeats(g, thinOut(beats.map((at, i) => ({ x: x(at), nth: i - firstOne(asset) })), asset.repeats?.bar), width, height);
    g.fillStyle = 'rgb(0 0 0 / 0.55)';
    // Between the drums of a song nobody stops talking.
    for (const [from, to] of beats.length ? [] : (asset.silences ?? [])) if (to > view.from && from < view.to) g.fillRect(x(from), height - (wave || height), Math.max(1, x(to) - x(from)), wave || height);
    g.fillStyle = style.getPropertyValue('--text');
    for (const cut of asset.scenes ?? []) if (cut > view.from && cut < view.to) g.fillRect(Math.round(x(cut)), 0, 1, height);
  }, [asset, sheet, peaks, view, width, height]);

  const share = (t: number) => `${((t - view.from) / (view.to - view.from)) * 100}%`;
  const timeAt = (clientX: number) => {
    const box = root.current!.getBoundingClientRect();
    return Math.min(duration, Math.max(0, view.from + ((clientX - box.left) / box.width) * (view.to - view.from)));
  };
  const scrub = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    onSeek(timeAt(event.clientX));
    dragPointer(event, { threshold: 0, move: ({ x }) => onSeek(timeAt(x)) });
  };
  const dragMark = (edge: 'in' | 'out') => (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    dragPointer(event, { move: ({ x }) => { onMarks(mark(marks, edge, timeAt(x))); onSeek(timeAt(x)); }, cancel: () => onMarks(marks) });
  };
  const marked = marks.in !== null || marks.out !== null;
  const [from, to] = [marks.in ?? 0, marks.out ?? duration];
  return (
    <div ref={root} className={css.strip} data-large={large || undefined} data-sound={asset.kind === 'audio' || undefined} title="Drag to look through it. Scroll to zoom in." onPointerDown={scrub} onDoubleClick={() => setView({ from: 0, to: duration })}>
      <canvas ref={canvas} aria-hidden />
      {marked && (
        <>
          <i className={css.dim} style={{ left: 0, right: `calc(100% - ${share(from)})` }} />
          <i className={css.dim} style={{ left: share(to), right: 0 }} />
          <i className={css.marked} style={{ left: share(from), right: `calc(100% - ${share(to)})` }}>
            <b data-edge="in" title="Drag to move the start" onPointerDown={dragMark('in')} />
            <b data-edge="out" title="Drag to move the end" onPointerDown={dragMark('out')} />
          </i>
        </>
      )}
      <i className={css.head} style={{ left: share(time) }} />
      {zoomed && <small className={css.zoomed}>{clock(view.from)} – {clock(view.to)}</small>}
    </div>
  );
}

function drawFrames(g: CanvasRenderingContext2D, sheet: ImageBitmap, thumbs: ThumbSheet, view: Window, width: number, height: number): void {
  const step = Math.max(8, (thumbs.width / thumbs.height) * height);
  for (let x = 0; x < width; x += step) {
    const t = view.from + ((x + step / 2) / width) * (view.to - view.from);
    const index = Math.min(thumbs.count - 1, Math.max(0, Math.floor(t / thumbs.interval)));
    g.drawImage(sheet, (index % thumbs.cols) * thumbs.width, Math.floor(index / thumbs.cols) * thumbs.height, thumbs.width, thumbs.height, x, 0, step, height);
  }
}

function drawWave(g: CanvasRenderingContext2D, peaks: Peaks, view: Window, width: number, top: number, height: number): void {
  const perPixel = ((view.to - view.from) * peaks.sampleRate) / peaks.bucket / width;
  const start = (view.from * peaks.sampleRate) / peaks.bucket;
  for (let x = 0; x < width; x++) {
    let peak = 0;
    const end = Math.max(start + x * perPixel + 1, start + (x + 1) * perPixel);
    for (let i = Math.floor(start + x * perPixel); i < end && i < peaks.data.length; i++) peak = Math.max(peak, peaks.data[i]!);
    const tall = Math.max(1, (peak / 255) * (height - 2));
    g.fillRect(x, top + (height - tall) / 2, 1, tall);
  }
}
