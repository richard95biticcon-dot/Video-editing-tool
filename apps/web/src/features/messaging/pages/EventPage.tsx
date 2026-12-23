import { useEffect, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CalendarPlus, CalendarX2, Check, ExternalLink, Pencil, Ticket, UserRound, UsersRound, Video, type LucideIcon } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { planFor, type Page } from '@guild/shared';
import { type CommunityEvent, type MessagingMember, type NotificationPreferences, eventTiming } from '@guild/shared/messaging';
import { type ApiError, api, errorMessage, isApiError } from '@/lib/api.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Alert,
  Avatar,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  CopyButton,
  EmptyState,
  ErrorState,
  LoadMore,
  Markdown,
  PageHeader,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  UpgradePrompt,
  formatDuration,
  pluralize,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { EventBadges } from '../components/EventBits.tsx';
import { messagingApi, messagingKeys } from '../data.ts';
import { eventRange, reminderNote, timeZoneName } from '../format.tsx';

function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold text-muted">{label}</dt>
        <dd className="text-[0.9375rem] text-fg">{children}</dd>
      </div>
    </div>
  );
}

function Attendees({ event }: { event: CommunityEvent }) {
  const query = useInfiniteQuery<Page<MessagingMember>, ApiError, MessagingMember[], ReturnType<typeof messagingKeys.attendees>, string | null>({
    queryKey: messagingKeys.attendees(event.id),
    queryFn: ({ pageParam, signal }) => messagingApi.attendees(event.id, pageParam, signal),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((page) => page.items),
  });
  const past = eventTiming(event) === 'past';

  return (
    <Card as="section" aria-label="Attendees">
      <CardHeader title={past ? 'Who went' : 'Who is going'} description={event.attendeeCount > 0 ? pluralize(event.attendeeCount, 'member') : undefined} />
      {query.isPending ? (
        <SkeletonGroup label="Loading attendees">
          <SkeletonText lines={3} />
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={UsersRound}
          title={past || event.status === 'cancelled' ? 'No one signed up' : 'No one has signed up yet'}
          description={past || event.status === 'cancelled' ? undefined : 'Save your spot and you will be the first name on the list.'}
        />
      ) : (
        <>
          <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {query.data.map((member) => (
              <li key={member.id} className="min-w-0">
                <Link to={`/u/${member.handle}`} className="-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-fg/5">
                  <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size="sm" decorative />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-fg">{member.name}</span>
                    <span className="block truncate text-xs text-muted">{member.headline || `@${member.handle}`}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Show more" className="pb-0" />
        </>
      )}
    </Card>
  );
}

function PageSkeleton() {
  return (
    <SkeletonGroup label="Loading the event">
      <Skeleton className="mb-3 h-4 w-28" />
      <Skeleton className="mb-8 h-9 w-2/3" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <SkeletonText lines={6} />
        </Card>
        <Card>
          <SkeletonText lines={5} />
        </Card>
      </div>
    </SkeletonGroup>
  );
}

/** /events/:eventId — the details of one event, the member's RSVP, the calendar file and who is going. */
export default function EventPage() {
  const { eventId = '' } = useParams();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => preloadMarkdown(), []);

  const query = useQuery<CommunityEvent, ApiError>({
    queryKey: messagingKeys.event(eventId),
    queryFn: ({ signal }) => messagingApi.event(eventId, signal),
  });
  const event = query.data;
  useDocumentTitle(event?.title);
  // Only to word the reminder note truthfully for a member who switched event reminders off.
  const preferences = useQuery<NotificationPreferences, ApiError>({
    queryKey: messagingKeys.notificationPreferences,
    queryFn: ({ signal }) => messagingApi.notificationPreferences(signal),
    enabled: event?.attending === true,
  });

  if (query.isPending) return <PageSkeleton />;
  if (query.isError || !event) {
    if (isApiError(query.error, 'not_found')) {
      return (
        <EmptyState
          icon={CalendarX2}
          headingLevel={1}
          title="We could not find that event"
          description="It may have been removed. The events page lists everything that is scheduled."
          action={{ label: 'See all events', to: '/events' }}
        />
      );
    }
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }

  const timing = eventTiming(event);
  const cancelled = event.status === 'cancelled';
  const over = timing === 'past';
  const full = event.spotsLeft === 0 && !event.attending;
  const minutes = Math.round((Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60_000);

  const store = (updated: CommunityEvent) => {
    queryClient.setQueryData(messagingKeys.event(event.id), updated);
    void queryClient.invalidateQueries({ queryKey: messagingKeys.events, predicate: (cached) => cached.queryKey[2] !== 'detail' });
  };

  const rsvp = async (going: boolean) => {
    setBusy(true);
    try {
      const path = `/messaging/events/${event.id}/rsvp`;
      store(going ? await api.post<CommunityEvent>(path) : await api.delete<CommunityEvent>(path));
      toast.success(going ? 'Your spot is saved' : 'Your spot was released');
    } catch (error) {
      toast.error(going ? 'Could not save your spot' : 'Could not release your spot', errorMessage(error));
      void query.refetch();
    } finally {
      setBusy(false);
    }
  };

  const cancelEvent = async () => {
    try {
      store(await api.post<CommunityEvent>(`/messaging/events/${event.id}/cancel`));
      toast.success('The event was cancelled', 'Members who had a spot get a notice in the app. No email is sent.');
    } catch (error) {
      toast.error('Could not cancel the event', errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        back={{ to: '/events', label: 'All events' }}
        eyebrow={eventRange(event.startsAt, event.endsAt)}
        title={event.title}
        actions={
          event.canManage && !cancelled ? (
            <>
              <Button to={`/events/${event.id}/edit`} variant="secondary" icon={Pencil}>
                Edit
              </Button>
              {over ? null : (
                <Button variant="ghost" icon={CalendarX2} onClick={() => setConfirmCancel(true)}>
                  Cancel event
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        <EventBadges event={event} />
      </PageHeader>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <aside className="flex flex-col gap-4 lg:order-last lg:sticky lg:top-[calc(var(--shell-topbar-h)+1.5rem)]" aria-label="Attending">
          <Card>
            {cancelled ? (
              <Alert tone="danger" title="This event was cancelled" className="mb-5">
                It will not take place. Members who had a spot got a notice in the app.
              </Alert>
            ) : null}
            <dl className="flex flex-col gap-4">
              <Fact icon={CalendarClock} label="When">
                {eventRange(event.startsAt, event.endsAt)}
                <span className="block text-xs text-muted">
                  {formatDuration(minutes)} · {timeZoneName().replace(/_/g, ' ')}
                </span>
              </Fact>
              {event.host ? (
                <Fact icon={UserRound} label="Host">
                  <Link to={`/u/${event.host.handle}`} className="font-semibold underline decoration-fg/30 underline-offset-4 hover:decoration-current">
                    {event.host.name}
                  </Link>
                  {event.host.headline ? <span className="block text-xs text-muted">{event.host.headline}</span> : null}
                </Fact>
              ) : null}
              <Fact icon={Ticket} label="Open to">
                {event.minTier === 'free' ? 'Every member' : `${planFor(event.minTier).name} members${event.minTier === 'pro' ? ' and up' : ''}`}
              </Fact>
              <Fact icon={UsersRound} label="Seats">
                {event.capacity === null
                  ? 'No limit'
                  : `${event.capacity} in total, ${event.spotsLeft === 0 ? 'none left' : `${pluralize(event.spotsLeft ?? 0, 'spot')} left`}`}
              </Fact>
            </dl>

            {cancelled ? null : !event.canAttend ? (
              <UpgradePrompt tier={event.minTier} feature="This event" compact className="mt-5" />
            ) : (
              <div className="mt-5 flex flex-col gap-2.5 border-t border-line pt-5">
                {over ? (
                  <p className="text-sm text-muted">{event.attending ? 'This event is over. Thanks for being there.' : 'This event is over.'}</p>
                ) : event.attending ? (
                  <>
                    <p className="flex items-center gap-2 text-[0.9375rem] font-semibold text-success-text">
                      <Check className="size-4" aria-hidden="true" />
                      You are going
                    </p>
                    <p className="text-sm text-muted">{reminderNote(event, preferences.data?.muted.includes('event') ?? false)}</p>
                    <Button variant="secondary" onClick={() => void rsvp(false)} loading={busy} fullWidth>
                      Release my spot
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => void rsvp(true)} loading={busy} disabled={full} fullWidth size="lg">
                    {full ? 'This event is full' : 'Save my spot'}
                  </Button>
                )}
                {event.calendarPath && !over ? (
                  <Button href={api.url(event.calendarPath)} download variant="ghost" icon={CalendarPlus} fullWidth>
                    Add to calendar
                  </Button>
                ) : null}
              </div>
            )}
          </Card>

          {cancelled || !event.canAttend ? null : (
            <Card as="section" aria-label="Join link" variant={timing === 'live' && event.joinUrl ? 'brand' : 'surface'}>
              <CardHeader title="Join link" className="mb-2" />
              {event.joinUrl ? (
                <>
                  <p className="mb-3 text-sm text-muted">{timing === 'live' ? 'The session is on right now.' : over ? 'The link the session used.' : 'Opens when the host starts the session.'}</p>
                  <Button href={event.joinUrl} variant={timing === 'live' ? 'primary' : 'secondary'} icon={Video} iconRight={ExternalLink} fullWidth>
                    {timing === 'live' ? 'Join now' : 'Open the join link'}
                  </Button>
                  <div className="mt-2 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{event.joinUrl}</p>
                    <CopyButton text={event.joinUrl} label="Copy link" />
                  </div>
                </>
              ) : event.hasJoinUrl ? (
                <p className="text-sm text-muted">Seats are limited, so the link is shown to members with a spot. Save yours to see it.</p>
              ) : (
                <p className="text-sm text-muted">The host has not added a link yet. It will appear here when they do.</p>
              )}
            </Card>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-6">
          <Card as="section" aria-label="About this event">
            <CardHeader title="About this event" />
            {event.description.trim() === '' ? (
              <p className="text-body text-muted">The host has not added a description yet.</p>
            ) : (
              <Markdown>{event.description}</Markdown>
            )}
          </Card>
          <Attendees event={event} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this event?"
        description={
          event.attendeeCount > 0
            ? `${pluralize(event.attendeeCount, 'member')} with a spot will get a notice in the app, which they see the next time they open it. No email is sent, and a cancelled event cannot be reopened.`
            : 'A cancelled event cannot be reopened.'
        }
        confirmLabel="Cancel event"
        cancelLabel="Keep it"
        tone="danger"
        onConfirm={cancelEvent}
      />
    </>
  );
}
