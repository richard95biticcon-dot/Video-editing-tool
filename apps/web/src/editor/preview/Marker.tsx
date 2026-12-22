/** A box that is put around something in the picture. Dragging beside it draws a new one, and so does the first drag anywhere. */
import { clockTime, exactFps, type Box } from '@cutroom/core';
import { useEffect, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { dragPointer } from '../../lib/pointer';
import { useSequence } from '../../state/project';
import { currentFrame, pause, useTransport } from '../../state/transport';
import { endMark, useMark } from './mark';
import css from './preview.module.css';

type Down = ReactPointerEvent<HTMLElement>;
const CORNERS = [['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Pixels of the sequence. Anything smaller has nothing to recognise it by. */
const SMALLEST = 16;

const between = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({
  cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, width: Math.max(SMALLEST, Math.abs(a.x - b.x)), height: Math.max(SMALLEST, Math.abs(a.y - b.y)), rotation: 0,
});

export function Marker({ width, height }: { width: number; height: number }) {
  const root = useRef<HTMLDivElement>(null);
  const outline = useRef<HTMLDivElement>(null);
  const { mark, placed } = useMark();
  const here = useTransport((s) => !s.playing && s.frame === mark?.frame);
  const seq = useSequence((s) => s);
  const k = width / seq.width;

  useEffect(() => {
    outline.current?.focus({ preventScroll: true });
    const cancel = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      endMark();
    };
    window.addEventListener('keydown', cancel, true);
    return () => {
      window.removeEventListener('keydown', cancel, true);
      useMark.setState({ mark: null });
    };
  }, []);

  if (!mark) return null;
  const { box } = mark;
  const put = (next: Box) => useMark.setState({ placed: true, mark: { ...mark, frame: currentFrame(), box: { ...next, cx: Math.min(seq.width, Math.max(0, next.cx)), cy: Math.min(seq.height, Math.max(0, next.cy)) } } });
  const at = (e: { clientX: number; clientY: number }) => {
    const area = root.current!.getBoundingClientRect();
    return { x: (e.clientX - area.left) / k, y: (e.clientY - area.top) / k };
  };
  const drag = (e: Down, move: (to: { x: number; y: number }, from: { x: number; y: number }) => Box) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    pause();
    const from = at(e);
    dragPointer(e, { move: ({ event }) => put(move(at(event), from)), cancel: () => put(box) });
  };
  const key = (e: KeyboardEvent) => {
    const step = ARROWS[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const by = Math.min(seq.width, seq.height) * 0.01;
    put(e.shiftKey
      ? { ...box, width: Math.max(SMALLEST, box.width + step[0] * by), height: Math.max(SMALLEST, box.height + step[1] * by) }
      : { ...box, cx: box.cx + step[0] * by, cy: box.cy + step[1] * by });
  };

  return (
    <div ref={root} className={css.markLayer} onPointerDown={(e) => drag(e, (to, from) => between(from, to))}>
      <p className={css.hint}>{here ? 'Put the box around what you mean, and close to it' : `Marked at ${clockTime(mark.frame / exactFps(seq.fps))}. Draw a box to mark it here instead`}</p>
      {here && (
        <div
          className={css.markBox} data-placed={placed} tabIndex={0} role="group" aria-label="Box around something in the picture. Arrow keys move it, with Shift they change its size" onKeyDown={key} ref={outline}
          style={{ left: (box.cx - box.width / 2) * k, top: (box.cy - box.height / 2) * k, width: box.width * k, height: Math.min(height * 2, box.height * k) }}
          onPointerDown={placed ? (e) => drag(e, (to, from) => ({ ...box, cx: box.cx + to.x - from.x, cy: box.cy + to.y - from.y })) : undefined}
        >
          {CORNERS.map(([name, sx, sy]) => (
            <i key={name} className={css.corner} data-corner={name} onPointerDown={(e) => drag(e, (to) => between(to, { x: box.cx - (sx * box.width) / 2, y: box.cy - (sy * box.height) / 2 }))} />
          ))}
        </div>
      )}
    </div>
  );
}
