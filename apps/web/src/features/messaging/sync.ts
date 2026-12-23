import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Page } from '@guild/shared';
import type { Conversation, MessageNewPayload, NotificationNewPayload, NotificationReadPayload } from '@guild/shared/messaging';
import { useMe } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { useToast } from '@/ui';
import { messagingKeys, setUnreadNotifications } from './data.ts';

const PREVIEW_LENGTH = 90;

/**
 * Keeps the badges and the cached lists in step with the realtime stream, and announces a new message with a
 * toast when the member is somewhere else in the app. Mounted once, by the bell in the top bar.
 */
export function useMessagingSync(): void {
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();

  useRealtime<NotificationNewPayload>('notification.new', (payload) => {
    setUnreadNotifications(queryClient, payload.unreadCount);
    void queryClient.invalidateQueries({ queryKey: messagingKeys.notifications });
  });
  useRealtime<NotificationReadPayload>('notification.read', (payload) => {
    setUnreadNotifications(queryClient, payload.unreadCount);
    void queryClient.invalidateQueries({ queryKey: messagingKeys.notifications });
  });

  useRealtime('message.*', () => void queryClient.invalidateQueries({ queryKey: messagingKeys.unread }));
  useRealtime<MessageNewPayload>('message.new', (payload) => {
    const { message, conversationId } = payload;
    // Inside the messages area the inbox itself shows what arrived.
    if (message.sender.id === me.id || pathname === '/messages' || pathname.startsWith('/messages/')) return;
    const cached = queryClient
      .getQueryData<{ pages: Page<Conversation>[] }>(messagingKeys.conversations)
      ?.pages.flatMap((page) => page.items)
      .find((conversation) => conversation.id === conversationId);
    if (cached?.muted) return;
    const text = message.body.replace(/\s+/g, ' ');
    toast({
      title: `New message from ${message.sender.name}`,
      description: text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text,
      action: { label: 'Open', onClick: () => void navigate(`/messages/${conversationId}`) },
    });
  });

  // The stream dropped for a while: anything may have been missed.
  useRealtimeReconnect(() => void queryClient.invalidateQueries({ queryKey: messagingKeys.all }));
}
