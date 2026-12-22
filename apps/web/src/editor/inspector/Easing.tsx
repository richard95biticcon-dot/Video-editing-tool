/** How a value gets from one keyframe to the next: ready curves, or one shaped by hand. */
import { ease, type Ease, type EaseName } from '@cutroom/core';
import { SplinePointer } from 'lucide-react';
import type { Edit } from '../../state/project';
import { Tip } from '../../ui';
import css from './graphs.module.css';
import { bezierOf, clamp, curvePath, type Point } from './maths';
import { Plot } from './Plot';

const CURVES: { id: EaseName; name: string }[] = [
  { id: 'hold', name: 'Hold, then jump' }, { id: 'linear', name: 'Even speed (linear)' }, { id: 'in', name: 'Starts slowly (ease in)' }, { id: 'out', name: 'Ends slowly (ease out)' }, { id: 'inOut', name: 'Starts and ends slowly (ease in and out)' },
  { id: 'expo', name: 'Fast, then settles (expo)' }, { id: 'back', name: 'Overshoots (back)' }, { id: 'elastic', name: 'Springs (elastic)' }, { id: 'bounce', name: 'Bounces' },
];

/** Curves that overshoot need room above and below. */
const icon = (id: EaseName): string => curvePath((x) => 0.12 + ease(id, x) * 0.68, 40);

export function EasingPicker({ value, onChange, label = 'How it gets to the next keyframe' }: { value: Ease; onChange: (ease: Ease) => void; label?: string }) {
  const own = typeof value !== 'string';
  return (
    <div className={css.easings} role="group" aria-label={label}>
      {CURVES.map(({ id, name }) => (
        <Tip key={id} label={name}>
          <button type="button" aria-label={name} aria-pressed={value === id} onClick={() => onChange(id)}><svg viewBox="-4 -4 108 108" preserveAspectRatio="none" aria-hidden><path d={icon(id)} /></svg></button>
        </Tip>
      ))}
      <Tip label="Shape it yourself (bezier)">
        <button type="button" aria-label="Shape it yourself (bezier)" aria-pressed={own} onClick={() => !own && onChange(bezierOf(value))}><SplinePointer size={14} /></button>
      </Tip>
    </div>
  );
}

/** The plane shows half a step below the start and above the end, so a curve can swing past both. */
const toPlane = (v: number): number => (v + 0.5) / 2;
const fromPlane = (y: number): number => Math.round((y * 2 - 0.5) * 100) / 100;

export function BezierPlot({ value, write }: { value: [number, number, number, number]; write: (ease: Ease) => Edit[] }) {
  const [x1, y1, x2, y2] = value;
  const move = (i: number, to: Point | null): Edit[] => {
    const [x, y] = to ? [Math.round(clamp(to.x, 0, 1) * 100) / 100, fromPlane(to.y)] : [0, 0];
    return write(i ? [x1, y1, x, y] : [x, y, x2, y2]);
  };
  const at = (v: number) => (1 - toPlane(v)) * 100;
  return (
    <Plot label="Shape of the curve" points={[{ x: x1, y: toPlane(y1) }, { x: x2, y: toPlane(y2) }]} fixed={() => true} move={move} name={(i) => (i ? 'How it ends' : 'How it starts')}>
      <path className={css.grid} d={`M0 ${at(0)}H100M0 ${at(1)}H100`} />
      <path className={css.axis} d={`M0 ${at(0)}L${x1 * 100} ${at(y1)}M100 ${at(1)}L${x2 * 100} ${at(y2)}`} />
      <path d={curvePath((x) => toPlane(ease(value, x)))} />
    </Plot>
  );
}
