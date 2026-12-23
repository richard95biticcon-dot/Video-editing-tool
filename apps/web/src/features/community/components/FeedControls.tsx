import { useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { FEEDS, type Feed, POST_SORTS, type PostSort, TOP_PERIODS, type TopPeriod } from '@guild/shared/community';
import { useMe } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { Button, SegmentedControl, Select, pluralize } from '@/ui';
import { communityKeys } from '../api.ts';

const oneOf = <T extends string>(allowed: readonly T[], value: string | null, fallback: T): T =>
  value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

export interface FeedParams {
  feed: Feed;
  sort: PostSort;
  period: TopPeriod;
  set: (patch: Partial<{ feed: Feed; sort: PostSort; period: TopPeriod }>) => void;
}

/** Which feed is shown lives in the URL (?feed=following&sort=top&period=week), so Back and shared links work. */
export function useFeedParams(): FeedParams {
  const [params, setParams] = useSearchParams();
  const feed = oneOf(FEEDS, params.get('feed'), 'everyone');
  const sort = oneOf(POST_SORTS, params.get('sort'), 'latest');
  const period = oneOf(TOP_PERIODS, params.get('period'), 'month');
  return {
    feed,
    sort,
    period,
    set: (patch) => {
      const next = { feed, sort, period, ...patch };
      const search = new URLSearchParams(params);
      // Defaults stay out of the URL.
      if (next.feed === 'everyone') search.delete('feed');
      else search.set('feed', next.feed);
      if (next.sort === 'latest') search.delete('sort');
      else search.set('sort', next.sort);
      if (next.sort !== 'top' || next.period === 'month') search.delete('period');
      else search.set('period', next.period);
      setParams(search, { replace: true, preventScrollReset: true });
    },
  };
}

const FEED_OPTIONS = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'following', label: 'Following' },
] as const;
const SORT_OPTIONS = [
  { value: 'latest', label: 'Latest' },
  { value: 'top', label: 'Top' },
] as const;
const PERIOD_OPTIONS = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
];

/** The feed switcher (everyone or following) and the order (latest or top, with a period for "top"). */
export function FeedControls({ params }: { params: FeedParams }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <SegmentedControl<Feed> label="Whose posts to show" size="sm" value={params.feed} onValueChange={(feed) => params.set({ feed })} options={FEED_OPTIONS} />
      <div className="flex items-center gap-2">
        {params.sort === 'top' ? (
          <Select
            aria-label="Top posts from"
            value={params.period}
            onChange={(event) => params.set({ period: event.target.value as TopPeriod })}
            options={PERIOD_OPTIONS}
            className="h-9 w-auto rounded-full py-0 text-xs font-semibold sm:h-9"
          />
        ) : null}
        <SegmentedControl<PostSort> label="Order" size="sm" value={params.sort} onValueChange={(sort) => params.set({ sort })} options={SORT_OPTIONS} />
      </div>
    </div>
  );
}

interface PostCreatedHint {
  postId: string;
  spaceSlug: string;
  authorId: string;
}

/**
 * A quiet notice when other members post while the feed is open. The list does not jump under the reader:
 * they choose when to load the new posts.
 */
export function NewPostsNotice({ spaceSlug }: { spaceSlug?: string }) {
  const me = useMe();
  const queryClient = useQueryClient();
  const [fresh, setFresh] = useState<string[]>([]);

  useRealtime<PostCreatedHint>('community.post.created', (hint) => {
    if (hint.authorId === me.id || (spaceSlug !== undefined && hint.spaceSlug !== spaceSlug)) return;
    setFresh((ids) => (ids.includes(hint.postId) ? ids : [...ids, hint.postId]));
  });
  // Whatever was posted while the connection was down is fetched once it is back.
  useRealtimeReconnect(() => void queryClient.invalidateQueries({ queryKey: communityKeys.posts }));

  if (fresh.length === 0) return null;
  return (
    <div className="flex justify-center" role="status">
      <Button
        variant="inverse"
        size="sm"
        icon={ArrowUp}
        onClick={() => {
          setFresh([]);
          void queryClient.invalidateQueries({ queryKey: communityKeys.posts });
          void queryClient.invalidateQueries({ queryKey: communityKeys.spaces });
        }}
      >
        Show {pluralize(fresh.length, 'new post')}
      </Button>
    </div>
  );
}
