import { Switch as RSwitch, ToggleGroup } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from '../lib/format';
import css from './controls.module.css';
import { Tip } from './overlay';

type Variant = 'secondary' | 'primary' | 'ai' | 'aiSoft' | 'ghost' | 'outline' | 'danger';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  busy?: boolean;
  icon?: ReactNode;
}

export function Button({ variant = 'secondary', size = 'md', block, busy, icon, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx(css.button, variant !== 'secondary' && css[variant], size !== 'md' && css[size], block && css.block, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy ? <span className={css.spinner} /> : icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Spoken name, also the tooltip. */
  label: string;
  shortcut?: string;
  icon: ReactNode;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  on?: boolean;
  side?: 'top' | 'bottom' | 'left' | 'right';
}

export function IconButton({ label, shortcut, icon, variant = 'ghost', size = 'md', on, side, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <Tip label={label} {...(shortcut ? { shortcut } : {})} {...(side ? { side } : {})}>
      <button type={type} aria-label={label} aria-pressed={on} className={cx(css.button, css.icon, css[variant], size !== 'md' && css[size], on && css.on, className)} {...rest}>
        {icon}
      </button>
    </Tip>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <span className={css.spinner} style={{ width: size, height: size }} role="status" aria-label="Working" />;
}

export function Input({ large, invalid, className, ...rest }: ComponentProps<'input'> & { large?: boolean; invalid?: boolean }) {
  return <input className={cx(css.input, large && css.inputLg, invalid && css.invalid, className)} aria-invalid={invalid || undefined} data-wants-focus={rest.autoFocus || undefined} spellCheck={false} {...rest} />;
}

export function TextArea({ invalid, className, ...rest }: ComponentProps<'textarea'> & { invalid?: boolean }) {
  return <textarea className={cx(css.textarea, invalid && css.invalid, className)} aria-invalid={invalid || undefined} data-wants-focus={rest.autoFocus || undefined} {...rest} />;
}

/** Label, control, and an optional hint or error, wired together for screen readers. */
export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | undefined; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={css.field}>
      <label className={css.fieldLabel} htmlFor={id}>{label}</label>
      {children(id)}
      {error ? <div className={css.fieldError} role="alert">{error}</div> : hint ? <div className={css.fieldHint}>{hint}</div> : null}
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Says more than the label. Needed when that is only an icon, and is its name then. */
  title?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({ value, options, onChange, label, className }: { value: T | null; options: readonly SegmentedOption<T>[]; onChange: (value: T) => void; label: string; className?: string | undefined }) {
  return (
    <ToggleGroup.Root type="single" className={cx(css.segmented, className)} value={value ?? ''} onValueChange={(v) => v && onChange(v as T)} aria-label={label}>
      {options.map((o) => (
        <ToggleGroup.Item key={o.value} value={o.value} disabled={o.disabled} title={o.title} aria-label={typeof o.label === 'string' ? undefined : o.title}>
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <RSwitch.Root className={css.switch} checked={checked} onCheckedChange={onChange} aria-label={label} disabled={disabled}>
      <RSwitch.Thumb asChild>
        <span />
      </RSwitch.Thumb>
    </RSwitch.Root>
  );
}

/** A switch with its description beside it; the whole line is the target. */
export function Toggle({ checked, onChange, label, about }: { checked: boolean; onChange: (checked: boolean) => void; label: string; about?: string }) {
  return (
    <label className={css.check}>
      <Switch checked={checked} onChange={onChange} label={label} />
      <span>
        {label}
        {about && <small>{about}</small>}
      </span>
    </label>
  );
}

export function Progress({ value, tone }: { value: number | null; tone?: 'ai' }) {
  return (
    <div className={css.progress} data-tone={tone} data-busy={value === null || undefined} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === null ? undefined : Math.round(value * 100)}>
      <i style={value === null ? undefined : { width: `${value * 100}%` }} />
    </div>
  );
}

export function Tag({ tone, children, title }: { tone?: 'ai' | 'accent' | 'danger' | 'warn'; children: ReactNode; title?: string }) {
  return <span className={css.tag} data-tone={tone} title={title}>{children}</span>;
}

/** What to show when there is nothing yet: says what belongs here and offers the way to get it. */
export function Empty({ icon, title, children, actions }: { icon?: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={css.empty}>
      {icon}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {actions && <div>{actions}</div>}
    </div>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className={css.kbd}>{children}</kbd>;
