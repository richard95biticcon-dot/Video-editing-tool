import type { Asset, ClipCandidate, TranscriptWord } from '@cutroom/core';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clock } from '../../lib/format';
import { usePeaks, useSheet } from '../../lib/media';
import { dragPointer } from '../../lib/pointer';
import { endLive } from '../../state/project';
import { setEdge, trim } from './edits';
import { snapToWord, stepEdge, type Line } from './moments';
import { seekStage, useStage } from './playback';
import css from './strip.module.css';

const FILM = 38;
const WAVE = 24;

const windowFor = ({ start, end }: ClipCandidate, duration: number) => {
  const room = Math.max(5, (end - start) * 0.3);
  return { from: Math.max(0, start - room), to: Math.min(duration, end + room) };
};

/** The moment on a strip of film and sound, with a bit of what lies around it. Both ends can be dragged; they snap to words. */
export function Strip({ asset, moment, words, lines }: { asset: Asset; moment: ClipCandidate; words: TranscriptWord[]; lines: Line[] }) {
  const { id, start, end, opening } = moment;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const needle = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState(() => windowFor(moment, asset.duration));
  const sheet = useSheet(asset);
  const peaks = usePeaks(asset);

  // The view stands still during a drag, and moves on afterwards when an end has come close to its edge.
  useEffect(() => {
    if (dragging) return;
    const margin = (view.to - view.from) * 0.06;
    const tight = (start < view.from + margin && view.from > 0) || (end > view.to - margin && view.to < asset.duration) || end - start < (view.to - view.from) * 0.3;
    if (tight) setView(windowFor(moment, asset.duration));
  }, [dragging, id, start, end]);
  useEffect(() => setView(windowFor(moment, asset.duration)), [id]);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const perSecond = width / (view.to - view.from);
  const x = (seconds: number) => (seconds - view.from) * perSecond;

  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (!c || !width) return;
    const ratio = Math.min(2, devicePixelRatio);
    c.canvas.width = width * ratio;
    c.canvas.height = (FILM + WAVE) * ratio;
    c.scale(ratio, ratio);
    const { thumbs } = asset;
    if (sheet && thumbs) {
      const tile = (thumbs.width / thumbs.height) * FILM;
      for (let left = 0; left < width; left += tile) {
        const index = Math.min(thumbs.count - 1, Math.floor((view.from + (left + tile / 2) / perSecond) / thumbs.interval));
        c.drawImage(sheet, (index % thumbs.cols) * thumbs.width, Math.floor(index / thumbs.cols) * thumbs.height, thumbs.width, thumbs.height, left, 0, tile, FILM);
      }
    }
    if (!peaks) return;
    c.fillStyle = getComputedStyle(c.canvas).color;
    const buckets = peaks.sampleRate / peaks.bucket / perSecond;
    const first = (view.from * peaks.sampleRate) / peaks.bucket;
    for (let left = 0; left < width; left += 3) {
      let peak = 0;
      for (let i = Math.floor(first + left * buckets); i < first + (left + 3) * buckets && i < peaks.data.length; i++) if (peaks.data[i]! > peak) peak = peaks.data[i]!;
      const tall = Math.max(1, (peak / 255) * (WAVE - 5));
      c.fillRect(left, FILM + 3 + (WAVE - 3 - tall) / 2, 2, tall);
    }
  }, [asset, sheet, peaks, width, view, perSecond]);

  // Moved by hand: it changes every frame while playing.
  useEffect(() => {
    const move = () => {
      const { time } = useStage.getState();
      if (!needle.current) return;
      needle.current.hidden = time < view.from || time > view.to;
      needle.current.style.transform = `translateX(${x(time)}px)`;
    };
    move();
    return useStage.subscribe(move);
  }, [view, perSecond]);

  const timeAt = (clientX: number) => view.from + (clientX - box.current!.getBoundingClientRect().left) / perSecond;
  const press = (edge: 'start' | 'end') => (down: PointerEvent<HTMLElement>) => {
    if (down.button !== 0) return;
    down.stopPropagation();
    const grab = timeAt(down.clientX) - moment[edge];
    const over = () => {
      endLive();
      setDragging(false);
    };
    dragPointer(down, {
      start: () => setDragging(true),
      move: ({ x: at, event }) => {
        const wanted = Math.min(view.to, Math.max(view.from, timeAt(at) - grab));
        const seconds = event.altKey ? wanted : snapToWord(words, edge, wanted);
        trim(id, edge, seconds, lines);
        seekStage(edge === 'start' ? seconds : Math.max(0, seconds - 0.05));
      },
      end: over, cancel: over, threshold: 2,
    });
  };
  const step = (edge: 'start' | 'end') => (event: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key] as 1 | -1 | undefined;
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    setEdge(id, edge, stepEdge(event.shiftKey ? lines : words, edge, moment[edge], direction), lines);
  };
  const handle = (edge: 'start' | 'end') => (
    <button
      type="button"
      role="slider"
      className={css.handle}
      data-edge={edge}
      style={{ left: x(moment[edge]) }}
      aria-label={edge === 'start' ? 'Where it starts' : 'Where it ends'}
      aria-valuemin={0}
      aria-valuemax={Math.round(asset.duration)}
      aria-valuenow={Math.round(moment[edge])}
      aria-valuetext={clock(moment[edge])}
      title="Drag to trim. Hold Alt to ignore words. Arrow keys move by word, with Shift by sentence."
      onPointerDown={press(edge)}
      onKeyDown={step(edge)}
    />
  );

  return (
    <div ref={box} className={css.strip} onPointerDown={(e) => {
      if (e.button !== 0) return;
      seekStage(timeAt(e.clientX));
      dragPointer(e, { move: ({ x: at }) => seekStage(Math.min(view.to, Math.max(view.from, timeAt(at)))) });
    }}>
      <canvas ref={canvas} />
      {width > 0 && (
        <>
          <i className={css.dim} style={{ left: 0, width: Math.max(0, x(start)) }} />
          <i className={css.dim} style={{ left: x(end), right: 0 }} />
          <i className={css.frame} style={{ left: x(start), width: Math.max(0, x(end) - x(start)) }} />
          {opening && <i className={css.teaser} style={{ left: x(opening.start), width: Math.max(3, (opening.end - opening.start) * perSecond) }} title="Played first, as a teaser" />}
          <i ref={needle} className={css.needle} />
          {handle('start')}
          {handle('end')}
        </>
      )}
    </div>
  );
}
