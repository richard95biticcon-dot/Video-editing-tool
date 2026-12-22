/** A plane with points that can be dragged: colour curves, speed ramps, keyframes, easing and the equaliser are all this. */
import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { cx } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, finishGesture, resetGesture, runEdits, updateGestureMany, type Edit } from '../../state/project';
import css from './graphs.module.css';
import { clamp, type Point } from './maths';

interface Props {
  label: string;
  points: readonly Point[];
  /** Spoken name and tooltip of a point. */
  name: (i: number) => string;
  /** The edits that put a point somewhere else, or remove it when there is no place. They start from the points as they are now. */
  move: (i: number, to: Point | null) => Edit[];
  /** The edits that add a point there. */
  add?: ((at: Point) => Edit[]) | undefined;
  /** What a click beside the points does when it does not add one. */
  onPlane?: ((at: Point) => void) | undefined;
  /** Points that cannot be removed. */
  fixed?: ((i: number) => boolean) | undefined;
  selected?: number | null;
  onSelect?: ((i: number) => void) | undefined;
  /** Drawn behind the points in a space of 100 by 100. */
  children?: ReactNode;
  /** Drawn over the plane, outside of that space. */
  over?: ReactNode;
  className?: string | undefined;
}

/** A point let go this far outside the plane is thrown away. */
const AWAY = 26;

export function Plot({ label, points, name, move, add, onPlane, fixed, selected, onSelect, children, over, className }: Props) {
  const plane = useRef<HTMLDivElement>(null);
  const place = (x: number, y: number): Point => {
    const box = plane.current!.getBoundingClientRect();
    return { x: clamp((x - box.left) / box.width, 0, 1), y: clamp(1 - (y - box.top) / box.height, 0, 1) };
  };
  const away = (x: number, y: number): boolean => {
    const box = plane.current!.getBoundingClientRect();
    return x < box.left - AWAY || x > box.right + AWAY || y < box.top - AWAY || y > box.bottom + AWAY;
  };
  const update = (edits: Edit[]) => (edits.length ? void updateGestureMany(edits) : resetGesture());

  const grab = (i: number) => (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    onSelect?.(i);
    const from = points[i]!;
    const box = plane.current!.getBoundingClientRect();
    dragPointer(event, {
      threshold: 2,
      start: beginGesture,
      move: ({ dx, dy, x, y, event: e }) => {
        if (!fixed?.(i) && away(x, y)) return update(move(i, null));
        const fine = e.altKey ? 0.2 : 1;
        const [sideways, upright] = e.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [1, 0] : [0, 1]) : [1, 1];
        update(move(i, { x: clamp(from.x + (dx / box.width) * fine * sideways, 0, 1), y: clamp(from.y - (dy / box.height) * fine * upright, 0, 1) }));
      },
      end: finishGesture,
      cancel: cancelGesture,
    });
  };

  const press = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    if (!add || onPlane) {
      if (onPlane) dragPointer(event, { threshold: 0, move: ({ x, y }) => onPlane(place(x, y)), click: (e) => onPlane(place(e.clientX, e.clientY)) });
      return;
    }
    dragPointer(event, {
      start: beginGesture,
      move: ({ x, y }) => update(away(x, y) ? [] : add(place(x, y))),
      end: finishGesture,
      cancel: cancelGesture,
      click: (e) => void runEdits('Add point', add(place(e.clientX, e.clientY))),
    });
  };

  const remove = (i: number) => {
    if (!fixed?.(i)) runEdits('Remove point', move(i, null));
  };
  const onKey = (i: number) => (event: KeyboardEvent) => {
    const by = (event.shiftKey ? 10 : 1) / 100;
    const step = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[event.key];
    if (step) runEdits('Move point', move(i, { x: clamp(points[i]!.x + step[0]!, 0, 1), y: clamp(points[i]!.y + step[1]!, 0, 1) }));
    else if (event.key === 'Delete' || event.key === 'Backspace') remove(i);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={cx(css.plot, className)} role="group" aria-label={label}>
      <div
        ref={plane}
        className={css.plane}
        onPointerDown={press}
        onDoubleClick={(e) => {
          if (add && onPlane && e.target === e.currentTarget) runEdits('Add point', add(place(e.clientX, e.clientY)));
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>{children}</svg>
        {over}
        {points.map((point, i) => (
          <button
            key={i}
            type="button"
            className={css.point}
            style={{ left: `${point.x * 100}%`, top: `${(1 - point.y) * 100}%` }}
            aria-label={name(i)}
            aria-pressed={selected === undefined ? undefined : selected === i}
            title={name(i)}
            onPointerDown={grab(i)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              remove(i);
            }}
            onFocus={() => onSelect?.(i)}
            onKeyDown={onKey(i)}
          />
        ))}
      </div>
    </div>
  );
}
