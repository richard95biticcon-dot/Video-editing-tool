import { House, Lock, Sparkles } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { planFor, tierAtLeast } from '@guild/shared';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { Logo } from '@/ui';
import type { NavItem } from '../feature.tsx';
import { useNavSections } from '../registry.ts';
import { SlotBoundary } from './SlotBoundary.tsx';

const LINK =
  'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium text-muted ' +
  'transition-colors duration-(--duration-fast) hover:bg-fg/6 hover:text-fg';
const LINK_ACTIVE =
  'bg-surface font-semibold text-fg shadow-xs ring-1 ring-line hover:bg-surface ' +
  'before:absolute before:inset-y-2.5 before:-left-3 before:w-1 before:rounded-r-full before:bg-accent';

function SidebarLink({ item, locked }: { item: Pick<NavItem, 'to' | 'label' | 'icon' | 'end' | 'badge'>; locked?: boolean }) {
  const Icon = item.icon;
  const Badge = item.badge;
  return (
    <NavLink to={item.to} end={item.end} className={({ isActive }) => cn(LINK, isActive && LINK_ACTIVE)}>
      <Icon className="size-[1.125rem] shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {locked ? <Lock className="size-3.5 shrink-0 text-faint" aria-label="Requires an upgrade" /> : null}
      {Badge ? (
        <SlotBoundary>
          <Badge />
        </SlotBoundary>
      ) : null}
    </NavLink>
  );
}

/** Large screens: the fixed left rail with the logo, grouped navigation and (on the free plan) the way to upgrade. */
export function Sidebar() {
  const user = useMe();
  const sections = useNavSections().filter((section) => section.id !== 'settings');
  const nextPlan = user.tier === 'free' ? planFor('pro') : null;

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-(--shell-sidebar-w) flex-col border-r border-line bg-wash pl-(--safe-left) lg:flex">
      <div className="flex h-(--shell-topbar-h) shrink-0 items-center px-5">
        <Link to="/home" className="rounded-lg" aria-label="Home">
          <Logo />
        </Link>
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto overscroll-contain px-3 pt-2 pb-6">
        <SidebarLink item={{ to: '/home', label: 'Home', icon: House, end: true }} />
        {sections.map((section) => (
          <div key={section.id} className="mt-6">
            <h2 className="mb-1.5 px-3 text-eyebrow text-faint">{section.label}</h2>
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => (
                <li key={item.to}>
                  <SidebarLink item={item} locked={item.minTier ? !tierAtLeast(user.tier, item.minTier) : false} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {nextPlan ? (
        <div className="shrink-0 border-t border-line p-3">
          <Link
            to="/upgrade"
            className="group block rounded-xl bg-inverse p-4 text-on-inverse transition-transform duration-(--duration-base) ease-standard hover:-translate-y-0.5"
          >
            <span className="flex items-center gap-2 text-eyebrow text-on-inverse/70">
              <Sparkles className="size-3.5" aria-hidden="true" />
              {nextPlan.name}
            </span>
            <span className="mt-1.5 block font-display text-lg leading-snug font-semibold">{nextPlan.tagline}</span>
            <span className="mt-2 inline-block text-sm font-semibold underline decoration-on-inverse/40 underline-offset-4 group-hover:decoration-current">
              See plans
            </span>
          </Link>
        </div>
      ) : null}
    </aside>
  );
}
