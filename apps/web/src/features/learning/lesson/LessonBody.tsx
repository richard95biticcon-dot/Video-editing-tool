import { useEffect, useState } from 'react';
import { ChevronDown, Target } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { Markdown } from '@/ui';
import type { LessonSection } from './sections.ts';

/** Reading type for a lesson: a comfortable measure, generous leading, and room around lists and tables. */
const READING =
  'max-w-none text-[1.0625rem] leading-[1.75] sm:text-[1.125rem] ' +
  '[&_li]:my-1.5 [&_ol]:my-5 [&_ul]:my-5 [&_p]:my-5 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 ' +
  '[&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:text-[1.25rem] [&_strong]:font-semibold';

const scrollToId = (id: string): void => {
  const element = document.getElementById(id);
  if (!element) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  // Focus follows the jump, so keyboard and screen-reader users continue from the section they chose.
  element.focus({ preventScroll: true });
};

export interface OutlineItem {
  id: string;
  title: string;
}

/** The id of the outline item the reader is in: the last one whose top has passed the reading line. */
function useActiveItem(items: OutlineItem[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = items.map((item) => item.id).join('|');

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = (window.innerHeight || 0) / 3;
      let current: string | null = null;
      for (const id of key.split('|')) {
        const element = id ? document.getElementById(id) : null;
        if (element && element.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [key]);

  return active;
}

function OutlineList({ items, active, onNavigate }: { items: OutlineItem[]; active: string | null; onNavigate?: () => void }) {
  return (
    <ol className="grid gap-0.5">
      {items.map((item, index) => (
        <li key={item.id}>
          <a
            href={`#${item.id}`}
            aria-current={active === item.id ? 'location' : undefined}
            onClick={(event) => {
              event.preventDefault();
              scrollToId(item.id);
              onNavigate?.();
            }}
            className={cn(
              'flex min-h-9 items-baseline gap-2.5 rounded-md px-2.5 py-1.5 text-[0.875rem] leading-snug transition-colors duration-(--duration-fast)',
              active === item.id ? 'bg-brand-soft font-semibold text-brand-text' : 'text-muted hover:bg-fg/5 hover:text-fg',
            )}
          >
            <span className="w-4 shrink-0 text-[0.6875rem] font-bold tabular-nums opacity-70" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            {item.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

/**
 * "In this lesson": a sticky rail beside the text on wide screens, a collapsed list above it elsewhere.
 * The two share one <nav> so assistive technology meets the outline once.
 */
export function LessonOutline({ items, variant }: { items: OutlineItem[]; variant: 'rail' | 'inline' }) {
  const active = useActiveItem(items);
  const [open, setOpen] = useState(false);
  if (items.length < 2) return null;

  if (variant === 'rail') {
    return (
      <nav aria-label="In this lesson">
        <p className="mb-2 px-2.5 text-eyebrow text-faint">In this lesson</p>
        <OutlineList items={items} active={active} />
      </nav>
    );
  }
  return (
    <nav aria-label="In this lesson" className="rounded-xl border border-line bg-surface">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-sm font-semibold text-fg focus-visible:outline-offset-[-2px]"
      >
        In this lesson
        <span className="flex items-center gap-2 text-caption font-normal text-muted">
          {items.length} sections
          <ChevronDown className={cn('size-4 transition-transform duration-(--duration-base)', open && 'rotate-180')} aria-hidden="true" />
        </span>
      </button>
      {open ? (
        <div className="border-t border-line p-2">
          <OutlineList items={items} active={active} onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </nav>
  );
}

/** A second-level heading of the reader, numbered in the margin. Focusable so the outline can move focus to it. */
export function ReaderHeading({ id, number, className, children }: { id: string; number: number; className?: string; children: string }) {
  return (
    <h2
      id={id}
      tabIndex={-1}
      className={cn(
        'scroll-mt-24 font-display text-[1.625rem] leading-tight font-semibold tracking-[-0.02em] text-balance text-fg outline-none sm:text-[1.875rem]',
        className,
      )}
    >
      <span className="mb-2 block font-sans text-eyebrow text-accent-text" aria-hidden="true">
        {String(number).padStart(2, '0')}
      </span>
      {children}
    </h2>
  );
}

/** The lesson text, one <section> per heading. The action step is set apart: it is the part to go and do. */
export function LessonBody({ sections }: { sections: LessonSection[] }) {
  const titled = sections.filter((section) => section.title !== '');
  return (
    <div className="grid grid-cols-1 gap-12 sm:gap-14">
      {sections.map((section) => {
        if (section.title === '') {
          return (
            <Markdown key={section.id} className={READING}>
              {section.markdown}
            </Markdown>
          );
        }
        const number = titled.indexOf(section) + 1;
        const action = /^action step$/i.test(section.title);
        return (
          <section
            key={section.id}
            aria-labelledby={section.id}
            className={cn(action && 'relative -mx-4 rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-6 sm:-mx-7 sm:px-7 sm:py-8')}
          >
            {action ? (
              <span aria-hidden="true" className="absolute top-6 right-4 grid size-10 place-items-center rounded-full bg-accent text-on-accent sm:top-8 sm:right-7">
                <Target className="size-5" />
              </span>
            ) : null}
            <ReaderHeading id={section.id} number={number} className={action ? 'pr-14' : undefined}>
              {section.title}
            </ReaderHeading>
            <Markdown
              className={cn(
                READING,
                'mt-5',
                // The opening paragraph of the lesson is set larger, like a standfirst.
                number === 1 && '[&>p:first-of-type]:text-[1.25rem] [&>p:first-of-type]:leading-[1.6] sm:[&>p:first-of-type]:text-[1.375rem]',
              )}
            >
              {section.markdown}
            </Markdown>
          </section>
        );
      })}
    </div>
  );
}
