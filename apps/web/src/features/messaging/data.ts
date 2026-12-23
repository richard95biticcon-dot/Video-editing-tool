import { useEffect, useState } from 'react';
import { type InfiniteData, type QueryClient, type UseQueryResult, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Page } from '@guild/shared';
import type {
  BlockedMember,
  CommunityEvent,
  Conversation,
  EventListQuery,
  MemberSearchResult,
  Message,
  MessagingMember,
  Notification,
  NotificationPreferences,
  UnreadCounts,
} from '@guild/shared/messaging';
import { type ApiError, api } from '@/lib/api.ts';

/** Everything the messaging feature asks the server, in one place: paths, query keys and cache updates. */

export const PAGE_SIZE = { conversations: 30, messages: 30, notifications: 20, events: 12, attendees: 24 } as const;

export const messagingKeys = {
  all: ['messaging'] as const,
  unread: ['messaging', 'unread'] as const,
  conversations: ['messaging', 'conversations'] as const,
  conversation: (id: string) => ['messaging', 'conversation', id] as const,
  messages: (id: string) => ['messaging', 'messages', id] as const,
  memberSearch: (term: string) => ['messaging', 'members', 'search', term] as const,
  member: (handle: string) => ['messaging', 'members', 'handle', handle] as const,
  blocks: ['messaging', 'blocks'] as const,
  notifications: ['messaging', 'notifications'] as const,
  notificationList: (filter: 'all' | 'unread') => ['messaging', 'notifications', 'list', filter] as const,
  notificationPreview: ['messaging', 'notifications', 'preview'] as const,
  notificationPreferences: ['messaging', 'notification-preferences'] as const,
  events: ['messaging', 'events'] as const,
  eventList: (when: EventListQuery['when']) => ['messaging', 'events', 'list', when] as const,
  eventPreview: ['messaging', 'events', 'preview'] as const,
  event: (id: string) => ['messaging', 'events', 'detail', id] as const,
  attendees: (id: string) => ['messaging', 'events', 'attendees', id] as const,
};

export const messagingApi = {
  unread: (signal?: AbortSignal) => api.get<UnreadCounts>('/messaging/unread', { signal }),

  conversations: (cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<Conversation>>('/messaging/conversations', { query: { cursor, limit: PAGE_SIZE.conversations }, signal }),
  conversation: (id: string, signal?: AbortSignal) => api.get<Conversation>(`/messaging/conversations/${encodeURIComponent(id)}`, { signal }),
  messages: (id: string, cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<Message>>(`/messaging/conversations/${encodeURIComponent(id)}/messages`, { query: { cursor, limit: PAGE_SIZE.messages }, signal }),
  markRead: (id: string) => api.post<Conversation>(`/messaging/conversations/${encodeURIComponent(id)}/read`),

  searchMembers: (term: string, signal?: AbortSignal) => api.get<MemberSearchResult[]>('/messaging/members', { query: { q: term, limit: 8 }, signal }),
  member: (handle: string, signal?: AbortSignal) => api.get<MemberSearchResult>(`/messaging/members/${encodeURIComponent(handle)}`, { signal }),
  blocks: (signal?: AbortSignal) => api.get<BlockedMember[]>('/messaging/blocks', { signal }),

  notifications: (filter: 'all' | 'unread', cursor: string | null, limit: number, signal?: AbortSignal) =>
    api.get<Page<Notification>>('/messaging/notifications', { query: { filter, cursor, limit }, signal }),
  notificationPreferences: (signal?: AbortSignal) => api.get<NotificationPreferences>('/messaging/notifications/preferences', { signal }),

  events: (when: EventListQuery['when'], cursor: string | null, limit: number, signal?: AbortSignal) =>
    api.get<Page<CommunityEvent>>('/messaging/events', { query: { when, cursor, limit }, signal }),
  event: (id: string, signal?: AbortSignal) => api.get<CommunityEvent>(`/messaging/events/${encodeURIComponent(id)}`, { signal }),
  attendees: (id: string, cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<MessagingMember>>(`/messaging/events/${encodeURIComponent(id)}/attendees`, { query: { cursor, limit: PAGE_SIZE.attendees }, signal }),
};

/** The two badge counts. One request, shared by the bell and the navigation badges. */
export function useUnreadCounts(): UseQueryResult<UnreadCounts, ApiError> {
  return useQuery<UnreadCounts, ApiError>({
    queryKey: messagingKeys.unread,
    queryFn: ({ signal }) => messagingApi.unread(signal),
    staleTime: 60_000,
  });
}

export function setUnreadNotifications(client: QueryClient, count: number): void {
  client.setQueryData<UnreadCounts>(messagingKeys.unread, (current) => (current ? { ...current, notifications: count } : current));
}

type MessagePages = InfiniteData<Page<Message>, string | null>;

/** Adds a message to the cached thread (newest first) unless it is already there. */
export function addMessageToCache(client: QueryClient, message: Message): void {
  client.setQueryData<MessagePages>(messagingKeys.messages(message.conversationId), (current) => {
    if (!current) return current;
    if (current.pages.some((page) => page.items.some((item) => item.id === message.id))) return current;
    const [first, ...rest] = current.pages;
    if (!first) return current;
    return { ...current, pages: [{ ...first, items: [message, ...first.items] }, ...rest] };
  });
}

/** Blanks a deleted message in the cached thread. */
export function markMessageDeleted(client: QueryClient, conversationId: string, messageId: string): void {
  client.setQueryData<MessagePages>(messagingKeys.messages(conversationId), (current) => {
    if (!current) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => (item.id === messageId ? { ...item, body: '', deleted: true } : item)),
      })),
    };
  });
}

/** Debounces a fast-changing value (a search box) so a request is made only when typing pauses. */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Invalidate every list that shows conversations (the inbox and the badge). */
export function useInvalidateConversations(): () => void {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: messagingKeys.conversations });
    void client.invalidateQueries({ queryKey: messagingKeys.unread });
  };
}
