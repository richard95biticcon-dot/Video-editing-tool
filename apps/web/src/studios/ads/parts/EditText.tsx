import { useEffect, useRef, type ComponentProps, type KeyboardEvent } from 'react';
import { cx } from '../../../lib/format';
import { endLive, liveEdit, type Edit } from '../../../state/project';
import css from './parts.module.css';

interface EditTextProps extends Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onDone?: () => void;
  label: string;
  /** Without line breaks: Enter ends typing. */
  single?: boolean;
  /** Looks like plain text until it is touched. */
  bare?: boolean;
  /** Somebody was sent here: the cursor goes in. */
  focus?: boolean;
  onFocused?: () => void;
}

/** A text field that is as tall as its text. */
export function EditText({ value, onChange, onDone, label, single, bare, focus = false, onFocused = () => {}, className, onKeyDown, ...rest }: EditTextProps) {
  const cursor = useCursor<HTMLTextAreaElement>(focus, onFocused);
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if ((single && e.key === 'Enter') || e.key === 'Escape') {
      e.preventDefault();
      e.currentTarget.blur();
    }
    e.stopPropagation();
  };
  return (
    <span className={cx(css.grow, bare && css.bare, className)} data-value={value || rest.placeholder}>
      <textarea ref={cursor} rows={1} aria-label={label} value={value} onChange={(e) => onChange(single ? e.target.value.replace(/\n+/g, ' ') : e.target.value)} onBlur={onDone} onKeyDown={keys} {...rest} />
    </span>
  );
}

/** Puts the cursor in a field when somebody was sent there. */
export function useCursor<T extends HTMLElement>(wanted: boolean, done: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!wanted || !ref.current) return;
    ref.current.scrollIntoView({ block: 'center' });
    ref.current.focus({ preventScroll: true });
    done();
  });
  return ref;
}

/** Typing as one undo step: `live` on every key, `done` when leaving the field. */
export const typing = <T = string>(key: string, edits: (value: T) => Edit[]) => ({ onChange: (value: T) => liveEdit(key, edits(value)), onDone: endLive });
