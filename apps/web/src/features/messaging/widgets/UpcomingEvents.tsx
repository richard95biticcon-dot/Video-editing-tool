import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Page } from '@guild/shared';
import { type CommunityEvent, eventTiming } from '@guild/shared/messaging';
import type { ApiError } from '@/lib/api.ts';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton, SkeletonGroup } from '@/ui';
import { EventDateTile } from '../components/EventBits.tsx';
import { messagingApi, messagingKeys } from '../data.ts';
import { eventRange } from '../format.tsx';

const SHOWN = 3;

function Row({ event }: { event: CommunityEvent }) {
  const live = eventTiming(event) === 'live';
  const cancelled = event.status === 'cancelled';
  return (
    <li>
      <Link to={`/events/${event.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-(--duration-fast) hover:bg-fg/5">
        <EventDateTile startsAt={event.startsAt} muted={cancelled} className="size-12" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-semibold text-fg">{event.title}</span>
          <span className="block truncate text-caption text-muted">{eventRange(event.startsAt, event.endsAt)}</span>
        </span>
        {cancelled ? (
          <Badge tone="danger" size="sm">
            Cancelled
          </Badge>
        ) : live ? (
          <Badge tone="accent" variant="solid" size="sm" dot>
            Live
          </Badge>
        ) : event.attending ? (
          <Badge tone="success" size="sm">
            Going
          </Badge>
        ) : null}
      </Link>
    </li>
  );
}

/** Slot: home dashboard. The next few events, soonest first. */
export default function UpcomingEvents() {
  const query = useQuery<Page<CommunityEvent>, ApiError>({
    queryKey: messagingKeys.eventPreview,
    queryFn: ({ signal }) => messagingApi.events('upcoming', null, SHOWN, signal),
    staleTime: 60_000,
  });

  return (
    <Card>
      <CardHeader
        title="Upcoming events"
        action={
          <Button to="/events" variant="link" size="sm">
            See all
          </Button>
        }
      />
      {query.isPending ? (
        <SkeletonGroup label="Loading events" className="flex flex-col gap-3">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-12 shrink-0 rounded-lg" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} title="Events could not load" onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={CalendarDays}
          title="Nothing scheduled yet"
          description="Live sessions and workshops appear here when they are announced."
        />
      ) : (
        <ul className="flex flex-col gap-1">
          {query.data.items.map((event) => (
            <Row key={event.id} event={event} />
          ))}
        </ul>
      )}
    </Card>
  );
}
