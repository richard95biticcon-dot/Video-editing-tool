/**
 * One mouse or pen drag from press to release. `move` starts only after a few pixels, so a click stays a click.
 * Escape cancels. The pointer is captured on the element, so the drag survives leaving the window. What is dragged can be
 * drawn in another place meanwhile, a clip on another track for one, and the browser then takes the pointer away from the
 * element. So it is the window that listens.
 */
export interface DragMove {
  dx: number;
  dy: number;
  x: number;
  y: number;
  event: PointerEvent;
}

export interface Handlers {
  /** Once it is clear in which direction it goes, another drag can take over. */
  start?: (m: DragMove) => Handlers | void;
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

export function dragPointer(down: { clientX: number; clientY: number; pointerId: number; currentTarget: EventTarget | null }, first: Handlers): void {
  let handlers = first;
  const target = down.currentTarget as HTMLElement;
  const { clientX, clientY, pointerId } = down;
  const threshold = handlers.threshold ?? 3;
  let moving = false;
  let last: PointerEvent | null = null;
  let queued = 0;
  let holder = target;
  holder.setPointerCapture?.(pointerId);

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
  /** Not another finger, and not what a second element has captured for a drag of its own. */
  const ours = ({ pointerId: id, target: at }: PointerEvent): boolean => id === pointerId && (at === holder || !(at as Element).hasPointerCapture?.(pointerId));
  const onMove = (event: PointerEvent) => {
    if (!ours(event)) return;
    if (event.target !== holder) {
      holder = target.isConnected ? target : document.body;
      holder.setPointerCapture?.(pointerId);
    }
    if (!moving) {
      if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < threshold) return;
      moving = true;
      const other = handlers.start?.(info(event));
      if (other) {
        handlers = other;
        handlers.start?.(info(event));
      }
    }
    update(event);
  };
  /** Moving with the button down marks the text of the page, and what is marked the browser drags away by itself, with this drag cut off. */
  const hold = (event: Event) => event.preventDefault();
  const stop = () => {
    cancelAnimationFrame(queued);
    window.removeEventListener('selectstart', hold, true);
    window.removeEventListener('dragstart', hold, true);
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
  };
  const onUp = (event: PointerEvent) => {
    if (!ours(event)) return;
    stop();
    if (!moving) handlers.click?.(event);
    else {
      handlers.move(info(event));
      handlers.end?.(info(event));
    }
  };
  const cancel = () => {
    stop();
    if (moving) handlers.cancel?.();
  };
  const onCancel = (event: PointerEvent) => {
    if (ours(event)) cancel();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && event.type === 'keydown') {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    } else if (['Alt', 'Shift', 'Control', 'Meta'].includes(event.key) && moving && last) {
      // Pressing or letting go of a modifier changes what the drag does, so show it at once.
      const { clientX: x, clientY: y } = last;
      update(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId, altKey: event.altKey, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey }));
    }
  };
  window.addEventListener('selectstart', hold, true);
  window.addEventListener('dragstart', hold, true);
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onCancel, true);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
}
