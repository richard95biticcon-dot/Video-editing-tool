import { useState, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { useFieldControl } from './Field.tsx';

/** Shared look of every text control. 16px text on touch screens stops iOS from zooming on focus. */
export const CONTROL_CLASSES =
  'block w-full rounded-lg border border-line-strong bg-surface text-fg text-base sm:text-[0.9375rem] shadow-xs ' +
  'transition-[border-color,box-shadow] duration-(--duration-fast) ease-standard ' +
  'placeholder:text-faint hover:border-fg/40 ' +
  'focus:border-brand focus:outline-none focus:ring-3 focus:ring-ring/25 ' +
  'disabled:cursor-not-allowed disabled:bg-wash disabled:text-faint disabled:hover:border-line-strong ' +
  'aria-invalid:border-danger aria-invalid:focus:ring-danger/25 [&[readonly]]:bg-wash';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Icon or short text inside the field, before the value. */
  leading?: ReactNode;
  /** Element inside the field, after the value (a button, a unit, a shortcut hint). */
  trailing?: ReactNode;
  /** Applied to the wrapper; `className` goes to the <input>. */
  wrapperClassName?: string;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ leading, trailing, className, wrapperClassName, type = 'text', ...rest }: InputProps) {
  const props = useFieldControl(rest);
  const input = (
    <input
      type={type}
      {...props}
      className={cn(CONTROL_CLASSES, 'h-11 px-3.5 sm:h-10', leading && 'pl-10', trailing && 'pr-11', className)}
    />
  );
  if (!leading && !trailing) return input;
  return (
    <div className={cn('relative', wrapperClassName)}>
      {leading ? (
        <span className="pointer-events-none absolute inset-y-0 left-0 grid w-10 place-items-center text-faint [&>svg]:size-[1.125rem]">
          {leading}
        </span>
      ) : null}
      {input}
      {trailing ? <span className="absolute inset-y-0 right-1 flex items-center">{trailing}</span> : null}
    </div>
  );
}

/** Password field with a show / hide toggle. */
export function PasswordInput({ ...rest }: Omit<InputProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Input
      {...rest}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="touch-target grid size-9 place-items-center rounded-md text-muted hover:bg-fg/7 hover:text-fg"
        >
          <Icon className="size-[1.125rem]" aria-hidden="true" />
        </button>
      }
    />
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ className, rows = 4, ...rest }: TextareaProps) {
  const props = useFieldControl(rest);
  return <textarea rows={rows} {...props} className={cn(CONTROL_CLASSES, 'min-h-24 resize-y px-3.5 py-2.5 leading-relaxed', className)} />;
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  /** Either pass options here or render <option> children. */
  options?: ReadonlyArray<SelectOption>;
  /** A disabled first option shown while nothing is selected. */
  placeholder?: string;
  ref?: Ref<HTMLSelectElement>;
}

/** A native <select>: the best picker on phones and fully accessible, styled to match the other controls. */
export function Select({ options, placeholder, className, children, ...rest }: SelectProps) {
  const props = useFieldControl(rest);
  return (
    <div className="relative">
      <select {...props} className={cn(CONTROL_CLASSES, 'h-11 appearance-none pr-10 pl-3.5 sm:h-10', className)}>
        {placeholder !== undefined ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options?.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
    </div>
  );
}
