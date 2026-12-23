/** A mask on the picture. A box or an oval has its corners, which work around its middle; a straight edge is a line across the clip. */
import type { Box, Clip } from '@cutroom/core';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { endLive, liveEdit, updateGestureMany, type Edit } from '../../state/project';
import { setView } from '../../state/view';
import { propertyEdits } from '../properties';
import { maskNow } from './drawing';
import css from './preview.module.css';
import { acrossBox, outOf, turn, type Place } from './trace';

type Down = ReactPointerEvent<HTMLElement>;
type Values = ReturnType<typeof maskNow>;
const CORNERS = [['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** The least a mask leaves of a clip. */
const LEAST = 0.01;

const edits = (clip: Clip, values: Partial<Values>): Edit[] => Object.entries(values).flatMap(([key, value]) => propertyEdits([clip.id], `mask.${key}`, value));

/** What a pointer that went from one place to another does to the mask: moves it, turns it, or pulls at one of its corners. The mask lies in what is left of the clip after cropping. */
export function maskDrag(clip: Clip, box: Box, part: 'move' | 'turn' | readonly [number, number], from: Place): (to: Place, event: PointerEvent) => void {
  const m = maskNow(clip);
  const [wide, tall, middle] = [Math.abs(box.width) || 1, Math.abs(box.height) || 1, outOf(box, m)];
  const angle = (p: Place) => (Math.atan2(p.y - middle.y, p.x - middle.x) * 180) / Math.PI;
  const next = (to: Place, steady: boolean): Partial<Values> => {
    if (part === 'turn') {
      const by = ((((angle(to) - angle(from)) % 360) + 540) % 360) - 180;
      return { rotation: steady ? Math.round((m.rotation + by) / 15) * 15 : m.rotation + by };
    }
    const by = turn(to.x - from.x, to.y - from.y, -box.rotation);
    if (part === 'move') return { x: m.x + by.x / wide, y: m.y + by.y / tall };
    const pull = turn(by.x, by.y, -m.rotation);
    const [width, height] = [Math.max(LEAST, m.width + (2 * part[0] * pull.x) / wide), Math.max(LEAST, m.height + (2 * part[1] * pull.y) / tall)];
    const grown = Math.max(width / m.width, height / m.height);
    return steady ? { width: m.width * grown, height: m.height * grown } : { width, height };
  };
  return (to, event) => updateGestureMany(edits(clip, next(to, event.shiftKey)));
}

export function MaskBox({ clip, box, onDrag }: { clip: Clip; box: Box; onDrag: (e: Down, part: Parameters<typeof maskDrag>[2]) => void }) {
  const m = maskNow(clip);
  const straight = clip.mask.shape === 'linear';
  const key = (e: KeyboardEvent) => {
    const step = ARROWS[e.key];
    if (!step && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (!step) return setView({ overlay: 'transform' });
    const [x, y] = step;
    const change = !e.shiftKey ? { x: m.x + x * LEAST, y: m.y + y * LEAST }
      : straight ? { rotation: m.rotation + x + y } : { width: Math.max(LEAST, m.width + x * LEAST), height: Math.max(LEAST, m.height + y * LEAST) };
    // One undo step for each kind of change: within a step, only the last change counts.
    liveEdit(`mask ${clip.id} ${Object.keys(change).join()}`, edits(clip, change));
  };
  const shared = { tabIndex: 0, role: 'group', onPointerDown: (e: Down) => onDrag(e, 'move'), onKeyDown: key, onBlur: endLive };
  const grip = { className: css.spin, title: 'Turn. Hold Shift for steps of 15°', onPointerDown: (e: Down) => onDrag(e, 'turn') };
  if (straight) {
    const [start, end] = acrossBox(box, m, m.rotation);
    return (
      <div
        {...shared} className={css.maskLine} aria-label="The edge of the mask. Arrow keys move it, with Shift they turn it"
        style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: end - start, transform: `rotate(${m.rotation}deg) translateX(${start}px)` }}
      >
        <i {...grip} style={{ left: -start }} />
      </div>
    );
  }
  return (
    <div
      {...shared} className={css.maskBox} data-shape={clip.mask.shape} aria-label="The mask. Arrow keys move it, with Shift they change its size"
      style={{ left: `${(m.x - m.width / 2) * 100}%`, top: `${(m.y - m.height / 2) * 100}%`, width: `${m.width * 100}%`, height: `${m.height * 100}%`, transform: `rotate(${m.rotation}deg)` }}
    >
      {CORNERS.map(([name, x, y]) => <i key={name} className={css.corner} data-corner={name} title="Hold Shift to keep its shape" onPointerDown={(e) => onDrag(e, [x, y])} />)}
      <i {...grip} />
    </div>
  );
}
