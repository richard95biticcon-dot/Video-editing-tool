import { Lock, UsersRound } from 'lucide-react';
import { planFor } from '@guild/shared';
import { type CommunityEvent, eventTiming } from '@guild/shared/messaging';
import { AvatarGroup, Badge, Card, cn, pluralize } from '@/ui';
import { eventDayParts, eventRange } from '../format.tsx';

/** The calendar tile next to an event: month over day. */
export function EventDateTile({ startsAt, muted = false, className }: { startsAt: string; muted?: boolean; className?: string }) {
  const { month, day } = eventDayParts(startsAt);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-14 shrink-0 flex-col items-center justify-center rounded-lg border',
        muted ? 'border-line bg-sunken text-muted' : 'border-brand/20 bg-brand-soft text-brand-text',
        className,
      )}
    >
      <span className="text-[0.625rem] leading-none font-bold tracking-wider">{month}</span>
      <span className="mt-0.5 font-display text-2xl leading-none font-semibold">{day}</span>
    </span>
  );
}

/** Everything a member should know at a glance: live, cancelled, going, plan, seats. */
export function EventBadges({ event, className }: { event: CommunityEvent; className?: string }) {
  const timing = eventTiming(event);
  const cancelled = event.status === 'cancelled';
  const badges = [
    cancelled ? (
      <Badge key="cancelled" tone="danger">
        Cancelled
      </Badge>
    ) : null,
    !cancelled && timing === 'live' ? (
      <Badge key="live" tone="accent" variant="solid" dot>
        Happening now
      </Badge>
    ) : null,
    !cancelled && timing === 'past' ? <Badge key="past">Ended</Badge> : null,
    event.attending && !cancelled ? (
      <Badge key="going" tone="success">
        {timing === 'past' ? 'You went' : 'You are going'}
      </Badge>
    ) : null,
    event.minTier !== 'free' ? (
      <Badge key="tier" tone="gold" icon={event.canAttend ? undefined : Lock}>
        {planFor(event.minTier).name}
        {event.minTier === 'pro' ? ' and up' : ' only'}
      </Badge>
    ) : null,
    !cancelled && timing !== 'past' && event.spotsLeft === 0 && !event.attending ? <Badge key="full">Full</Badge> : null,
    !cancelled && timing !== 'past' && event.spotsLeft !== null && event.spotsLeft > 0 && event.spotsLeft <= 5 ? (
      <Badge key="spots" tone="warning">
        {pluralize(event.spotsLeft, 'spot')} left
      </Badge>
    ) : null,
  ].filter((badge) => badge !== null);
  if (badges.length === 0) return null;
  return <div className={cn('flex flex-wrap gap-1.5', className)}>{badges}</div>;
}

/** "3 going" with a few faces. */
export function EventAttendance({ event, className }: { event: CommunityEvent; className?: string }) {
  const past = eventTiming(event) === 'past';
  if (event.attendeeCount === 0) {
    return (
      <span className={cn('inline-flex items-center gap-1.5 text-sm text-muted', className)}>
        <UsersRound className="size-4" aria-hidden="true" />
        {past ? 'No one signed up' : 'Be the first to join'}
      </span>
    );
  }
  return (
    <span className={cn('inline-flex items-center gap-2 text-sm text-muted', className)}>
      <AvatarGroup people={event.attendeesPreview} max={4} size="xs" />
      {event.attendeeCount} {past ? 'went' : 'going'}
    </span>
  );
}

/** An event in a list. The whole card opens the event. */
export function EventCard({ event }: { event: CommunityEvent }) {
  const dimmed = event.status === 'cancelled' || eventTiming(event) === 'past';
  return (
    <Card as="article" to={`/events/${event.id}`} padding="sm" className="flex h-full gap-4 sm:p-5">
      <EventDateTile startsAt={event.startsAt} muted={dimmed} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h3 className={cn('text-subheading text-fg', event.status === 'cancelled' && 'line-through decoration-fg/40')}>{event.title}</h3>
          <p className="mt-0.5 text-sm text-muted">{eventRange(event.startsAt, event.endsAt)}</p>
          {event.host ? <p className="text-sm text-muted">Hosted by {event.host.name}</p> : null}
        </div>
        <EventBadges event={event} />
        <EventAttendance event={event} className="mt-auto pt-1" />
      </div>
    </Card>
  );
}
