import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

/** Controlled when `value` is provided, uncontrolled otherwise. */
export function useControllableState<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (value: T) => void,
): [T, (next: T) => void] {
  const [internal, setInternal] = useState(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : internal;
  const set = useCallback(
    (next: T) => {
      if (!controlled) setInternal(next);
      onChange?.(next);
    },
    [controlled, onChange],
  );
  return [current, set];
}

/** Keeps the latest version of a callback without retriggering effects. */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',');

export function focusableWithin(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (element) => !element.hasAttribute('inert') && element.getAttribute('aria-hidden') !== 'true',
  );
}

// ---------------------------------------------------------------------------
// Scroll lock (reference counted, so nested overlays do not unlock each other)
// ---------------------------------------------------------------------------

let scrollLocks = 0;
let restoreScroll: (() => void) | null = null;

export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (scrollLocks === 0) {
      const root = document.documentElement;
      const previousOverflow = root.style.overflow;
      const previousPadding = root.style.paddingRight;
      const scrollbar = window.innerWidth - root.clientWidth;
      root.style.overflow = 'hidden';
      if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
      restoreScroll = () => {
        root.style.overflow = previousOverflow;
        root.style.paddingRight = previousPadding;
      };
    }
    scrollLocks += 1;
    return () => {
      scrollLocks -= 1;
      if (scrollLocks === 0) {
        restoreScroll?.();
        restoreScroll = null;
      }
    };
  }, [active]);
}

// ---------------------------------------------------------------------------
// Floating position (menus, tooltips): fixed coordinates next to an anchor, kept inside the viewport
// ---------------------------------------------------------------------------

export type FloatingSide = 'top' | 'bottom';
export type FloatingAlign = 'start' | 'center' | 'end';

export interface FloatingOptions {
  side?: FloatingSide;
  align?: FloatingAlign;
  offset?: number;
}

const VIEWPORT_MARGIN = 8;

export function useFloating(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  floatingRef: RefObject<HTMLElement | null>,
  { side = 'bottom', align = 'start', offset = 6 }: FloatingOptions = {},
): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', top: 0, left: 0, visibility: 'hidden' });

  useLayoutEffect(() => {
    if (!open) return;

    const update = () => {
      const anchor = anchorRef.current;
      const floating = floatingRef.current;
      if (!anchor || !floating) return;
      const a = anchor.getBoundingClientRect();
      const width = floating.offsetWidth;
      const height = floating.offsetHeight;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      const below = a.bottom + offset;
      const above = a.top - offset - height;
      const fitsBelow = below + height <= viewportHeight - VIEWPORT_MARGIN;
      const fitsAbove = above >= VIEWPORT_MARGIN;
      const top = side === 'bottom' ? (fitsBelow || !fitsAbove ? below : above) : fitsAbove || !fitsBelow ? above : below;

      let left = align === 'start' ? a.left : align === 'end' ? a.right - width : a.left + a.width / 2 - width / 2;
      left = Math.min(Math.max(left, VIEWPORT_MARGIN), Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN));

      setStyle({
        position: 'fixed',
        top: Math.max(VIEWPORT_MARGIN, Math.round(top)),
        left: Math.round(left),
        visibility: 'visible',
      });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, floatingRef, side, align, offset]);

  return style;
}

/** Calls `handler` when a pointer goes down outside every given element. */
export function useOutsidePointer(
  active: boolean,
  refs: ReadonlyArray<RefObject<HTMLElement | null>>,
  handler: () => void,
): void {
  const latest = useLatest(handler);
  const latestRefs = useLatest(refs);
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (latestRefs.current.some((ref) => ref.current?.contains(target))) return;
      latest.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [active, latest, latestRefs]);
}

/**
 * For a row that scrolls sideways (tabs, section links): keeps its current item in view and fades the edge
 * that hides more, so a row that does not fit never looks as if it simply ends.
 *
 *   const { ref, style } = useScrollReveal<HTMLDivElement>(pathname);
 *   <div ref={ref} style={style} className="flex overflow-x-auto">…</div>
 *
 * The current item is the descendant with aria-current="page" or aria-selected="true"; pass a `trigger` that
 * changes whenever a different item becomes current.
 */
export function useScrollReveal<T extends HTMLElement>(trigger: unknown): { ref: RefObject<T | null>; style: CSSProperties | undefined } {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const start = node.scrollLeft > 1;
      const end = node.scrollLeft + node.clientWidth < node.scrollWidth - 1;
      setEdges((previous) => (previous.start === start && previous.end === end ? previous : { start, end }));
    };
    measure();
    node.addEventListener('scroll', measure, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => {
      node.removeEventListener('scroll', measure);
      observer?.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const node = ref.current;
    const current = node?.querySelector<HTMLElement>('[aria-current="page"], [aria-selected="true"]');
    if (!node || !current || node.scrollWidth <= node.clientWidth) return;
    const outer = node.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    const margin = 24;
    if (inner.left >= outer.left + margin && inner.right <= outer.right - margin) return;
    node.scrollLeft = Math.max(0, node.scrollLeft + (inner.left - outer.left) - (node.clientWidth - inner.width) / 2);
  }, [trigger]);

  const fade = '1.75rem';
  const style: CSSProperties | undefined =
    edges.start || edges.end
      ? {
          maskImage: `linear-gradient(to right, ${edges.start ? 'transparent' : '#000'}, #000 ${fade}, #000 calc(100% - ${fade}), ${edges.end ? 'transparent' : '#000'})`,
        }
      : undefined;
  return { ref, style };
}
