import { Lock, MessagesSquare, Plus } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { planFor } from '@guild/shared';
import type { Space } from '@guild/shared/community';
import type { ApiError } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { Button, Card, ErrorState, Skeleton, SkeletonGroup, formatCompactNumber, pluralize } from '@/ui';
import { SpaceGlyph, spaceIconOf } from './bits.tsx';

export interface SpaceNavProps {
  spaces: readonly Space[] | undefined;
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  /** Admins get a button to add a space. */
  onCreate?: () => void;
}

const lockLabel = (space: Space): string => `${planFor(space.minTier).name} members only`;

/**
 * The list of spaces. Phones get a row of chips that scrolls sideways above the feed; large screens get a
 * panel next to it. Only one of the two is displayed (and exposed to assistive technology) at a time.
 */
export function SpaceNav({ spaces, loading, error, onRetry, onCreate }: SpaceNavProps) {
  if (loading) {
    return (
      <SkeletonGroup label="Loading spaces">
        <div className="flex gap-2 overflow-hidden lg:hidden">
          {[88, 64, 96, 120, 80].map((width, index) => (
            <Skeleton key={index} className="h-9 shrink-0 rounded-full" style={{ width }} />
          ))}
        </div>
        <Card padding="sm" className="hidden lg:block">
          <Skeleton className="mb-4 h-5 w-24" />
          <div className="flex flex-col gap-3">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-8" />
            ))}
          </div>
        </Card>
      </SkeletonGroup>
    );
  }
  if (error || !spaces) {
    return (
      <Card padding="none">
        <ErrorState size="sm" error={error} title="Spaces could not load" onRetry={onRetry} />
      </Card>
    );
  }

  const chip = 'touch-target inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-fast)';
  const chipState = ({ isActive }: { isActive: boolean }) =>
    cn(chip, isActive ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-surface text-fg hover:border-fg/40 hover:bg-wash');

  return (
    <>
      <nav aria-label="Spaces" className="-mx-(--page-gutter) lg:hidden">
        <ul className="scrollbar-none flex gap-2 overflow-x-auto px-(--page-gutter) py-1">
          <li>
            <NavLink to="/community" end className={chipState}>
              <MessagesSquare className="size-4" aria-hidden="true" />
              All spaces
            </NavLink>
          </li>
          {spaces.map((space) => {
            const Icon = spaceIconOf(space.icon);
            return (
              <li key={space.id}>
                <NavLink to={`/community/s/${space.slug}`} className={chipState}>
                  <Icon className="size-4" aria-hidden="true" />
                  {space.name}
                  {space.locked ? <Lock className="size-3.5 opacity-70" role="img" aria-label={lockLabel(space)} /> : null}
                </NavLink>
              </li>
            );
          })}
          {onCreate ? (
            <li>
              <button type="button" onClick={onCreate} className={cn(chip, 'border-dashed border-line-strong text-muted hover:text-fg')}>
                <Plus className="size-4" aria-hidden="true" />
                New space
              </button>
            </li>
          ) : null}
        </ul>
      </nav>

      <Card as="aside" padding="none" className="hidden p-3 lg:block">
        <nav aria-label="Spaces">
          <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-2">
            <h2 className="text-eyebrow text-faint">Spaces</h2>
            {onCreate ? (
              <Button variant="ghost" size="sm" icon={Plus} onClick={onCreate} className="-mr-1.5 h-8 px-2.5">
                New space
              </Button>
            ) : null}
          </div>
          <ul className="flex flex-col gap-0.5">
            <li>
              <NavLink
                to="/community"
                end
                className={({ isActive }) =>
                  cn('flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium', isActive ? 'bg-fg/8 text-fg' : 'text-fg hover:bg-fg/5')
                }
              >
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-inverse text-on-inverse">
                  <MessagesSquare className="size-[1.125rem]" />
                </span>
                All spaces
              </NavLink>
            </li>
            {spaces.map((space) => (
              <li key={space.id}>
                <NavLink
                  to={`/community/s/${space.slug}`}
                  className={({ isActive }) =>
                    cn('flex min-h-11 items-center gap-3 rounded-lg px-2 py-1 text-sm font-medium', isActive ? 'bg-fg/8 text-fg' : 'text-fg hover:bg-fg/5')
                  }
                >
                  <SpaceGlyph icon={space.icon} />
                  <span className="min-w-0 flex-1 truncate">{space.name}</span>
                  {space.locked ? (
                    <Lock className="size-4 shrink-0 text-faint" role="img" aria-label={lockLabel(space)} />
                  ) : space.postCount > 0 ? (
                    <span className="shrink-0 text-caption text-faint tabular-nums" aria-label={pluralize(space.postCount, 'post')}>
                      {formatCompactNumber(space.postCount)}
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </Card>
    </>
  );
}
