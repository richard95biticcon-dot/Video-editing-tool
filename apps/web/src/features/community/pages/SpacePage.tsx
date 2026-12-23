import { useState } from 'react';
import { Settings2, SquarePen } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { planFor } from '@guild/shared';
import { useAccess } from '@/lib/auth.tsx';
import { useDocumentTitle } from '@/lib/title.ts';
import { Button, EmptyState, ErrorState, IconButton, PageHeader, Skeleton, SkeletonGroup, UpgradePrompt, pluralize } from '@/ui';
import { useSpaces } from '../api.ts';
import { SpaceGlyph, TierBadge } from '../components/bits.tsx';
import { CommunityLayout } from '../components/CommunityLayout.tsx';
import { FeedControls, NewPostsNotice, useFeedParams } from '../components/FeedControls.tsx';
import { PostComposer } from '../components/PostComposer.tsx';
import { PostFeed, PostFeedSkeleton } from '../components/PostFeed.tsx';
import { SpaceSettings } from '../components/SpaceSettings.tsx';

const BACK = { to: '/community', label: 'Community' };

/** /community/s/:spaceSlug — the posts of one space, pinned posts first. */
export default function SpacePage() {
  const { spaceSlug = '' } = useParams();
  const slug = spaceSlug.toLowerCase();
  const { hasRole } = useAccess();
  const params = useFeedParams();
  const spaces = useSpaces();
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState(false);

  const space = spaces.data?.find((item) => item.slug === slug);
  useDocumentTitle(space?.name);

  if (spaces.isPending) {
    return (
      <>
        <PageHeader
          back={BACK}
          title={
            <SkeletonGroup label="Loading space">
              <Skeleton className="h-9 w-56 max-w-full" />
            </SkeletonGroup>
          }
        />
        <PostFeedSkeleton />
      </>
    );
  }
  if (spaces.isError) {
    return (
      <>
        <PageHeader back={BACK} title="Space" />
        <ErrorState error={spaces.error} onRetry={() => void spaces.refetch()} retrying={spaces.isRefetching} />
      </>
    );
  }
  if (!space) {
    return (
      <EmptyState
        headingLevel={1}
        title="This space does not exist"
        description="It may have been renamed. Every space is listed on the community page."
        action={{ label: 'Go to the community', to: '/community' }}
      />
    );
  }

  const header = (
    <PageHeader
      back={BACK}
      eyebrow="Space"
      title={
        <span className="flex items-center gap-3">
          <SpaceGlyph icon={space.icon} size="lg" />
          <span className="min-w-0">{space.name}</span>
        </span>
      }
      description={space.description}
      actions={
        space.locked ? null : (
          <>
            {hasRole('admin') ? <IconButton icon={Settings2} label="Edit this space" variant="secondary" onClick={() => setEditing(true)} /> : null}
            <Button icon={SquarePen} onClick={() => setComposing(true)}>
              New post
            </Button>
          </>
        )
      }
    >
      <p className="flex flex-wrap items-center gap-2 text-caption text-muted">
        <TierBadge tier={space.minTier} />
        {space.minTier === 'free' ? 'Open to every member' : `For ${planFor(space.minTier).name} members`}
        {space.locked ? null : (
          <>
            <span aria-hidden="true">·</span>
            {pluralize(space.postCount, 'post')}
          </>
        )}
      </p>
    </PageHeader>
  );

  if (space.locked) {
    return (
      <>
        {header}
        <CommunityLayout>
          <UpgradePrompt tier={space.minTier} feature={space.name} />
        </CommunityLayout>
      </>
    );
  }

  return (
    <>
      {header}
      <CommunityLayout>
        <FeedControls params={params} />
        <PostFeed
          label={`Posts in ${space.name}`}
          hideSpace
          filters={{ space: space.slug, feed: params.feed, sort: params.sort, ...(params.sort === 'top' ? { period: params.period } : {}) }}
          empty={
            params.feed === 'following'
              ? { title: 'Nothing here from members you follow', description: 'Switch to Everyone to see every post in this space.' }
              : params.sort === 'top'
                ? { title: 'No top posts in this period', description: 'Try a longer period, or switch back to Latest.' }
                : {
                    title: `${space.name} is waiting for its first post`,
                    description: space.description,
                    action: { label: 'Write the first post', onClick: () => setComposing(true), icon: SquarePen },
                  }
          }
          before={<NewPostsNotice spaceSlug={space.slug} />}
        />
      </CommunityLayout>

      <PostComposer open={composing} onClose={() => setComposing(false)} spaces={spaces.data} defaultSpace={space.slug} />
      {editing ? <SpaceSettings open onClose={() => setEditing(false)} space={space} /> : null}
    </>
  );
}
