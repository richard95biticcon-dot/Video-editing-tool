import { createContext, use, useId, useMemo, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { cn } from '@/lib/cn.ts';

interface FieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export interface FieldControlProps {
  id?: string;
  required?: boolean;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling';
}

/**
 * Used by Input, Textarea and Select: picks up the id, description and error state of the surrounding <Field>.
 * Explicit props on the control still win.
 */
export function useFieldControl<P extends FieldControlProps>(props: P): P {
  const field = use(FieldContext);
  if (!field) return props;
  const describedBy = [props['aria-describedby'], field.describedBy].filter(Boolean).join(' ') || undefined;
  return {
    ...props,
    id: props.id ?? field.id,
    required: props.required ?? (field.required || undefined),
    'aria-describedby': describedBy,
    'aria-invalid': props['aria-invalid'] ?? (field.invalid || undefined),
  };
}

export interface FieldProps {
  label: ReactNode;
  /** Helper text under the control. */
  hint?: ReactNode;
  /** Validation message. When set, the control is marked invalid and the message is announced. */
  error?: ReactNode;
  required?: boolean;
  /** Shows "Optional" next to the label. */
  optional?: boolean;
  /** Content aligned to the right of the label, e.g. a "Forgot password?" link or a character count. */
  labelAction?: ReactNode;
  /** Visually hide the label (it stays available to assistive technology). */
  hideLabel?: boolean;
  className?: string;
  /** One control: <Input>, <Textarea>, <Select> or any element that reads useFieldControl. */
  children: ReactNode;
}

/** Label + control + hint + error, wired together with ids so screen readers get the full picture. */
export function Field({ label, hint, error, required = false, optional = false, labelAction, hideLabel = false, className, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const invalid = Boolean(error);

  const context = useMemo<FieldContextValue>(
    () => ({
      id,
      describedBy: [invalid ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined,
      invalid,
      required,
    }),
    [id, invalid, errorId, hint, hintId, required],
  );

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className={cn('flex items-baseline justify-between gap-3', hideLabel && !labelAction && 'sr-only')}>
        <label htmlFor={id} className={cn('text-sm font-semibold text-fg', hideLabel && 'sr-only')}>
          {label}
          {required ? (
            <span className="ml-0.5 text-danger-text" aria-hidden="true">
              *
            </span>
          ) : null}
          {optional ? (
            <span className="ml-1.5 text-xs font-normal text-faint">
              <span className="sr-only">, </span>
              Optional
            </span>
          ) : null}
        </label>
        {labelAction ? <div className="text-caption text-muted">{labelAction}</div> : null}
      </div>
      <FieldContext value={context}>{children}</FieldContext>
      {hint && !invalid ? (
        <p id={hintId} className="text-caption text-muted">
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-caption font-medium text-danger-text">
          <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
