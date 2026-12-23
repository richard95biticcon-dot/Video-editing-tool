import type { HTMLAttributes, ReactNode } from 'react';
import { Link, type To } from 'react-router-dom';
import { cn } from '@/lib/cn.ts';

export type CardVariant = 'surface' | 'raised' | 'outline' | 'sunken' | 'brand' | 'inverse';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

const VARIANTS: Record<CardVariant, string> = {
  surface: 'border border-line bg-surface shadow-xs',
  raised: 'border border-line bg-raised shadow-md',
  outline: 'border border-line-strong bg-transparent',
  sunken: 'bg-sunken',
  brand: 'border border-brand/20 bg-brand-soft',
  inverse: 'bg-inverse text-on-inverse',
};

const PADDING: Record<CardPadding, string> = { none: '', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' };

const INTERACTIVE =
  'block transition-[border-color,box-shadow,transform] duration-(--duration-base) ease-standard ' +
  'hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md active:translate-y-0';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: CardVariant;
  padding?: CardPadding;
  /** Makes the whole card a link. */
  to?: To;
  /** Hover lift for cards that are clickable through their own handler. */
  interactive?: boolean;
  /** Semantic element when the card is not a link. */
  as?: 'div' | 'article' | 'section' | 'li' | 'aside';
}

/** The basic container. Compose with CardHeader / CardTitle / CardDescription / CardFooter, or put anything inside. */
export function Card({ variant = 'surface', padding = 'md', to, interactive = false, as: Tag = 'div', className, children, ...rest }: CardProps) {
  const classes = cn('rounded-xl', VARIANTS[variant], PADDING[padding], (to !== undefined || interactive) && INTERACTIVE, className);
  if (to !== undefined) {
    return (
      <Link to={to} className={classes} {...(rest as HTMLAttributes<HTMLAnchorElement>)}>
        {children}
      </Link>
    );
  }
  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Shorthand for <CardTitle>. */
  title?: ReactNode;
  /** Shorthand for <CardDescription>. */
  description?: ReactNode;
  /** Small uppercase label above the title. */
  eyebrow?: ReactNode;
  /** Right-aligned content: a link, a button, a badge. */
  action?: ReactNode;
}

export function CardHeader({ title, description, eyebrow, action, className, children, ...rest }: CardHeaderProps) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)} {...rest}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1.5 text-eyebrow text-accent-text">{eyebrow}</p> : null}
        {title ? <CardTitle>{title}</CardTitle> : null}
        {description ? <CardDescription>{description}</CardDescription> : null}
        {children}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function CardTitle({ className, children, as: Tag = 'h3', ...rest }: HTMLAttributes<HTMLHeadingElement> & { as?: 'h2' | 'h3' | 'h4' }) {
  return (
    <Tag className={cn('text-heading text-fg', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardDescription({ className, children, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('mt-1 text-sm text-muted', className)} {...rest}>
      {children}
    </p>
  );
}

export function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4', className)} {...rest}>
      {children}
    </div>
  );
}
