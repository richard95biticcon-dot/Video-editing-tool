import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn.ts';

interface ChoiceTextProps {
  /** Visible label. Omit only when you pass aria-label. */
  label?: ReactNode;
  /** Secondary line under the label. */
  description?: ReactNode;
}

function ChoiceText({ label, description, descriptionId }: ChoiceTextProps & { descriptionId: string }) {
  if (!label && !description) return null;
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      {label ? <span className="text-[0.9375rem] leading-6 font-medium text-fg">{label}</span> : null}
      {description ? (
        <span id={descriptionId} className="text-caption text-muted">
          {description}
        </span>
      ) : null}
    </span>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>, ChoiceTextProps {
  ref?: Ref<HTMLInputElement>;
}

export function Checkbox({ label, description, className, disabled, ...rest }: CheckboxProps) {
  const descriptionId = useId();
  return (
    <label className={cn('group flex min-h-11 items-start gap-3 py-2.5', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer', className)}>
      <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
        <input
          type="checkbox"
          disabled={disabled}
          aria-describedby={description ? descriptionId : undefined}
          {...rest}
          className="peer size-5 cursor-[inherit] appearance-none rounded-sm border border-line-strong bg-surface shadow-xs transition-colors duration-(--duration-fast) checked:border-brand checked:bg-brand indeterminate:border-brand indeterminate:bg-brand group-hover:border-fg/50 checked:group-hover:border-brand-hover aria-invalid:border-danger"
        />
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none absolute size-3.5 text-on-brand opacity-0 peer-checked:opacity-100"
          aria-hidden="true"
        >
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
        <span className="pointer-events-none absolute h-0.5 w-2.5 rounded-full bg-on-brand opacity-0 peer-indeterminate:opacity-100" aria-hidden="true" />
      </span>
      <ChoiceText label={label} description={description} descriptionId={descriptionId} />
    </label>
  );
}

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'>, ChoiceTextProps {
  /** Put the switch after the text and push it to the far edge: the usual layout for settings rows. */
  trailing?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** An on/off setting that applies immediately. For choices that are submitted with a form, use Checkbox. */
export function Switch({ label, description, trailing = false, className, disabled, ...rest }: SwitchProps) {
  const descriptionId = useId();
  const control = (
    <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
      <input
        type="checkbox"
        role="switch"
        disabled={disabled}
        aria-describedby={description ? descriptionId : undefined}
        {...rest}
        className="peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-full bg-line-strong transition-colors duration-(--duration-base) checked:bg-brand"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-(--duration-base) ease-emphasis peer-checked:translate-x-5"
      />
    </span>
  );
  return (
    <label
      className={cn(
        'flex min-h-11 items-center gap-3 py-2',
        trailing && 'justify-between',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      {trailing ? <ChoiceText label={label} description={description} descriptionId={descriptionId} /> : null}
      {control}
      {trailing ? null : <ChoiceText label={label} description={description} descriptionId={descriptionId} />}
    </label>
  );
}

export interface RadioOption<T extends string = string> {
  value: T;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps<T extends string = string> {
  /** Group label, rendered as the fieldset legend. */
  label: ReactNode;
  hideLabel?: boolean;
  name?: string;
  value: T | null;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<RadioOption<T>>;
  /** "list" is a plain radio list; "cards" turns every option into a selectable card. */
  variant?: 'list' | 'cards';
  /** Card columns from the `sm` breakpoint (cards stack on phones). */
  columns?: 1 | 2 | 3;
  error?: ReactNode;
  disabled?: boolean;
  className?: string;
}

const CARD_COLUMNS = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' } as const;

/** One choice out of a few, built on native radio inputs (arrow keys, form support and announcements for free). */
export function RadioGroup<T extends string = string>({
  label,
  hideLabel = false,
  name,
  value,
  onValueChange,
  options,
  variant = 'list',
  columns = 1,
  error,
  disabled = false,
  className,
}: RadioGroupProps<T>) {
  const generatedName = useId();
  const errorId = useId();
  const groupName = name ?? generatedName;

  return (
    <fieldset className={cn('min-w-0', className)} disabled={disabled} aria-describedby={error ? errorId : undefined}>
      <legend className={cn('mb-2 text-sm font-semibold text-fg', hideLabel && 'sr-only')}>{label}</legend>
      <div className={variant === 'cards' ? cn('grid gap-2.5', CARD_COLUMNS[columns]) : 'flex flex-col'}>
        {options.map((option) => {
          const checked = option.value === value;
          const isDisabled = disabled || option.disabled;
          return (
            <label
              key={option.value}
              className={cn(
                'group flex items-start gap-3',
                isDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                variant === 'cards'
                  ? cn(
                      'rounded-lg border bg-surface p-4 shadow-xs transition-[border-color,box-shadow,background-color] duration-(--duration-fast)',
                      'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                      checked ? 'border-brand bg-brand-soft/50 ring-1 ring-brand' : 'border-line-strong hover:border-fg/40',
                    )
                  : 'min-h-11 py-2.5',
              )}
            >
              <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
                <input
                  type="radio"
                  name={groupName}
                  value={option.value}
                  checked={checked}
                  disabled={isDisabled}
                  onChange={() => onValueChange(option.value)}
                  className={cn(
                    'peer size-5 cursor-[inherit] appearance-none rounded-full border border-line-strong bg-surface shadow-xs transition-colors duration-(--duration-fast) checked:border-brand checked:bg-brand group-hover:border-fg/50',
                    variant === 'cards' && 'focus-visible:outline-none',
                  )}
                />
                <span className="pointer-events-none absolute size-2 rounded-full bg-on-brand opacity-0 peer-checked:opacity-100" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[0.9375rem] leading-6 font-medium text-fg">{option.label}</span>
                {option.description ? <span className="text-caption text-muted">{option.description}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-caption font-medium text-danger-text">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
