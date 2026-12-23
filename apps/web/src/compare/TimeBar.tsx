import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { dragPointer } from '../lib/pointer';
import css from './timeBar.module.css';

/** How far along something is, from 0 to 1, where the pointer is. */
export const share = (event: { clientX: number }, element: Element): number => {
  const { left, width } = element.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - left) / width));
};

/** For the space around pictures that play: a button pressed with the mouse does not get the keys, so that the space bar goes on playing. */
export const keepKeys = (event: MouseEvent): void => {
  if ((event.target as Element).closest('button')) event.preventDefault();
};

interface TimeBarProps {
  at: number;
  most: number;
  /** How far an arrow key goes, and how far it goes with shift. */
  steps: [number, number];
  say: (at: number) => string;
  onSeek: (to: number) => void;
  /** Stops what plays while the bar is held, and returns what lets it go on. */
  onHold: () => () => void;
  /** Marks on the time. */
  children?: ReactNode;
}

/** The time of a comparison. Pressing anywhere on it goes there. */
export function TimeBar({ at, most, steps, say, onSeek, onHold, children }: TimeBarProps) {
  const slide = (event: PointerEvent<HTMLElement>) => {
    const bar = event.currentTarget;
    const done = onHold();
    onSeek(share(event, bar) * most);
    dragPointer(event, { move: (m) => onSeek(share(m.event, bar) * most), end: done, click: done, cancel: done, threshold: 0 });
  };
  const walk = (event: KeyboardEvent) => {
    const to = { ArrowLeft: at - steps[event.shiftKey ? 1 : 0], ArrowRight: at + steps[event.shiftKey ? 1 : 0], Home: 0, End: most }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    onSeek(to);
  };
  return (
    <div className={css.time} role="slider" tabIndex={0} aria-label="Moment" aria-valuemin={0} aria-valuemax={Math.round(most * 10) / 10} aria-valuenow={Math.round(at * 10) / 10} aria-valuetext={say(at)} onPointerDown={slide} onKeyDown={walk}>
      <i style={{ width: `${Math.min(1, at / (most || 1)) * 100}%` }} />
      {children}
    </div>
  );
}
