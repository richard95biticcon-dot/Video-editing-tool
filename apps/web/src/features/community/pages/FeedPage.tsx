import { useState } from 'react';
import { MessagesSquare, SquarePen, UsersRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAccess, useMe } from '@/lib/auth.tsx';
import { Avatar, Button, Card, PageHeader } from '@/ui';
import { useSpaces } from '../api.ts';
import { CommunityLayout } from '../components/CommunityLayout.tsx';
import { FeedControls, NewPostsNotice, useFeedParams } from '../components/FeedControls.tsx';
import { PostComposer } from '../components/PostComposer.tsx';
import { PostFeed } from '../components/PostFeed.tsx';
import { SpaceSettings } from '../components/SpaceSettings.tsx';

const TOP_EMPTY = {
  week: 'Nothing has picked up reactions or replies this week. Try a longer period.',
  month: 'Nothing has picked up reactions or replies this month. Try all time.',
  all: 'Posts with reactions and replies rise to the top here.',
} as const;

/** /community — every space in one feed, with the composer, the feed switcher and the list of spaces. */
export default function FeedPage() {
  const me = useMe();
  const { hasRole } = useAccess();
  const navigate = useNavigate();
  const params = useFeedParams();
  const spaces = useSpaces();
  const [composing, setComposing] = useState(false);
  const [creatingSpace, setCreatingSpace] = useState(false);

  const compose = () => setComposing(true);
  const empty =
    params.feed === 'following'
      ? {
          icon: UsersRound,
          title: 'Your following feed is quiet',
          description: 'Follow members whose thinking you like and their posts will collect here.',
          action: { label: 'Find members', to: '/members' },
        }
      : params.sort === 'top'
        ? { title: 'No top posts yet', description: TOP_EMPTY[params.period] }
        : {
            icon: MessagesSquare,
            title: 'No posts yet',
            description: 'Introduce yourself, share a win or ask the question you are stuck on.',
            action: { label: 'Write the first post', onClick: compose, icon: SquarePen },
          };

  return (
    <>
      <PageHeader
        title="Community"
        description="What members are shipping, asking and learning."
        actions={
          <Button icon={SquarePen} onClick={compose}>
            New post
          </Button>
        }
      />
      <CommunityLayout onCreateSpace={hasRole('admin') ? () => setCreatingSpace(true) : undefined}>
        <Card padding="none" className="flex items-center gap-3 p-3">
          <Avatar name={me.name} src={me.avatarUrl} seed={me.id} decorative />
          <button
            type="button"
            onClick={compose}
            className="h-11 min-w-0 flex-1 truncate rounded-full bg-fg/6 px-4 text-left text-[0.9375rem] text-muted transition-colors duration-(--duration-fast) hover:bg-fg/10"
          >
            Share a win, ask a question, start a discussion
          </button>
        </Card>
        <FeedControls params={params} />
        <PostFeed
          label={params.feed === 'following' ? 'Posts from members you follow' : 'Posts from every space'}
          filters={{ feed: params.feed, sort: params.sort, ...(params.sort === 'top' ? { period: params.period } : {}) }}
          empty={empty}
          before={<NewPostsNotice />}
        />
      </CommunityLayout>

      <PostComposer open={composing} onClose={() => setComposing(false)} spaces={spaces.data ?? []} />
      {creatingSpace ? <SpaceSettings open onClose={() => setCreatingSpace(false)} onSaved={(space) => navigate(`/community/s/${space.slug}`)} /> : null}
    </>
  );
}
