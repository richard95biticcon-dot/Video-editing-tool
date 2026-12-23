import type { LucideIcon } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn.ts';
import { CountBadge, useScrollReveal } from '@/ui';

export interface AdminNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Highlight only on the exact path (the overview at /admin). */
  end?: boolean;
  /** A count shown after the label, e.g. open reports. Hidden at zero. */
  count?: number;
  countLabel?: string;
}

/**
 * The admin console's own navigation: a row that scrolls sideways on small screens and a pinned column
 * next to the content on wide ones.
 */
export function AdminNav({ items }: { items: ReadonlyArray<AdminNavItem> }) {
  // Seven sections do not fit a phone: the row scrolls, the current section stays in view, and the edge fades.
  const { pathname } = useLocation();
  const { ref, style } = useScrollReveal<HTMLUListElement>(pathname);
  return (
    <nav aria-label="Admin sections" className="mb-6 2xl:mb-0">
      <ul ref={ref} style={style} className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 pb-2 2xl:sticky 2xl:top-[calc(var(--shell-topbar-h)+1.5rem)] 2xl:mx-0 2xl:flex-col 2xl:overflow-visible 2xl:border-b-0 2xl:px-0 2xl:pb-0">
        {items.map((item) => (
          <li key={item.to} className="shrink-0">
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-2.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-fast) 2xl:min-h-10 2xl:rounded-lg',
                  isActive ? 'bg-brand-soft text-brand-text' : 'text-muted hover:bg-fg/7 hover:text-fg',
                )
              }
            >
              <item.icon className="size-[1.125rem] shrink-0" aria-hidden="true" />
              <span className="flex-1">{item.label}</span>
              {item.count ? <CountBadge count={item.count} label={item.countLabel} /> : null}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
