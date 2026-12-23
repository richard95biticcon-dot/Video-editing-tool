import { useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCheck, SlidersHorizontal } from 'lucide-react';
import { BRAND, type Page } from '@guild/shared';
import { type Notification, NOTIFICATION_RETENTION_DAYS } from '@guild/shared/messaging';
import { type ApiError, errorMessage } from '@/lib/api.ts';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { Button, Card, EmptyState, ErrorState, LoadMore, PageHeader, SegmentedControl, Skeleton, SkeletonGroup, pluralize, useToast } from '@/ui';
import { NotificationItem } from '../components/NotificationItem.tsx';
import { NotificationPreferencesDialog } from '../components/NotificationPreferencesDialog.tsx';
import { PAGE_SIZE, messagingApi, messagingKeys, useUnreadCounts } from '../data.ts';
import { useMarkNotificationsRead } from '../notifications.ts';

type Filter = 'all' | 'unread';

function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading notifications" className="flex flex-col divide-y divide-line">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
          <Skeleton circle className="size-10 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** /notifications — everything the member was told, newest first, with read state and preferences. */
export default function NotificationsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const { markRead, markAllRead } = useMarkNotificationsRead();
  const unread = useUnreadCounts().data?.notifications ?? 0;

  const query = useInfiniteQuery<Page<Notification>, ApiError, Notification[], ReturnType<typeof messagingKeys.notificationList>, string | null>({
    queryKey: messagingKeys.notificationList(filter),
    queryFn: ({ pageParam, signal }) => messagingApi.notifications(filter, pageParam, PAGE_SIZE.notifications, signal),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((page) => page.items),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: messagingKeys.notifications });
    void queryClient.invalidateQueries({ queryKey: messagingKeys.unread });
  };
  useRealtime('notification.*', refresh);
  useRealtimeReconnect(refresh);

  const readAll = async () => {
    setMarkingAll(true);
    try {
      await markAllRead();
    } catch (error) {
      toast.error('Could not mark everything as read', errorMessage(error));
    } finally {
      setMarkingAll(false);
    }
  };

  const hasUnread = unread > 0 || (query.data?.some((notification) => !notification.read) ?? false);

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `You have ${pluralize(unread, 'unread notification')}.` : 'Replies, mentions, reminders and news from the team.'}
        actions={
          <>
            <Button variant="secondary" icon={CheckCheck} onClick={() => void readAll()} loading={markingAll} disabled={!hasUnread}>
              Mark all read
            </Button>
            <Button variant="ghost" icon={SlidersHorizontal} onClick={() => setPreferencesOpen(true)}>
              Preferences
            </Button>
          </>
        }
      >
        <SegmentedControl<Filter>
          label="Show"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
          ]}
        />
      </PageHeader>

      <Card padding="none" className="overflow-hidden">
        {query.isPending ? (
          <ListSkeleton />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
            description={
              filter === 'unread'
                ? 'Nothing is waiting for you right now.'
                : 'When someone replies to you, mentions you or an event you joined is about to start, you will see it here, in the app.'
            }
            action={filter === 'unread' ? { label: 'Show all notifications', onClick: () => setFilter('all'), variant: 'secondary' } : undefined}
          />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {query.data.map((notification) => (
              <li key={notification.id}>
                <NotificationItem notification={notification} onOpen={markRead} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {query.isSuccess ? (
        <LoadMore
          hasMore={query.hasNextPage}
          loading={query.isFetchingNextPage}
          onLoadMore={() => void query.fetchNextPage()}
          endLabel={query.data.length > PAGE_SIZE.notifications ? 'That is everything.' : undefined}
        />
      ) : null}

      <p className="mt-6 text-caption text-muted">
        Notifications appear here and on the bell. {BRAND.name} does not send email or push notifications, so nothing reaches you while the app is closed;
        in Preferences you can let this device show a system notification while the app is open in the background. Read notifications are kept for{' '}
        {NOTIFICATION_RETENTION_DAYS.read} days, unread ones for {NOTIFICATION_RETENTION_DAYS.unread}.
      </p>

      {preferencesOpen ? <NotificationPreferencesDialog onClose={() => setPreferencesOpen(false)} /> : null}
    </>
  );
}
