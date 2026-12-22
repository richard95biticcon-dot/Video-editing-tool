/**
 * One mouse or pen drag from press to release. `move` starts only after a few pixels, so a click stays a click.
 * Escape cancels. The pointer is captured on the element, so the drag survives leaving the window.
 */
export interface DragMove {
  dx: number;
  dy: number;
  x: number;
  y: number;
  event: PointerEvent;
}

interface Handlers {
  start?: () => void;
  move: (m: DragMove) => void;
  /** Released after moving. */
  end?: (m: DragMove) => void;
  /** Released without moving. */
  click?: (event: PointerEvent) => void;
  cancel?: () => void;
  /** Called every frame while dragging. Return true when something moved under a still pointer, e.g. by scrolling. */
  tick?: (m: DragMove) => boolean;
  threshold?: number;
}

export function dragPointer(down: { clientX: number; clientY: number; pointerId: number; currentTarget: EventTarget | null }, handlers: Handlers): void {
  const target = down.currentTarget as HTMLElement;
  const { clientX, clientY, pointerId } = down;
  const threshold = handlers.threshold ?? 3;
  let moving = false;
  let last: PointerEvent | null = null;
  let queued = 0;
  target.setPointerCapture?.(pointerId);

  const info = (event: PointerEvent): DragMove => ({ dx: event.clientX - clientX, dy: event.clientY - clientY, x: event.clientX, y: event.clientY, event });
  // Pointer events can arrive faster than the screen refreshes; one update per frame is all anyone can see.
  let fresh = false;
  const flush = () => {
    queued = 0;
    if (!last) return;
    const scrolled = handlers.tick?.(info(last)) ?? false;
    if (fresh || scrolled) handlers.move(info(last));
    fresh = false;
    if (handlers.tick) queued = requestAnimationFrame(flush);
  };
  const update = (event: PointerEvent) => {
    last = event;
    fresh = true;
    queued ||= requestAnimationFrame(flush);
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    if (!moving) {
      if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < threshold) return;
      moving = true;
      handlers.start?.();
    }
    update(event);
  };
  const stop = () => {
    cancelAnimationFrame(queued);
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerup', onUp);
    target.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    stop();
    if (!moving) handlers.click?.(event);
    else {
      handlers.move(info(event));
      handlers.end?.(info(event));
    }
  };
  const onCancel = () => {
    stop();
    if (moving) handlers.cancel?.();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && event.type === 'keydown') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    } else if (['Alt', 'Shift', 'Control', 'Meta'].includes(event.key) && moving && last) {
      // Pressing or letting go of a modifier changes what the drag does, so show it at once.
      const { clientX: x, clientY: y } = last;
      update(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId, altKey: event.altKey, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey }));
    }
  };
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onCancel);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
}
