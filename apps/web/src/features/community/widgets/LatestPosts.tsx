import { ArrowRight, MessageCircle, MessagesSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, RelativeTime, Skeleton, SkeletonGroup, formatCompactNumber, pluralize } from '@/ui';
import { usePostFeed } from '../api.ts';
import { KindBadge } from '../components/bits.tsx';

const SHOWN = 4;

/** Slot: home dashboard. The newest posts from every space the member can read. */
export default function LatestPosts() {
  const query = usePostFeed({ limit: SHOWN });
  const posts = query.data?.pages[0]?.items ?? [];

  return (
    <Card>
      <CardHeader
        title="From the community"
        action={
          <Button to="/community" variant="ghost" size="sm" iconRight={ArrowRight} className="-mr-2">
            Open the feed
          </Button>
        }
      />
      {query.isPending ? (
        <SkeletonGroup label="Loading the latest posts" className="flex flex-col gap-4">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton circle className="size-8 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} title="The latest posts could not load" onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : posts.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={MessagesSquare}
          title="No conversations yet"
          description="Introduce yourself, share a win or ask the question you are stuck on."
          action={{ label: 'Start the first one', to: '/community', variant: 'secondary' }}
        />
      ) : (
        <ul className="-mx-2 flex flex-col">
          {posts.map((post) => (
            <li key={post.id}>
              <Link
                to={`/community/post/${post.id}`}
                className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors duration-(--duration-fast) hover:bg-fg/5"
              >
                <Avatar name={post.author.name} src={post.author.avatarUrl} seed={post.author.id} size="sm" decorative className="mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-fg">{post.title}</span>
                    <KindBadge kind={post.kind} />
                  </span>
                  <span className="mt-0.5 block truncate text-caption text-muted">
                    {post.author.name} in {post.space.name} · <RelativeTime date={post.createdAt} short />
                  </span>
                </span>
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-caption text-muted tabular-nums" aria-label={pluralize(post.commentCount, 'comment')}>
                  <MessageCircle className="size-3.5" aria-hidden="true" />
                  {formatCompactNumber(post.commentCount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
