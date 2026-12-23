/** An outline around something in the picture: drawn in one go or from point to point, and changed point by point afterwards. */
import { outlineOf, pointsOnClip, sidesOf, type Box, type Clip, type MaskPoint } from '@cutroom/core';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, endLive, finishGesture, liveEdit, runEdits, updateGestureMany } from '../../state/project';
import { showWhole, useTransport } from '../../state/transport';
import { setView } from '../../state/view';
import { maskNow, outlineEdits, useDrawing } from './drawing';
import css from './preview.module.css';
import { bends, closest, into, outOf, scaled, traced, withPoint, type Place } from './trace';

type Down = ReactPointerEvent<Element>;
type Line = readonly (readonly [number, number])[];

/** Pixels around the first point in which a click closes the outline. */
const CLOSE = 11;
const FEWEST = 3;
const MOST = 64;

const pathOf = (line: Line): string => line.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
const inLine = (places: readonly Place[]): Line => places.map(({ x, y }) => [x, y]);

/** Draws a new one. Everything on the picture waits for it, and so do the keys that take a point back or end it. */
export function OutlinePen({ width, height, k }: { width: number; height: number; k: number }) {
  const root = useRef<HTMLDivElement>(null);
  const { clipId, places } = useDrawing();
  const drawn = useTransport((s) => s.layers.find((l) => l.clipId === clipId)?.box);
  /** The way of the pointer while it draws, and where it is otherwise. */
  const [way, setWay] = useState<Place[] | null>(null);
  const [pointer, setPointer] = useState<Place | null>(null);
  const box = drawn && scaled(drawn, k);
  const latest = useRef({ box, places });
  latest.current = { box, places };

  const finish = (points: readonly MaskPoint[]) => {
    const { box } = latest.current;
    const made = box && points.length >= FEWEST && runEdits('Draw a mask', outlineEdits(clipId, points.map((p) => into(box, p))));
    setView({ overlay: made ? 'mask' : 'transform' });
  };
  const onPicture = (): Place[] => {
    const { box, places } = latest.current;
    return box ? places.map((p) => outOf(box, p)) : [];
  };

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input, textarea')) return;
      const { places } = latest.current;
      if (e.key === 'Escape') setView({ overlay: 'transform' });
      else if (e.key === 'Enter' && places.length >= FEWEST) finish(bends(onPicture()));
      else if (e.key === 'Backspace' || e.key === 'Delete') useDrawing.setState({ places: places.slice(0, -1) });
      else if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    // The old mask would hide what the new one is meant to show.
    showWhole(clipId);
    return () => {
      window.removeEventListener('keydown', key, true);
      showWhole('');
      useDrawing.setState({ places: [] });
    };
  }, [clipId]);

  if (!box) return <div className={css.markLayer}><p className={css.hint}>Go to a moment where the clip can be seen</p></div>;

  const at = (e: { clientX: number; clientY: number }): Place => {
    const area = root.current!.getBoundingClientRect();
    return { x: e.clientX - area.left, y: e.clientY - area.top };
  };
  const points = places.map((p) => outOf(box, p));
  const closes = (p: Place): boolean => points.length >= FEWEST && Math.hypot(p.x - points[0]!.x, p.y - points[0]!.y) < CLOSE;
  const put = (list: Place[]) => useDrawing.setState({ places: list.map((p) => into(box, p)) });

  const down = (e: Down) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const from = at(e);
    if (closes(from)) return finish(bends(points));
    if (points.length) {
      // Every further press puts one more point, which can still be pulled into place.
      const last = points[points.length - 1]!;
      if (Math.hypot(from.x - last.x, from.y - last.y) < 4) return points.length >= FEWEST ? finish(bends(points)) : undefined;
      if (points.length >= MOST) return undefined;
      put([...points, from]);
      return dragPointer(e, { move: ({ event }) => put([...points, at(event)]), cancel: () => put(points) });
    }
    const went = [from];
    return dragPointer(e, {
      move: ({ event }) => {
        // The browser sums up what happens between two frames. A quick hand would draw corners.
        went.push(...(event.getCoalescedEvents?.().map(at) ?? []), at(event));
        setWay([...went]);
      },
      end: () => {
        setWay(null);
        finish(traced(went));
      },
      cancel: () => setWay(null),
      click: () => put([from]),
    });
  };

  const next = pointer && points.length && !way ? (closes(pointer) ? points : [...points, pointer]) : points;
  const sides = sidesOf(bends(next));
  const open = way ? inLine(way) : sides.slice(0, -1).flat().concat(next.length ? [[next[next.length - 1]!.x, next[next.length - 1]!.y]] : []);
  const back = way ? inLine([way[way.length - 1]!, way[0]!]) : [...(sides[sides.length - 1] ?? []), ...(next.length ? [[next[0]!.x, next[0]!.y] as const] : [])];
  return (
    <div ref={root} className={css.markLayer} onPointerDown={down} onPointerMove={(e) => setPointer(at(e))} onPointerLeave={() => setPointer(null)}>
      <p className={css.hint}>
        {points.length < FEWEST ? (points.length ? 'Click from point to point around it' : 'Draw around it in one go, or click from point to point') : 'Click the first point to close it. Backspace takes the last one away'}
      </p>
      <svg className={css.lines} width={width} height={height}>
        <path data-dark d={pathOf(open)} />
        <path data-back d={pathOf(back)} />
        <path d={pathOf(open)} />
      </svg>
      {!way && points.map(({ x, y }, i) => <i key={i} className={css.dot} data-first={i === 0 && points.length >= FEWEST ? true : undefined} style={{ left: x, top: y }} />)}
    </div>
  );
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The points of an outline that is there. `box` is where the clip is drawn on the stage, `onMove` starts to move all of it. */
export function OutlinePoints({ clip, box, width, height, onMove }: { clip: Clip; box: Box; width: number; height: number; onMove: (e: ReactPointerEvent<HTMLElement>) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const mask = maskNow(clip);
  const room = { width: Math.abs(box.width), height: Math.abs(box.height) };
  const onStage = (points: readonly MaskPoint[]) => pointsOnClip(points, mask, room).map((p) => outOf(box, p));
  const points = onStage(clip.mask.path ?? []);
  const line = pathOf(outlineOf(points));

  const at = (e: { clientX: number; clientY: number }): Place => {
    const area = root.current!.getBoundingClientRect();
    return { x: e.clientX - area.left, y: e.clientY - area.top };
  };
  const edits = (next: readonly MaskPoint[]) => outlineEdits(clip.id, next.map((p) => into(box, p)));
  const change = (title: string, next: readonly MaskPoint[]) => runEdits(title, edits(next));
  const focus = (i: number) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-point="${i}"]`)?.focus());
  /** From a press on a point, or on one that this press has just put on the line. */
  const drag = (e: Down, list: readonly MaskPoint[], i: number, fresh = false) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const [from, start] = [at(e), list[i]!];
    const moved = (p: Place) => list.map((q, j) => (j === i ? { ...q, x: start.x + p.x - from.x, y: start.y + p.y - from.y } : q));
    dragPointer(e, {
      start: beginGesture,
      move: ({ event }) => updateGestureMany(edits(moved(at(event)))),
      end: finishGesture,
      cancel: cancelGesture,
      click: () => fresh && change('Add a point', list),
    });
    focus(i);
  };
  const add = (e: Down) => {
    if (points.length >= MOST) return;
    const { side, at: where } = closest(points, at(e));
    drag(e, withPoint(points, side, where), side + 1, true);
  };
  const turn = (i: number) => change(points[i]!.round ? 'Make it a corner' : 'Make it round', points.map((p, j) => (j === i ? { x: p.x, y: p.y, ...(p.round ? {} : { round: true }) } : p)));
  const key = (e: KeyboardEvent, i: number) => {
    const step = ARROWS[e.key];
    if (step) {
      const by = e.shiftKey ? 10 : 1;
      liveEdit(`outline ${clip.id} ${i}`, edits(points.map((p, j) => (j === i ? { ...p, x: p.x + step[0] * by, y: p.y + step[1] * by } : p))));
    } else if (e.key === 'Enter' || e.key === ' ') turn(i);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && points.length > FEWEST) {
      change('Remove a point', points.filter((_, j) => j !== i));
      focus(Math.min(i, points.length - 2));
    } else if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    // The clip itself is not meant, not even when the last three points have to stay.
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={root} className={css.shape}>
      <svg className={css.lines} width={width} height={height}>
        <path data-inside d={`${line}Z`} onPointerDown={(e) => onMove(e as unknown as ReactPointerEvent<HTMLElement>)} />
        <path data-dark d={`${line}Z`} />
        <path d={`${line}Z`} />
        <path data-grab d={`${line}Z`} onPointerDown={add}><title>Press to put a point here</title></path>
      </svg>
      {points.map(({ x, y, round }, i) => (
        <i
          key={i} role="button" tabIndex={0} className={css.dot} data-point={i} data-round={round} style={{ left: x, top: y }} title={round ? 'Double-click to make it a corner' : 'Double-click to make it round'}
          aria-label={`Point ${i + 1} of ${points.length}, ${round ? 'round' : 'a corner'}. Arrow keys move it, Enter makes it ${round ? 'a corner' : 'round'}, Delete takes it away`}
          onPointerDown={(e) => drag(e, points, i)} onKeyDown={(e) => key(e, i)} onBlur={endLive}
          onDoubleClick={(e) => {
            e.stopPropagation();
            turn(i);
          }}
        />
      ))}
    </div>
  );
}
