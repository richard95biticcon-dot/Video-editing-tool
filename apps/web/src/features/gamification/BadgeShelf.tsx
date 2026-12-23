import { useState } from 'react';
import { Award } from 'lucide-react';
import type { EarnedBadge } from '@guild/shared/gamification';
import { useAuth } from '@/lib/auth.tsx';
import { Button, Card, CardHeader, EmptyState, ErrorState, Skeleton, SkeletonGroup, formatDate } from '@/ui';
import { useUserBadges } from './api.ts';
import { BadgeDetailDialog } from './components/BadgeDetailDialog.tsx';
import { BadgeMedal } from './components/BadgeMedal.tsx';

/** How many medals the shelf shows before the rest collapse into "and N more". */
const VISIBLE = 8;

/** Slot: profile page. The badges a member has earned, newest first; each opens its story. */
export default function BadgeShelf({ userId }: { userId: string }) {
  const { user } = useAuth();
  const query = useUserBadges(userId);
  const [open, setOpen] = useState<EarnedBadge | null>(null);
  const [expanded, setExpanded] = useState(false);
  const own = user?.id === userId;
  const earned = query.data?.earned ?? [];
  const shown = expanded ? earned : earned.slice(0, VISIBLE);
  const hidden = earned.length - shown.length;

  return (
    <Card>
      <CardHeader
        title="Badges"
        description={query.data && earned.length > 0 ? `${earned.length} of ${query.data.total} earned` : undefined}
        action={
          own ? (
            <Button to="/achievements" variant="ghost" size="sm" className="-mr-2">
              See all
            </Button>
          ) : undefined
        }
      />
      {query.isPending ? (
        <SkeletonGroup label="Loading badges" className="flex flex-wrap gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} circle className="size-14" />
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} title="Badges could not load" onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : earned.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={Award}
          title="No badges yet"
          description={own ? 'Your first completed lesson earns the first one.' : 'Badges earned for milestones appear here.'}
          action={own ? { label: 'Find a lesson', to: '/learn', variant: 'secondary' } : undefined}
        />
      ) : (
        <>
          <ul className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))]">
            {shown.map((badge) => (
              <li key={badge.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => setOpen(badge)}
                  aria-label={`${badge.name}, earned ${formatDate(badge.earnedAt)}. Show details`}
                  className="group flex w-full flex-col items-center gap-1.5 rounded-lg p-1 text-center hover:bg-fg/5"
                >
                  <BadgeMedal badge={badge} earned />
                  <span className="line-clamp-2 text-[0.6875rem] leading-tight font-medium text-muted group-hover:text-fg">{badge.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {hidden > 0 ? (
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => setExpanded(true)}>
              Show {hidden} more
            </Button>
          ) : null}
        </>
      )}
      <BadgeDetailDialog badge={open} onClose={() => setOpen(null)} own={own} />
    </Card>
  );
}
