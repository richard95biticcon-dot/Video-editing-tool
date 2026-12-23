import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarX2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { CommunityEvent, CreateEventInput } from '@guild/shared/messaging';
import { type ApiError, api, isApiError } from '@/lib/api.ts';
import { RequireRole } from '@/lib/auth.tsx';
import { useDocumentTitle } from '@/lib/title.ts';
import { Alert, Button, EmptyState, ErrorState, PageHeader, SkeletonGroup, SkeletonText, useToast } from '@/ui';
import { EventForm } from '../components/EventForm.tsx';
import { messagingApi, messagingKeys } from '../data.ts';

function Editor({ eventId }: { eventId: string | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const editing = eventId !== null;
  useDocumentTitle(editing ? 'Edit event' : 'New event');

  const query = useQuery<CommunityEvent, ApiError>({
    queryKey: messagingKeys.event(eventId ?? ''),
    queryFn: ({ signal }) => messagingApi.event(eventId ?? '', signal),
    enabled: editing,
    // An editor should start from what is stored now, not from a cached copy.
    staleTime: 0,
  });

  const save = async (input: CreateEventInput) => {
    const saved = editing
      ? await api.patch<CommunityEvent>(`/messaging/events/${eventId}`, input)
      : await api.post<CommunityEvent>('/messaging/events', input);
    queryClient.setQueryData(messagingKeys.event(saved.id), saved);
    void queryClient.invalidateQueries({ queryKey: messagingKeys.events, predicate: (cached) => cached.queryKey[2] !== 'detail' });
    toast.success(editing ? 'Event updated' : 'Event published');
    void navigate(`/events/${saved.id}`);
  };

  if (!editing) {
    return (
      <>
        <PageHeader back={{ to: '/events', label: 'All events' }} title="New event" description="Schedule a live session, a workshop or a roundtable." />
        <EventForm submitLabel="Publish event" onSubmit={save} cancelTo="/events" />
      </>
    );
  }

  if (query.isPending) {
    return (
      <SkeletonGroup label="Loading the event">
        <SkeletonText lines={8} />
      </SkeletonGroup>
    );
  }
  if (query.isError) {
    if (isApiError(query.error, 'not_found')) {
      return (
        <EmptyState
          icon={CalendarX2}
          headingLevel={1}
          title="We could not find that event"
          description="It may have been removed."
          action={{ label: 'See all events', to: '/events' }}
        />
      );
    }
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }

  const event = query.data;
  return (
    <>
      <PageHeader back={{ to: `/events/${event.id}`, label: 'Back to the event' }} title="Edit event" description={event.title} />
      {event.status === 'cancelled' ? (
        <Alert
          tone="warning"
          title="This event was cancelled"
          actions={
            <Button to="/events/new" size="sm" variant="secondary">
              Schedule a new event
            </Button>
          }
        >
          A cancelled event cannot be changed or reopened.
        </Alert>
      ) : (
        // Keyed by the stored version, so a refetch that brings newer data resets the form to it.
        <EventForm key={event.updatedAt} event={event} submitLabel="Save changes" onSubmit={save} cancelTo={`/events/${event.id}`} />
      )}
    </>
  );
}

/** /events/new and /events/:eventId/edit — the event editor, for moderators and admins. */
export default function EventEditorPage() {
  const { eventId } = useParams();
  return (
    <RequireRole role="moderator">
      <Editor key={eventId ?? 'new'} eventId={eventId ?? null} />
    </RequireRole>
  );
}
