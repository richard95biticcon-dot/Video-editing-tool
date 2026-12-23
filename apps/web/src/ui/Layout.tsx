import type { HTMLAttributes, ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, type To } from 'react-router-dom';
import { cn } from '@/lib/cn.ts';

export interface PageHeaderProps {
  title: ReactNode;
  /** Small uppercase label above the title: the section the page belongs to. */
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Buttons on the right (under the title on phones). */
  actions?: ReactNode;
  /** A "back" link above the title, for detail pages. */
  back?: { to: To; label: string };
  /** Anything under the header row: tabs, filters, stats. */
  children?: ReactNode;
  className?: string;
}

/** The top of every page: one <h1>, an optional description and the page-level actions. */
export function PageHeader({ title, eyebrow, description, actions, back, children, className }: PageHeaderProps) {
  return (
    <header className={cn('mb-6 sm:mb-8', className)}>
      {back ? (
        <Link
          to={back.to}
          className="touch-target -ml-1 mb-3 inline-flex min-h-9 items-center gap-1.5 rounded-full px-1 text-sm font-medium text-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? <p className="mb-2 text-eyebrow text-accent-text">{eyebrow}</p> : null}
          <h1 className="text-title text-fg">{title}</h1>
          {description ? <p className="mt-2 max-w-2xl text-body text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children ? <div className="mt-5">{children}</div> : null}
    </header>
  );
}

export interface SectionProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  description?: ReactNode;
  /** Right-aligned link or button, e.g. "See all". */
  action?: ReactNode;
  /** Heading level of the title. */
  headingLevel?: 2 | 3;
}

/** A titled block of a page. Sections stack with consistent spacing. */
export function Section({ title, description, action, headingLevel = 2, className, children, ...rest }: SectionProps) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <section className={cn('mt-8 first:mt-0 sm:mt-10', className)} {...rest}>
      {title || action ? (
        <div className="mb-4 flex items-end justify-between gap-4">
          <div className="min-w-0">
            {title ? <Heading className="text-heading text-fg">{title}</Heading> : null}
            {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A hairline rule, optionally with a centred label ("or", "Earlier"). */
export function Divider({ label, className }: { label?: ReactNode; className?: string }) {
  if (!label) return <hr className={cn('border-line', className)} />;
  return (
    <div role="separator" className={cn('flex items-center gap-3 text-eyebrow text-faint', className)}>
      <span className="h-px flex-1 bg-line" />
      {label}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** A keyboard key in running text: <Kbd>⌘</Kbd><Kbd>K</Kbd> */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-grid h-5 min-w-5 place-items-center rounded-xs border border-line-strong bg-surface px-1 font-sans text-[0.6875rem] font-semibold text-muted shadow-xs',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Content for assistive technology only. */
export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
