import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Page } from '@guild/shared';
import type { Conversation, MessageNewPayload, NotificationNewPayload, NotificationReadPayload } from '@guild/shared/messaging';
import { useMe } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { useToast } from '@/ui';
import { messagingKeys, setUnreadNotifications } from './data.ts';
import { isInternalLink } from './format.tsx';
import { useMarkNotificationsRead } from './notifications.ts';
import { showSystemNotification } from './systemNotifications.ts';

const PREVIEW_LENGTH = 90;

/**
 * Keeps the badges and the cached lists in step with the realtime stream, and announces what arrives: with a
 * system notification when the app is in the background and the member switched those on for this device,
 * otherwise (for a new message, when the member is somewhere else in the app) with a toast.
 * Mounted once, by the bell in the top bar.
 */
export function useMessagingSync(): void {
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const { markRead } = useMarkNotificationsRead();

  useRealtime<NotificationNewPayload>('notification.new', (payload) => {
    setUnreadNotifications(queryClient, payload.unreadCount);
    void queryClient.invalidateQueries({ queryKey: messagingKeys.notifications });
    const { notification } = payload;
    showSystemNotification({
      title: notification.title,
      body: notification.body || undefined,
      tag: `notification.${notification.id}`,
      onOpen: () => {
        markRead(notification);
        void navigate(notification.link && isInternalLink(notification.link) ? notification.link : '/notifications');
      },
    });
  });
  useRealtime<NotificationReadPayload>('notification.read', (payload) => {
    setUnreadNotifications(queryClient, payload.unreadCount);
    void queryClient.invalidateQueries({ queryKey: messagingKeys.notifications });
  });

  useRealtime('message.*', () => void queryClient.invalidateQueries({ queryKey: messagingKeys.unread }));
  useRealtime<MessageNewPayload>('message.new', (payload) => {
    const { message, conversationId } = payload;
    if (message.sender.id === me.id) return;
    const cached = queryClient
      .getQueryData<{ pages: Page<Conversation>[] }>(messagingKeys.conversations)
      ?.pages.flatMap((page) => page.items)
      .find((conversation) => conversation.id === conversationId);
    if (cached?.muted) return;

    const text = message.body.replace(/\s+/g, ' ');
    const title = `New message from ${message.sender.name}`;
    const description = text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
    const open = () => void navigate(`/messages/${conversationId}`);
    // One notification per conversation: a second message replaces the first instead of stacking.
    if (showSystemNotification({ title, body: description, tag: `conversation.${conversationId}`, onOpen: open })) return;
    // Inside the messages area the inbox itself shows what arrived.
    if (pathname === '/messages' || pathname.startsWith('/messages/')) return;
    toast({ title, description, action: { label: 'Open', onClick: open } });
  });

  // The stream dropped for a while: anything may have been missed.
  useRealtimeReconnect(() => void queryClient.invalidateQueries({ queryKey: messagingKeys.all }));
}
