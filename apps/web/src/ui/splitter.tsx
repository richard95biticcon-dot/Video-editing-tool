import { dragPointer } from '../lib/pointer';
import css from './splitter.module.css';

/** The draggable line between two panels. `flip` is for panels that grow towards the left or the top. */
export function Splitter({ axis, value, min, max, flip, onChange, onReset, label }: { axis: 'x' | 'y'; value: number; min: number; max: number; flip?: boolean; onChange: (value: number) => void; onReset?: () => void; label: string }) {
  const put = (next: number) => onChange(Math.round(Math.min(max, Math.max(min, next))));
  const sign = flip ? -1 : 1;
  return (
    <div
      className={css.splitter}
      data-axis={axis}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={(e) => {
        if (e.button === 0) dragPointer(e, { threshold: 1, move: ({ dx, dy }) => put(value + (axis === 'x' ? dx : dy) * sign), cancel: () => onChange(value) });
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const step = { ArrowLeft: axis === 'x' ? -1 : 0, ArrowRight: axis === 'x' ? 1 : 0, ArrowUp: axis === 'y' ? -1 : 0, ArrowDown: axis === 'y' ? 1 : 0 }[e.key];
        if (!step) return;
        e.preventDefault();
        e.stopPropagation();
        put(value + step * sign * 16);
      }}
    />
  );
}
