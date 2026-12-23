import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { Spinner } from './Spinner.tsx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger' | 'inverse' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap select-none ' +
  'transition-[background-color,border-color,color,box-shadow,transform] duration-(--duration-fast) ease-standard ' +
  'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-on-brand shadow-xs hover:bg-brand-hover active:bg-brand-active',
  secondary:
    'border border-line-strong bg-surface text-fg shadow-xs hover:border-fg/40 hover:bg-wash active:bg-sunken',
  ghost: 'text-fg hover:bg-fg/7 active:bg-fg/12',
  accent: 'bg-accent text-on-accent shadow-xs hover:bg-accent-hover',
  danger: 'bg-danger text-on-danger shadow-xs hover:bg-danger-hover',
  inverse: 'bg-inverse text-on-inverse shadow-xs hover:opacity-90',
  link: 'rounded-sm px-0! text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current active:scale-100',
};

/** `md` is 44px tall on touch-sized screens and 40px from the `sm` breakpoint up. */
const SIZES: Record<ButtonSize, string> = {
  sm: 'touch-target h-9 px-3.5 text-[0.8125rem]',
  md: 'h-11 px-5 text-[0.9375rem] sm:h-10 sm:text-sm',
  lg: 'h-12 px-6 text-base',
};

const ICON_SIZES: Record<ButtonSize, string> = { sm: 'size-4', md: 'size-[1.125rem]', lg: 'size-5' };

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
  /** Icon before the label. */
  icon?: LucideIcon;
  /** Icon after the label. */
  iconRight?: LucideIcon;
  fullWidth?: boolean;
  children?: ReactNode;
  className?: string;
}

type AsButton = ButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ButtonOwnProps> & {
    to?: undefined;
    href?: undefined;
    ref?: Ref<HTMLButtonElement>;
  };
type AsRouterLink = ButtonOwnProps &
  Omit<LinkProps, keyof ButtonOwnProps | 'to'> & { to: LinkProps['to']; href?: undefined; ref?: Ref<HTMLAnchorElement> };
type AsAnchor = ButtonOwnProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof ButtonOwnProps | 'href'> & {
    href: string;
    to?: undefined;
    ref?: Ref<HTMLAnchorElement>;
  };

export type ButtonProps = AsButton | AsRouterLink | AsAnchor;

/**
 * The one button. Renders a <button> by default, a router <Link> when given `to`,
 * and a plain <a> when given `href` (external links open in a new tab safely).
 */
export function Button(props: ButtonProps) {
  const {
    variant = 'primary',
    size = 'md',
    loading = false,
    icon: Icon,
    iconRight: IconRight,
    fullWidth = false,
    className,
    children,
    ...rest
  } = props;

  const classes = cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className);
  const content = (
    <>
      {loading ? (
        <Spinner size={size === 'lg' ? 'md' : 'sm'} label={null} />
      ) : Icon ? (
        <Icon className={cn(ICON_SIZES[size], '-ml-0.5 shrink-0')} aria-hidden="true" />
      ) : null}
      {children}
      {IconRight && !loading ? <IconRight className={cn(ICON_SIZES[size], '-mr-0.5 shrink-0')} aria-hidden="true" /> : null}
    </>
  );

  if ('to' in rest && rest.to !== undefined) {
    const linkProps = rest as Omit<AsRouterLink, keyof ButtonOwnProps>;
    return (
      <Link {...linkProps} className={classes} aria-busy={loading || undefined} aria-disabled={loading || undefined}>
        {content}
      </Link>
    );
  }

  if ('href' in rest && rest.href !== undefined) {
    const anchorProps = rest as Omit<AsAnchor, keyof ButtonOwnProps>;
    const external = /^https?:\/\//i.test(anchorProps.href);
    return (
      <a
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : null)}
        {...anchorProps}
        className={classes}
        aria-busy={loading || undefined}
      >
        {content}
      </a>
    );
  }

  const buttonProps = rest as Omit<AsButton, keyof ButtonOwnProps>;
  return (
    <button
      type="button"
      {...buttonProps}
      className={classes}
      disabled={buttonProps.disabled || loading}
      aria-busy={loading || undefined}
    >
      {content}
    </button>
  );
}

export type IconButtonVariant = 'ghost' | 'secondary' | 'primary' | 'danger';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  /** Required: icon-only buttons need an accessible name. Also shown as the native tooltip. */
  label: string;
  icon: LucideIcon;
  variant?: IconButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  /** A small dot or count rendered on the corner (e.g. unread notifications). */
  badge?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

const ICON_BUTTON_VARIANTS: Record<IconButtonVariant, string> = {
  ghost: 'text-muted hover:bg-fg/7 hover:text-fg active:bg-fg/12',
  secondary: 'border border-line-strong bg-surface text-fg shadow-xs hover:bg-wash',
  primary: 'bg-brand text-on-brand shadow-xs hover:bg-brand-hover',
  danger: 'text-danger-text hover:bg-danger-soft',
};

const ICON_BUTTON_SIZES: Record<ButtonSize, string> = { sm: 'size-8', md: 'size-10', lg: 'size-11' };

/** A square, icon-only button. Small sizes keep a 44px hit area. */
export function IconButton({
  label,
  icon: Icon,
  variant = 'ghost',
  size = 'md',
  loading = false,
  badge,
  className,
  disabled,
  title,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title ?? label}
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'touch-target relative inline-grid shrink-0 place-items-center rounded-full select-none',
        'transition-[background-color,color,transform] duration-(--duration-fast) ease-standard active:scale-95',
        'disabled:pointer-events-none disabled:opacity-50',
        ICON_BUTTON_VARIANTS[variant],
        ICON_BUTTON_SIZES[size],
        className,
      )}
    >
      {loading ? <Spinner size="sm" label={null} /> : <Icon className={ICON_SIZES[size]} aria-hidden="true" />}
      {badge ? <span className="pointer-events-none absolute -top-0.5 -right-0.5">{badge}</span> : null}
    </button>
  );
}
