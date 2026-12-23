import type { ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';
import { useSupportEmail } from '../lib/hooks.ts';

/** The link style used in running text on the public pages. */
export const TEXT_LINK = 'font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current';

/** The address members write to for help, as a mail link: the one the operator set for this community. */
export function SupportEmailLink({ className }: { className?: string }) {
  const email = useSupportEmail();
  return (
    <a className={className} href={`mailto:${email}`}>
      {email}
    </a>
  );
}

export interface PublicHeaderProps {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  /** Buttons, notices or a toggle under the lead. */
  children?: ReactNode;
  /** "display" for marketing pages, "title" for long-form pages such as policies. */
  size?: 'display' | 'title';
  className?: string;
}

/** The top of a public page: the one <h1>, with an eyebrow and a lead paragraph. */
export function PublicHeader({ eyebrow, title, lead, children, size = 'display', className }: PublicHeaderProps) {
  return (
    <header className={cn('page-container pt-12 pb-8 sm:pt-20 sm:pb-12', className)}>
      <p className="text-eyebrow text-accent-text">{eyebrow}</p>
      <h1 className={cn('mt-3 max-w-4xl', size === 'display' ? 'text-display' : 'text-title')}>{title}</h1>
      {lead ? <div className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">{lead}</div> : null}
      {children ? <div className="mt-8">{children}</div> : null}
    </header>
  );
}

export interface PublicSectionProps {
  /** Anchor id, so a button elsewhere on the page can link to the section. */
  id?: string;
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  /** A tinted, full-width band behind the section. */
  band?: boolean;
  children: ReactNode;
  className?: string;
}

/** One titled block of a public page. Sections alternate between the canvas and a tinted band for rhythm. */
export function PublicSection({ id, eyebrow, title, lead, band = false, children, className }: PublicSectionProps) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cn('scroll-mt-20 py-14 sm:py-20', band && 'border-y border-line bg-wash', className)}>
      <div className="page-container">
        {eyebrow ? <p className="text-eyebrow text-accent-text">{eyebrow}</p> : null}
        <h2 id={headingId} className={cn('max-w-3xl text-title', eyebrow && 'mt-3')}>
          {title}
        </h2>
        {lead ? <div className="mt-4 max-w-2xl text-body text-muted sm:text-[1.0625rem]">{lead}</div> : null}
        <div className="mt-8 sm:mt-10">{children}</div>
      </div>
    </section>
  );
}
