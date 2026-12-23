import { useInfiniteQuery } from '@tanstack/react-query';
import { CalendarDays, CalendarPlus, History } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { Page } from '@guild/shared';
import type { CommunityEvent } from '@guild/shared/messaging';
import type { ApiError } from '@/lib/api.ts';
import { useAccess } from '@/lib/auth.tsx';
import { Button, Card, EmptyState, ErrorState, LoadMore, PageHeader, Skeleton, SkeletonGroup, Tab, TabList, TabPanel, Tabs } from '@/ui';
import { EventCard } from '../components/EventBits.tsx';
import { PAGE_SIZE, messagingApi, messagingKeys } from '../data.ts';
import { timeZoneName } from '../format.tsx';

type When = 'upcoming' | 'past';

function GridSkeleton() {
  return (
    <SkeletonGroup label="Loading events" className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} padding="sm" className="flex gap-4 sm:p-5">
          <Skeleton className="size-14 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 py-1">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
        </Card>
      ))}
    </SkeletonGroup>
  );
}

function EventList({ when, canManage }: { when: When; canManage: boolean }) {
  const query = useInfiniteQuery<Page<CommunityEvent>, ApiError, CommunityEvent[], ReturnType<typeof messagingKeys.eventList>, string | null>({
    queryKey: messagingKeys.eventList(when),
    queryFn: ({ pageParam, signal }) => messagingApi.events(when, pageParam, PAGE_SIZE.events, signal),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((page) => page.items),
  });

  if (query.isPending) return <GridSkeleton />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0) {
    return (
      <Card padding="none">
        {when === 'upcoming' ? (
          <EmptyState
            icon={CalendarDays}
            title="Nothing scheduled yet"
            description="Live sessions and workshops appear here as soon as they are announced."
            action={canManage ? { label: 'Schedule an event', to: '/events/new', icon: CalendarPlus } : undefined}
          />
        ) : (
          <EmptyState icon={History} title="No past events" description="Events move here once they are over." />
        )}
      </Card>
    );
  }
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2">
        {query.data.map((event) => (
          <li key={event.id} className="min-w-0">
            <EventCard event={event} />
          </li>
        ))}
      </ul>
      <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Show more events" />
    </>
  );
}

/** /events — live sessions and workshops: what is coming up, and what already happened. */
export default function EventsPage() {
  const { hasRole } = useAccess();
  const canManage = hasRole('moderator');
  const [params, setParams] = useSearchParams();
  const when: When = params.get('when') === 'past' ? 'past' : 'upcoming';

  const select = (value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === 'past') next.set('when', 'past');
        else next.delete('when');
        return next;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader
        title="Events"
        description={`Live sessions, workshops and roundtables. Times are shown in your time zone (${timeZoneName().replace(/_/g, ' ')}).`}
        actions={
          canManage ? (
            <Button to="/events/new" icon={CalendarPlus}>
              New event
            </Button>
          ) : undefined
        }
      />
      <Tabs value={when} onValueChange={select}>
        <TabList label="Events">
          <Tab value="upcoming">Upcoming</Tab>
          <Tab value="past">Past</Tab>
        </TabList>
        <TabPanel value="upcoming">
          <EventList when="upcoming" canManage={canManage} />
        </TabPanel>
        <TabPanel value="past">
          <EventList when="past" canManage={canManage} />
        </TabPanel>
      </Tabs>
    </>
  );
}
