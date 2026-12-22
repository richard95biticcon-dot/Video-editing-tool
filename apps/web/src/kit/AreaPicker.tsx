/** A frame of a recording with a box that marks a piece of it. Dragging beside the box draws a new one. */
import type { Area, Asset } from '@cutroom/core';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { pixelsOf } from '../ai/frames';
import { cx } from '../lib/format';
import { dragPointer } from '../lib/pointer';
import { Spinner } from '../ui';
import css from './area.module.css';

interface Spot {
  x: number;
  y: number;
}
type Down = ReactPointerEvent<HTMLElement>;

const CORNERS = [['nw', 0, 0], ['ne', 1, 0], ['sw', 0, 1], ['se', 1, 1]] as const;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const SMALLEST = 0.03;
const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const four = (n: number): number => Math.round(n * 10_000) / 10_000;

/** The box with these two corners, inside the picture. */
function between(a: Spot, b: Spot): Area {
  const [left, top] = [clamp(Math.min(a.x, b.x), 0, 1 - SMALLEST), clamp(Math.min(a.y, b.y), 0, 1 - SMALLEST)];
  return { x: four(left), y: four(top), width: four(clamp(Math.max(a.x, b.x) - left, SMALLEST, 1 - left)), height: four(clamp(Math.max(a.y, b.y) - top, SMALLEST, 1 - top)) };
}
const moved = (a: Area, dx: number, dy: number): Area => ({ ...a, x: four(clamp(a.x + dx, 0, 1 - a.width)), y: four(clamp(a.y + dy, 0, 1 - a.height)) });

/** One frame of a file. Null while it is read, and when it cannot be. */
function useStill(asset: Asset, at: number): { image: ImageData | null; failed: boolean } {
  const [still, setStill] = useState<{ image: ImageData | null; failed: boolean }>({ image: null, failed: false });
  useEffect(() => {
    const stop = new AbortController();
    setStill({ image: null, failed: false });
    pixelsOf(asset, [at], { width: 640, signal: stop.signal }).then(([image]) => stop.signal.aborted || setStill({ image: image ?? null, failed: !image }), () => stop.signal.aborted || setStill({ image: null, failed: true }));
    return () => stop.abort();
  }, [asset.id, asset.files.proxy, at]);
  return still;
}

interface Props {
  asset: Asset;
  /** Seconds in the file. */
  at: number;
  /** What the box is around: "the camera picture". */
  what: string;
  value: Area;
  onChange: (area: Area) => void;
  onDone: () => void;
  /** Another piece of the picture, dashed. It can be moved, and its size follows from something else. */
  other?: { what: string; area: Area; onMove: (area: Area) => void } | undefined;
}

export function AreaPicker({ asset, at, what, value, onChange, onDone, other }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { image, failed } = useStill(asset, at);
  useEffect(() => {
    if (!image || !canvas.current) return;
    canvas.current.width = image.width;
    canvas.current.height = image.height;
    canvas.current.getContext('2d')!.putImageData(image, 0, 0);
  }, [image]);

  const spot = (e: { clientX: number; clientY: number }): Spot => {
    const { left, top, width, height } = root.current!.getBoundingClientRect();
    return { x: (e.clientX - left) / width, y: (e.clientY - top) / height };
  };
  const drag = (e: Down, before: Area, put: (area: Area) => void, next: (to: Spot, from: Spot) => Area) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const from = spot(e);
    dragPointer(e, {
      move: ({ event }) => put(next(spot(event), from)), end: onDone,
      cancel: () => {
        put(before);
        onDone();
      },
    });
  };
  const key = (area: Area, put: (area: Area) => void, resizes: boolean) => (e: KeyboardEvent) => {
    const step = ARROWS[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const [dx, dy] = [step[0] * 0.005, step[1] * 0.005];
    put(e.shiftKey && resizes ? between(area, { x: area.x + area.width + dx, y: area.y + area.height + dy }) : moved(area, dx, dy));
  };
  const place = ({ x, y, width, height }: Area) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });

  return (
    <div ref={root} className={css.picture} style={{ aspectRatio: `${asset.width || 16} / ${asset.height || 9}` }} onPointerDown={(e) => drag(e, value, onChange, (to, from) => between(from, to))}>
      <canvas ref={canvas} aria-hidden hidden={!image} />
      {!image && <p>{failed ? 'This frame cannot be shown.' : <Spinner size={16} />}</p>}
      {other && (
        <div
          className={cx(css.box, css.other)} style={place(other.area)} tabIndex={0} role="group" title={`Drag to choose ${other.what}`} aria-label={`Box around ${other.what}. Arrow keys move it`}
          onPointerDown={(e) => drag(e, other.area, other.onMove, (to, from) => moved(other.area, to.x - from.x, to.y - from.y))} onKeyDown={key(other.area, other.onMove, false)} onKeyUp={onDone}
        />
      )}
      <div
        className={css.box} style={place(value)} tabIndex={0} role="group" aria-label={`Box around ${what}. Arrow keys move it, with Shift they change its size`}
        onPointerDown={(e) => drag(e, value, onChange, (to, from) => moved(value, to.x - from.x, to.y - from.y))} onKeyDown={key(value, onChange, true)} onKeyUp={onDone}
      >
        {CORNERS.map(([name, right, down]) => (
          <i key={name} data-corner={name} onPointerDown={(e) => drag(e, value, onChange, (to) => between(to, { x: value.x + (right ? 0 : value.width), y: value.y + (down ? 0 : value.height) }))} />
        ))}
      </div>
    </div>
  );
}
