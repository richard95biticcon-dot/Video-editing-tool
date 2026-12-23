import { useCallback } from 'react';
import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import type { Page } from '@guild/shared';
import type { Notification, UnreadCounts } from '@guild/shared/messaging';
import { api } from '@/lib/api.ts';
import { messagingKeys } from './data.ts';

type NotificationPages = InfiniteData<Page<Notification>, string | null>;

const markIn = (items: Notification[], id: string | null): Notification[] =>
  items.map((item) => (id === null || item.id === id ? { ...item, read: true } : item));

/**
 * Marking notifications read, shared by the bell and the notifications page. The screen updates at once and the
 * server follows; if the request fails the lists are reloaded so they show the truth again.
 */
export function useMarkNotificationsRead(): { markRead: (notification: Notification) => void; markAllRead: () => Promise<void> } {
  const queryClient = useQueryClient();

  const apply = useCallback(
    (id: string | null) => {
      queryClient.setQueriesData<NotificationPages>({ queryKey: messagingKeys.notifications, predicate: (query) => query.queryKey[2] === 'list' }, (current) =>
        current ? { ...current, pages: current.pages.map((page) => ({ ...page, items: markIn(page.items, id) })) } : current,
      );
      queryClient.setQueryData<Page<Notification>>(messagingKeys.notificationPreview, (current) =>
        current ? { ...current, items: markIn(current.items, id) } : current,
      );
    },
    [queryClient],
  );

  const reload = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: messagingKeys.notifications });
    void queryClient.invalidateQueries({ queryKey: messagingKeys.unread });
  }, [queryClient]);

  const markRead = useCallback(
    (notification: Notification) => {
      if (notification.read) return;
      apply(notification.id);
      queryClient.setQueryData<UnreadCounts>(messagingKeys.unread, (current) =>
        current ? { ...current, notifications: Math.max(0, current.notifications - 1) } : current,
      );
      api.post(`/messaging/notifications/${notification.id}/read`).catch(reload);
    },
    [apply, queryClient, reload],
  );

  const markAllRead = useCallback(async () => {
    apply(null);
    queryClient.setQueryData<UnreadCounts>(messagingKeys.unread, (current) => (current ? { ...current, notifications: 0 } : current));
    try {
      await api.post('/messaging/notifications/read-all');
      // The "unread" filter is now empty: let it reload instead of showing rows that are no longer unread.
      void queryClient.invalidateQueries({ queryKey: messagingKeys.notificationList('unread') });
    } catch (error) {
      reload();
      throw error;
    }
  }, [apply, queryClient, reload]);

  return { markRead, markAllRead };
}
