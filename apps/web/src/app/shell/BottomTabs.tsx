import { GraduationCap, House, Sparkles, UserRound, UsersRound, type LucideIcon } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';

interface TabDefinition {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Path prefixes that keep the tab highlighted. */
  match: string[];
}

const TABS: TabDefinition[] = [
  { to: '/home', label: 'Home', icon: House, match: ['/home'] },
  { to: '/learn', label: 'Learn', icon: GraduationCap, match: ['/learn', '/saved', '/search'] },
  { to: '/community', label: 'Community', icon: UsersRound, match: ['/community', '/members', '/messages', '/events'] },
  { to: '/coach', label: 'Coach', icon: Sparkles, match: ['/coach', '/tools'] },
  { to: '/me', label: 'Me', icon: UserRound, match: ['/me', '/settings', '/leaderboard', '/achievements', '/notifications', '/upgrade', '/admin'] },
];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Small screens: the five destinations, thumb-reachable, above the home indicator. */
export function BottomTabs() {
  const { pathname } = useLocation();
  const user = useMe();
  const ownProfile = `/u/${user.handle}`;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/92 pr-(--safe-right) pb-(--safe-bottom) pl-(--safe-left) backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto flex h-(--shell-tabbar-h) max-w-lg items-stretch">
        {TABS.map((tab) => {
          const active = tab.match.some((prefix) => matchesPrefix(pathname, prefix)) || (tab.to === '/me' && matchesPrefix(pathname, ownProfile));
          const Icon = tab.icon;
          return (
            <li key={tab.to} className="flex-1">
              <NavLink
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-full min-h-11 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold transition-colors duration-(--duration-fast)',
                  'focus-visible:outline-offset-[-3px]',
                  active ? 'text-fg' : 'text-faint hover:text-fg',
                )}
              >
                <span
                  className={cn(
                    'grid h-7 w-14 place-items-center rounded-full transition-[background-color,transform] duration-(--duration-base) ease-emphasis',
                    active && 'bg-brand-soft text-brand-text',
                  )}
                >
                  <Icon className="size-5" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                </span>
                {tab.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
