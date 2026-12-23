import { cloneElement, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode, type Ref } from 'react';
import { useFloating, type FloatingAlign, type FloatingSide } from './internal/hooks.ts';
import { Portal } from './ThemeScope.tsx';

interface TooltipChildProps {
  ref?: Ref<HTMLElement>;
  'aria-describedby'?: string;
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

export interface TooltipProps {
  /** Short, supplementary text. Never put essential information or controls in a tooltip. */
  content: ReactNode;
  side?: FloatingSide;
  align?: FloatingAlign;
  /** Delay before showing on hover, in milliseconds. */
  delay?: number;
  /** One focusable element (a button or link) that forwards ref and event handlers. */
  children: ReactElement<TooltipChildProps>;
}

/** Keyboard focus only: a tooltip should not pop up because the pointer clicked its anchor. */
function isFocusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return true; // engines without :focus-visible support
  }
}

/** A hint on hover and keyboard focus, linked with aria-describedby. Escape hides it. Touch devices do not show it. */
export function Tooltip({ content, side = 'top', align = 'center', delay = 350, children }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const style = useFloating(open, anchor, bubble, { side, align, offset: 8 });

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const show = (wait: number) => {
    clear();
    timer.current = setTimeout(() => setOpen(true), wait);
  };
  const hide = () => {
    clear();
    setOpen(false);
  };

  useEffect(() => clear, []);

  const props = children.props;
  const child = cloneElement(children, {
    ref: anchor,
    'aria-describedby': open ? [props['aria-describedby'], id].filter(Boolean).join(' ') : props['aria-describedby'],
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      props.onPointerEnter?.(event);
      if (event.pointerType !== 'touch') show(delay);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      props.onPointerLeave?.(event);
      hide();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      props.onFocus?.(event);
      if (isFocusVisible(event.target)) show(0);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      props.onBlur?.(event);
      hide();
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      props.onKeyDown?.(event);
      if (event.key === 'Escape' && open) hide();
    },
  });

  return (
    <>
      {child}
      {open ? (
        <Portal>
          <div
            ref={bubble}
            id={id}
            role="tooltip"
            style={style}
            className="pointer-events-none z-[70] max-w-64 animate-fade-in rounded-md bg-inverse px-2.5 py-1.5 text-xs leading-snug font-medium text-on-inverse shadow-lg"
          >
            {content}
          </div>
        </Portal>
      ) : null}
    </>
  );
}
