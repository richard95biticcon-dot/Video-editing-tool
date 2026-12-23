/** Something to write on that stands on a graphic: one line, or a box when it may be long. */
import type { ComponentProps, ReactNode } from 'react';
import { Input, TextArea } from '../../ui';
import { Line } from './fields';
import css from './inspector.module.css';
import { Part } from './section';

/** Texts longer than this get a box of their own instead of a line. */
export const LONG = 60;
/** "[Their name]" is a blank to be filled in: the first key that is pressed replaces it. */
const BLANK = /^\s*(> *)?\[[\s\S]*\]\s*$/;

interface WriteProps {
  label: string;
  hint?: string | undefined;
  value: string;
  placeholder?: string | undefined;
  max: number;
  /** Lines of the box. Without it, there is one line to write on. */
  rows?: number | undefined;
  /** Said under the box. */
  children?: ReactNode;
  onChange: (text: string) => void;
  onDone: () => void;
  /** It is being written on now, so it should be in the picture. */
  onShow: () => void;
}

export function Write({ label, hint, value, placeholder = 'Left out', max, rows, children, onChange, onDone, onShow }: WriteProps) {
  const box = {
    'aria-label': label, 'data-write': '', title: hint, maxLength: max, value, placeholder,
    onChange: (e: { target: { value: string } }) => {
      onChange(e.target.value);
      onShow();
    },
    onBlur: onDone,
    onFocus: (e) => {
      if (BLANK.test(e.target.value)) e.target.select();
      onShow();
    },
    onKeyDown: (e) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && !rows)) e.currentTarget.blur();
      e.stopPropagation();
    },
  } satisfies ComponentProps<'input'> & ComponentProps<'textarea'> & Record<'data-write', string>;
  if (!rows) return <Line label={label} title={hint}><Input className={css.wideInput} {...box} /></Line>;
  return (
    <Part words={`${label} ${hint ?? ''}`} className={css.write}>
      <span>{label}</span>
      <TextArea rows={rows} {...box} />
      {children}
    </Part>
  );
}
