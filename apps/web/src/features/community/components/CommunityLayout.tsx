import type { ReactNode } from 'react';
import { useSpaces } from '../api.ts';
import { SpaceNav } from './SpaceNav.tsx';

/**
 * The frame of the feed and of a space: the posts in the main column and the list of spaces beside it
 * (a chip row above the posts on phones).
 */
export function CommunityLayout({ children, onCreateSpace }: { children: ReactNode; onCreateSpace?: () => void }) {
  const spaces = useSpaces();
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-8">
      <div className="min-w-0 lg:sticky lg:top-[calc(var(--shell-topbar-h)+1.5rem)] lg:order-2">
        <SpaceNav spaces={spaces.data} loading={spaces.isPending} error={spaces.error} onRetry={() => void spaces.refetch()} onCreate={onCreateSpace} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 lg:order-1">{children}</div>
    </div>
  );
}
