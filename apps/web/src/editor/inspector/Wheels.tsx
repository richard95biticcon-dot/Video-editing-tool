/** Three colour wheels: shadows, midtones and highlights, each with its brightness underneath. */
import type { Clip, Wheel } from '@cutroom/core';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, finishGesture, runEdits, updateGestureMany, type Edit } from '../../state/project';
import { NumberField, Slider } from '../../ui';
import { useProperty } from '../properties';
import css from './graphs.module.css';
import { clamp, pushOf, withPush } from './maths';
import { Part } from './section';

const RANGES = [{ key: 'lift', name: 'Shadows' }, { key: 'gamma', name: 'Midtones' }, { key: 'gain', name: 'Highlights' }] as const;
/** The push at the rim of a wheel, and at both ends of the brightness slider. */
const RIM = 0.3;
const LEVEL = 0.5;

export const wheelChanged = (wheel: Wheel): boolean => Math.abs(wheel.r) + Math.abs(wheel.g) + Math.abs(wheel.b) + Math.abs(wheel.y) > 0.0005;

export function Wheels({ clips }: { clips: Clip[] }) {
  return (
    <Part words="wheels lift gamma gain shadows midtones highlights trackball" className={css.wheels}>
      {RANGES.map(({ key, name }) => <ColorWheel key={key} clips={clips} part={key} name={name} />)}
    </Part>
  );
}

function ColorWheel({ clips, part, name }: { clips: Clip[]; part: 'lift' | 'gamma' | 'gain'; name: string }) {
  const wheel = clips[0]!.color[part];
  const ids = clips.map((c) => c.id);
  const level = useProperty(clips, `color.${part}.y`);
  const push = pushOf(wheel);
  const away = Math.hypot(push.x, push.y);
  const k = away > RIM ? RIM / away : 1;
  const to = (x: number, y: number): Edit[] => {
    const far = Math.max(1, Math.hypot(x, y) / RIM);
    return [{ name: 'set_color', input: { clipIds: ids, [part]: withPush(wheel, x / far, y / far) } }];
  };
  const drag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const radius = event.currentTarget.clientWidth / 2;
    dragPointer(event, {
      threshold: 1,
      start: beginGesture,
      move: ({ dx, dy, event: e }) => {
        const pace = (RIM / radius) * (e.altKey ? 0.15 : e.shiftKey ? 1 : 0.5);
        updateGestureMany(to(push.x + dx * pace, push.y - dy * pace));
      },
      end: finishGesture,
      cancel: cancelGesture,
    });
  };
  const onKey = (event: KeyboardEvent) => {
    const by = event.shiftKey ? 0.03 : 0.006;
    const step = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    runEdits(`${name} colour`, to(push.x + step[0]!, push.y + step[1]!));
  };
  const reset = () => runEdits(`Reset ${name.toLowerCase()}`, [{ name: 'set_color', input: { clipIds: ids, [part]: { r: 0, g: 0, b: 0, y: 0 } } }]);
  const strength = Math.round((away / RIM) * 100);
  return (
    <div className={css.wheel}>
      <span title={`${name} (${part}). Double-click to reset`} onDoubleClick={reset}>{name}</span>
      <button
        type="button" aria-label={`Colour of the ${name.toLowerCase()}${strength ? `, pushed by ${strength}%` : ''}`} title="Drag to push the colour. Alt is finer, Shift is faster, double-click resets"
        onPointerDown={drag} onDoubleClick={reset} onKeyDown={onKey}
      >
        <i data-moved={strength > 0 || undefined} style={{ left: `${50 + ((push.x * k) / RIM) * 50}%`, top: `${50 - ((push.y * k) / RIM) * 50}%` }} />
      </button>
      <Slider value={clamp(level.value ?? 0, -LEVEL, LEVEL)} min={-LEVEL} max={LEVEL} step={0.005} onChange={level.set} onDone={level.done} label={`Brightness of the ${name.toLowerCase()}`} />
      <NumberField value={level.value} min={-1} max={1} step={0.005} scale={100} digits={1} onChange={level.set} onDone={level.done} label={`Brightness of the ${name.toLowerCase()}`} />
    </div>
  );
}
