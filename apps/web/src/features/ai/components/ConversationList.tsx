import { BookOpen, MessageSquareText } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Badge, EmptyState, ErrorState, LoadMore, RelativeTime, Skeleton, SkeletonGroup, cn } from '@/ui';
import { useConversations } from '../api.ts';

/** The member's conversations, newest first. The open one is marked for sighted and screen-reader users alike. */
export function ConversationList({ className }: { className?: string }) {
  const query = useConversations();

  if (query.isPending) {
    return (
      <SkeletonGroup label="Loading conversations" className={cn('flex flex-col gap-2 p-3', className)}>
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-16 rounded-lg" />
        ))}
      </SkeletonGroup>
    );
  }
  if (query.isError) return <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} className={className} />;

  const conversations = query.data.pages.flatMap((page) => page.items);
  if (conversations.length === 0) {
    return (
      <EmptyState
        size="sm"
        headingLevel={3}
        icon={MessageSquareText}
        title="No conversations yet"
        description="Ask your first question and it will be kept here, so you can pick it up later."
        className={className}
      />
    );
  }

  return (
    <div className={className}>
      <ul className="flex flex-col gap-1 p-2">
        {conversations.map((conversation) => (
          <li key={conversation.id}>
            <NavLink
              to={`/coach/${conversation.id}`}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 flex-col gap-0.5 rounded-lg px-3 py-2.5 transition-colors duration-(--duration-fast)',
                  isActive ? 'bg-brand-soft text-fg' : 'text-fg hover:bg-fg/7',
                )
              }
            >
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{conversation.title}</span>
                {conversation.demo ? (
                  <Badge size="sm" tone="neutral">
                    Demo
                  </Badge>
                ) : null}
                <RelativeTime date={conversation.updatedAt} short className="shrink-0 text-caption text-faint" />
              </span>
              {conversation.lessonTitle ? (
                <span className="flex items-center gap-1.5 text-caption text-brand-text">
                  <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{conversation.lessonTitle}</span>
                </span>
              ) : null}
              {conversation.preview ? <span className="line-clamp-1 text-caption text-muted">{conversation.preview}</span> : null}
            </NavLink>
          </li>
        ))}
      </ul>
      <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Older conversations" className="px-2 pb-3" />
    </div>
  );
}
