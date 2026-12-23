import type { HTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn.ts';

export type Tone = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'gold';

const SOFT: Record<Tone, string> = {
  neutral: 'bg-fg/8 text-fg',
  brand: 'bg-brand-soft text-brand-text',
  accent: 'bg-accent-soft text-accent-text',
  success: 'bg-success-soft text-success-text',
  warning: 'bg-warning-soft text-warning-text',
  danger: 'bg-danger-soft text-danger-text',
  info: 'bg-info-soft text-info-text',
  gold: 'bg-gold-soft text-gold-text',
};

const SOLID: Record<Tone, string> = {
  neutral: 'bg-inverse text-on-inverse',
  brand: 'bg-brand text-on-brand',
  accent: 'bg-accent text-on-accent',
  success: 'bg-success text-on-success',
  warning: 'bg-warning text-on-warning',
  danger: 'bg-danger text-on-danger',
  info: 'bg-info text-white',
  gold: 'bg-gold text-black',
};

const OUTLINE: Record<Tone, string> = {
  neutral: 'border border-line-strong text-muted',
  brand: 'border border-brand-text/40 text-brand-text',
  accent: 'border border-accent-text/40 text-accent-text',
  success: 'border border-success-text/40 text-success-text',
  warning: 'border border-warning-text/40 text-warning-text',
  danger: 'border border-danger-text/40 text-danger-text',
  info: 'border border-info-text/40 text-info-text',
  gold: 'border border-gold-text/40 text-gold-text',
};

const DOTS: Record<Tone, string> = {
  neutral: 'bg-faint',
  brand: 'bg-brand',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  gold: 'bg-gold',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  variant?: 'soft' | 'solid' | 'outline';
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  /** A coloured status dot before the label. */
  dot?: boolean;
}

/** A small, non-interactive status label: "Pro", "New", "3 unread", "Completed". */
export function Badge({ tone = 'neutral', variant = 'soft', size = 'md', icon: Icon, dot = false, className, children, ...rest }: BadgeProps) {
  const styles = variant === 'solid' ? SOLID[tone] : variant === 'outline' ? OUTLINE[tone] : SOFT[tone];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full font-semibold whitespace-nowrap',
        size === 'sm' ? 'h-5 px-2 text-[0.6875rem]' : 'h-6 px-2.5 text-xs',
        styles,
        className,
      )}
      {...rest}
    >
      {dot ? <span className={cn('size-1.5 rounded-full', variant === 'solid' ? 'bg-current' : DOTS[tone])} aria-hidden="true" /> : null}
      {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/** A numeric counter for nav items and icon buttons. Renders nothing for 0; caps at "99+". */
export function CountBadge({ count, tone = 'accent', label, className }: { count: number; tone?: Tone; label?: string; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn('inline-grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full px-1 text-[0.625rem] leading-none font-bold tabular-nums', SOLID[tone], className)}
      aria-label={label ? `${count} ${label}` : undefined}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

export interface TagProps {
  children: ReactNode;
  icon?: LucideIcon;
  /** Makes the tag a toggle button (filters, interests). */
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  /** Makes the tag a plain button. */
  onClick?: () => void;
  /** Adds a remove button (applied filters, recipients). */
  onRemove?: () => void;
  /** Accessible name of the remove button; defaults to "Remove". */
  removeLabel?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/** A chip for topics, filters and interests. Static, toggleable, clickable or removable depending on the props. */
export function Tag({ children, icon: Icon, selected, onSelectedChange, onClick, onRemove, removeLabel = 'Remove', disabled = false, size = 'md', className }: TagProps) {
  const toggle = onSelectedChange !== undefined;
  const interactive = toggle || onClick !== undefined;
  const classes = cn(
    'inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border font-medium whitespace-nowrap select-none',
    'transition-[background-color,border-color,color] duration-(--duration-fast) ease-standard',
    size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3.5 text-sm',
    selected ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-surface text-fg',
    interactive && !selected && 'hover:border-fg/40 hover:bg-wash',
    interactive && selected && 'hover:bg-brand-hover',
    interactive && 'touch-target',
    disabled && 'pointer-events-none opacity-50',
    className,
  );
  const content = (
    <>
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
      <span className="truncate">{children}</span>
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        className={classes}
        disabled={disabled}
        aria-pressed={toggle ? Boolean(selected) : undefined}
        onClick={() => {
          onSelectedChange?.(!selected);
          onClick?.();
        }}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={classes}>
      {content}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={removeLabel}
          className="touch-target -mr-1.5 grid size-5 place-items-center rounded-full text-muted hover:bg-fg/10 hover:text-fg"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}
