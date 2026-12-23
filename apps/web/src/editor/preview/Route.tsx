/** A way over a map or a photo: clicked from place to place, and changed place by place afterwards. */
import { routeLine, type Box, type Clip, type RouteContent } from '@cutroom/core';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, endLive, finishGesture, liveEdit, runEdits, updateGestureMany, type Edit } from '../../state/project';
import css from './preview.module.css';
import { outOf, type Place } from './trace';
import { endWay, useWay } from './way';

type Down = ReactPointerEvent<Element>;
interface Room {
  width: number;
  height: number;
}

const FEWEST = 2;
const MOST = 40;
/** Pixels around the last place in which another click ends the way. */
const CLOSE = 9;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const away = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.y - b.y);
const inFrame = (p: Place, { width, height }: Room): Place => ({ x: Math.min(1, Math.max(-1, p.x / width - 0.5)), y: Math.min(1, Math.max(-1, p.y / height - 0.5)) });
const onStage = (p: Place, { width, height }: Room): Place => ({ x: (p.x + 0.5) * width, y: (p.y + 0.5) * height });

/** The line through places on the stage, as the picture will have it. */
function lineOf(places: readonly Place[], way: RouteContent['way']) {
  return routeLine({ places: [...places], way }, 1, 1);
}
const pathOf = (points: readonly (readonly [number, number])[]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** Everything on the picture waits for it, and so do the keys that take a place back or end it. */
export function RoutePen(room: Room) {
  const root = useRef<HTMLDivElement>(null);
  const places = useWay((s) => s.places);
  const [pointer, setPointer] = useState<Place | null>(null);
  const enough = places.length >= FEWEST;

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.target as Element | null)?.closest?.('input, textarea')) return;
      const { places } = useWay.getState();
      if (e.key === 'Escape') endWay(null);
      else if (e.key === 'Enter' && places.length >= FEWEST) endWay(places);
      else if (e.key === 'Backspace' || e.key === 'Delete') useWay.setState({ places: places.slice(0, -1) });
      else if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  const at = (e: { clientX: number; clientY: number }): Place => {
    const area = root.current!.getBoundingClientRect();
    return { x: e.clientX - area.left, y: e.clientY - area.top };
  };
  const shown = places.map((p) => onStage(p, room));
  const last = shown.at(-1);
  const down = (e: Down) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const here = at(e);
    if (last && away(here, last) < CLOSE) return void (enough && endWay(places));
    if (places.length >= MOST) return;
    const put = (p: Place) => useWay.setState({ places: [...places, inFrame(p, room)] });
    put(here);
    dragPointer(e, { move: ({ event }) => put(at(event)), cancel: () => useWay.setState({ places }) });
  };

  const next = pointer && last && away(pointer, last) >= CLOSE ? [...shown, pointer] : shown;
  const path = next.length > 1 ? pathOf(lineOf(next, next.length === 2 ? 'arch' : 'curved').points) : '';
  return (
    <div ref={root} className={css.markLayer} onPointerDown={down} onPointerMove={(e) => setPointer(at(e))} onPointerLeave={() => setPointer(null)}>
      <p className={css.hint}>{!places.length ? 'Click the place where the way begins' : !enough ? 'Click the next place' : 'Click on, or press Enter to finish. Backspace takes the last place away'}</p>
      <svg className={css.lines} width={room.width} height={room.height}>
        <path data-dark d={path} />
        <path d={path} />
      </svg>
      {shown.map(({ x, y }, i) => <i key={i} className={css.dot} data-round data-first={(enough && i === shown.length - 1) || undefined} style={{ left: x, top: y }} />)}
    </div>
  );
}

/** The places of a route that is there. `box` is where the clip is drawn on the stage. */
export function RoutePoints({ clip, box, width, height }: Room & { clip: Clip; box: Box }) {
  const root = useRef<HTMLDivElement>(null);
  const { places, way } = clip.shape!.route!;
  const shown = places.map((p) => outOf(box, p));
  const line = lineOf(shown, way);

  const at = (e: { clientX: number; clientY: number }): Place => {
    const area = root.current!.getBoundingClientRect();
    return { x: e.clientX - area.left, y: e.clientY - area.top };
  };
  const edits = (next: readonly Place[]): Edit[] => [{ name: 'set_route', input: { clipIds: [clip.id], places: next.map((p) => inFrame(p, { width, height })) } }];
  const focus = (i: number) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-point="${i}"]`)?.focus());
  /** From a press on a place, or on one that this press has just put on the line. */
  const drag = (e: Down, list: readonly Place[], i: number, fresh = false) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const [from, start] = [at(e), list[i]!];
    dragPointer(e, {
      start: beginGesture,
      move: ({ event }) => {
        const to = at(event);
        updateGestureMany(edits(list.map((q, j) => (j === i ? { x: start.x + to.x - from.x, y: start.y + to.y - from.y } : q))));
      },
      end: finishGesture,
      cancel: cancelGesture,
      click: () => void (fresh && runEdits('Add a place', edits(list))),
    });
    focus(i);
  };
  const add = (e: Down) => {
    if (places.length >= MOST) return;
    const here = at(e);
    const nearest = line.points.reduce((best, [x, y], i) => (away({ x, y }, here) < best.off ? { i, off: away({ x, y }, here) } : best), { i: 0, off: Infinity }).i;
    const [x, y] = line.points[nearest]!;
    const before = line.at.findLastIndex((share) => share <= nearest / (line.points.length - 1));
    const index = Math.min(places.length - 1, before + 1);
    drag(e, shown.toSpliced(index, 0, { x, y }), index, true);
  };
  const remove = (i: number) => {
    if (places.length <= FEWEST) return;
    runEdits('Take a place away', edits(shown.filter((_, j) => j !== i)));
    focus(Math.min(i, places.length - 2));
  };
  const key = (e: KeyboardEvent, i: number) => {
    const step = ARROWS[e.key];
    if (step) {
      const by = e.shiftKey ? 10 : 1;
      liveEdit(`route ${clip.id} ${i}`, edits(shown.map((p, j) => (j === i ? { x: p.x + step[0] * by, y: p.y + step[1] * by } : p))));
    } else if (e.key === 'Delete' || e.key === 'Backspace') remove(i);
    else return;
    // The route itself is not meant, not even when its last two places have to stay.
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={root} className={css.shape}>
      <svg className={css.lines} width={width} height={height}>
        <path data-dark d={pathOf(line.points)} />
        <path d={pathOf(line.points)} />
        <path data-grab d={pathOf(line.points)} onPointerDown={add}><title>Press to put another place here</title></path>
      </svg>
      {shown.map(({ x, y }, i) => (
        <i
          key={i} role="button" tabIndex={0} className={css.dot} data-point={i} data-round style={{ left: x, top: y }} title={places.length > FEWEST ? 'Drag to move it. Double-click to take it away' : 'Drag to move it'}
          aria-label={`Place ${i + 1} of ${places.length}. Arrow keys move it, Delete takes it away`} onPointerDown={(e) => drag(e, shown, i)} onKeyDown={(e) => key(e, i)} onBlur={endLive}
          onDoubleClick={(e) => {
            e.stopPropagation();
            remove(i);
          }}
        />
      ))}
    </div>
  );
}
