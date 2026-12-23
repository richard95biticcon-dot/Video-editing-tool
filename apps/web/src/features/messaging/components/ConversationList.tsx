import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, MessagesSquare, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Page } from '@guild/shared';
import type { Conversation } from '@guild/shared/messaging';
import type { ApiError } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { Avatar, CountBadge, EmptyState, ErrorState, LoadMore, RelativeTime, Skeleton, SkeletonGroup, cn } from '@/ui';
import { messagingApi, messagingKeys } from '../data.ts';

/** The avatar of a conversation: the other member, or a group mark. */
export function ConversationAvatar({ conversation, size = 'md' }: { conversation: Conversation; size?: 'sm' | 'md' }) {
  const other = conversation.participants[0];
  if (conversation.kind === 'direct' && other) {
    return <Avatar name={other.name} src={other.avatarUrl} seed={other.id} size={size} decorative />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn('grid shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text', size === 'sm' ? 'size-8' : 'size-10')}
    >
      <UsersRound className={size === 'sm' ? 'size-4' : 'size-5'} />
    </span>
  );
}

function previewOf(conversation: Conversation, myId: string): string {
  const last = conversation.lastMessage;
  if (!last) return 'No messages yet';
  const text = last.deleted ? 'Message deleted' : last.body.replace(/\s+/g, ' ');
  if (last.sender.id === myId) return `You: ${text}`;
  if (conversation.kind === 'group') return `${last.sender.name.split(/\s+/)[0] ?? last.sender.name}: ${text}`;
  return text;
}

function ConversationRow({ conversation, active }: { conversation: Conversation; active: boolean }) {
  const me = useMe();
  const unread = conversation.unreadCount > 0;
  return (
    <li>
      <Link
        to={`/messages/${conversation.id}`}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-h-16 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors duration-(--duration-fast) focus-visible:outline-offset-[-2px]',
          active ? 'bg-brand-soft' : 'hover:bg-fg/5',
        )}
      >
        <ConversationAvatar conversation={conversation} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline gap-2">
            <span className={cn('min-w-0 flex-1 truncate text-[0.9375rem] text-fg', unread ? 'font-bold' : 'font-semibold')}>{conversation.title}</span>
            <RelativeTime date={conversation.updatedAt} short className="shrink-0 text-xs text-faint" />
          </span>
          <span className="flex items-center gap-2">
            <span className={cn('min-w-0 flex-1 truncate text-sm', unread ? 'font-medium text-fg' : 'text-muted')}>{previewOf(conversation, me.id)}</span>
            {conversation.muted ? <BellOff className="size-3.5 shrink-0 text-faint" aria-label="Muted" /> : null}
            <CountBadge count={conversation.unreadCount} label={conversation.unreadCount === 1 ? 'unread message' : 'unread messages'} />
          </span>
        </span>
      </Link>
    </li>
  );
}

function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading conversations" className="flex flex-col gap-1 p-2">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton circle className="size-10 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

export interface ConversationListProps {
  /** the conversation that is open, if any */
  activeId: string | null;
  onCompose: () => void;
}

/** The inbox: every conversation of the member, the latest first, kept current by the realtime stream. */
export function ConversationList({ activeId, onCompose }: ConversationListProps) {
  const queryClient = useQueryClient();
  const query = useInfiniteQuery<Page<Conversation>, ApiError, Conversation[], typeof messagingKeys.conversations, string | null>({
    queryKey: messagingKeys.conversations,
    queryFn: ({ pageParam, signal }) => messagingApi.conversations(pageParam, signal),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((page) => page.items),
  });

  // A realtime message is a hint: reload the list rather than trusting the payload.
  const refresh = () => void queryClient.invalidateQueries({ queryKey: messagingKeys.conversations });
  useRealtime('message.*', refresh);
  useRealtimeReconnect(refresh);

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) return <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} />;

  const conversations = query.data;
  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title="No conversations yet"
        description="Message a member to compare notes, ask for feedback or plan something together."
        action={{ label: 'New message', onClick: onCompose }}
      />
    );
  }

  return (
    <nav aria-label="Conversations">
      <ul className="flex flex-col gap-0.5 p-2">
        {conversations.map((conversation) => (
          <ConversationRow key={conversation.id} conversation={conversation} active={conversation.id === activeId} />
        ))}
      </ul>
      <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Show older conversations" />
    </nav>
  );
}
