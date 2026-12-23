import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import NotificationBell from '@/features/messaging/NotificationBell.tsx';
import XpChip from '@/features/gamification/XpChip.tsx';
import { LogoMark } from '@/ui';
import { AvatarMenu } from './AvatarMenu.tsx';
import { SearchField } from './SearchField.tsx';
import { SlotBoundary } from './SlotBoundary.tsx';

/** Sticky header: search and account on large screens; a compact logo + actions row on phones. */
export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 pt-(--safe-top) backdrop-blur-md">
      <div className="flex h-(--shell-topbar-h) items-center gap-2 pr-[max(var(--safe-right),var(--page-gutter))] pl-[max(var(--safe-left),var(--page-gutter))] lg:gap-3">
        <Link to="/home" aria-label="Home" className="touch-target -ml-1 rounded-xl p-1 lg:hidden">
          <LogoMark size={30} />
        </Link>
        <div className="hidden min-w-0 flex-1 lg:block">
          <SearchField />
        </div>
        <div className="flex-1 lg:hidden" />
        <Link
          to="/search"
          aria-label="Search"
          className="touch-target grid size-10 place-items-center rounded-full text-muted hover:bg-fg/7 hover:text-fg lg:hidden"
        >
          <Search className="size-[1.125rem]" aria-hidden="true" />
        </Link>
        <SlotBoundary>
          <XpChip />
        </SlotBoundary>
        <SlotBoundary>
          <NotificationBell />
        </SlotBoundary>
        <div className="ml-1 hidden lg:block">
          <AvatarMenu />
        </div>
      </div>
    </header>
  );
}
