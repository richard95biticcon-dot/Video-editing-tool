import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, EmptyState, ErrorState, LoadMore, Skeleton, SkeletonGroup, SkeletonText, type StateAction } from '@/ui';
import { type PostFilters, usePostFeed } from '../api.ts';
import { PostCard } from './PostCard.tsx';

export interface PostFeedProps {
  filters: PostFilters;
  /** Accessible name of the list, e.g. "Posts in Wins". */
  label: string;
  hideSpace?: boolean;
  empty: { icon?: LucideIcon; title: string; description: ReactNode; action?: StateAction };
  /** Shown above the first post once the list has loaded (a "new posts" notice). */
  before?: ReactNode;
}

export function PostFeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonGroup label="Loading posts" className="flex flex-col gap-3">
      {Array.from({ length: count }, (_, index) => (
        <Card key={index} padding="none" className="p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <Skeleton circle className="size-10" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <Skeleton className="mt-4 mb-3 h-5 w-3/4" />
          <SkeletonText lines={2} />
        </Card>
      ))}
    </SkeletonGroup>
  );
}

/** A cursor-paginated list of posts with its loading, error and empty states. */
export function PostFeed({ filters, label, hideSpace, empty, before }: PostFeedProps) {
  const query = usePostFeed(filters);
  if (query.isPending) return <PostFeedSkeleton />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />;

  const posts = query.data.pages.flatMap((page) => page.items);
  if (posts.length === 0) {
    return (
      <Card padding="none">
        <EmptyState icon={empty.icon ?? Inbox} title={empty.title} description={empty.description} action={empty.action} />
      </Card>
    );
  }
  return (
    <>
      {before}
      <ul aria-label={label} className="flex flex-col gap-3">
        {posts.map((post) => (
          <li key={post.id}>
            <PostCard post={post} hideSpace={hideSpace} />
          </li>
        ))}
      </ul>
      <LoadMore
        hasMore={query.hasNextPage}
        loading={query.isFetchingNextPage}
        onLoadMore={() => void query.fetchNextPage()}
        label="Load more posts"
        endLabel={posts.length > 5 ? 'You have reached the beginning.' : undefined}
      />
    </>
  );
}
