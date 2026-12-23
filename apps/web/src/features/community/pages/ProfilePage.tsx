import { Suspense, useState, type ReactNode } from 'react';
import { CalendarDays, Ellipsis, Flag, Flame, Mail, Settings, Sparkles } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { planFor } from '@guild/shared';
import type { MemberProfile } from '@guild/shared/community';
import { ErrorBoundary } from '@/app/ErrorBoundary.tsx';
import BadgeShelf from '@/features/gamification/BadgeShelf.tsx';
import UserLearningStats from '@/features/learning/widgets/UserLearningStats.tsx';
import { isApiError } from '@/lib/api.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  ErrorState,
  IconButton,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  formatCompactNumber,
  formatDate,
  formatNumber,
} from '@/ui';
import { useProfile } from '../api.ts';
import { RoleBadge, TierBadge } from '../components/bits.tsx';
import { ConnectionsDialog } from '../components/ConnectionsDialog.tsx';
import { FollowButton } from '../components/FollowButton.tsx';
import { PostFeed } from '../components/PostFeed.tsx';
import { ReportDialog } from '../components/ReportDialog.tsx';

/** A slot owned by another feature: its own loading state, and a failure never takes the profile down. */
function Slot({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary fallback={null}>
      <Suspense
        fallback={
          <Card>
            <SkeletonGroup label="Loading">
              <Skeleton className="mb-4 h-5 w-32" />
              <SkeletonText lines={2} />
            </SkeletonGroup>
          </Card>
        }
      >
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}

function Stat({ value, label, onClick }: { value: number; label: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="text-subheading text-fg tabular-nums">{formatCompactNumber(value)}</span> <span className="text-muted">{label}</span>
    </>
  );
  if (!onClick) return <span className="text-sm">{content}</span>;
  return (
    <button type="button" onClick={onClick} className="touch-target rounded-sm text-sm hover:underline" aria-label={`${formatNumber(value)} ${label}. Show the list`}>
      {content}
    </button>
  );
}

function ProfileHeader({ profile }: { profile: MemberProfile }) {
  const { user, counts } = profile;
  const [connections, setConnections] = useState<'followers' | 'following' | null>(null);
  const [reporting, setReporting] = useState(false);

  return (
    <Card as="section" padding="none" className="p-5 sm:p-7" aria-label="Profile">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <Avatar name={user.name} src={user.avatarUrl} seed={user.id} size="xl" decorative className="sm:size-28 sm:text-4xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-title text-fg">{user.name}</h1>
              <p className="mt-1 text-sm text-muted">
                @{user.handle}
                {profile.followsYou ? <Badge size="sm" className="ml-2 align-middle">Follows you</Badge> : null}
              </p>
            </div>
            <div className="flex items-center gap-2 sm:shrink-0">
              {profile.isMe ? (
                <Button to="/settings/profile" variant="secondary" icon={Settings}>
                  Edit profile
                </Button>
              ) : (
                <>
                  <FollowButton member={user} following={profile.isFollowing} className="min-w-0 flex-1 shrink px-3 sm:flex-none sm:px-5" />
                  <Button to={`/messages?to=${encodeURIComponent(user.handle)}`} variant="secondary" icon={Mail} className="min-w-0 flex-1 shrink px-3 sm:flex-none sm:px-5">
                    Message
                  </Button>
                  <DropdownMenu trigger={<IconButton icon={Ellipsis} label={`More actions for ${user.name}`} variant="secondary" />} align="end">
                    <DropdownMenuItem icon={Flag} onSelect={() => setReporting(true)}>
                      Report this member
                    </DropdownMenuItem>
                  </DropdownMenu>
                </>
              )}
            </div>
          </div>

          {user.headline ? <p className="mt-3 text-body text-fg">{user.headline}</p> : null}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Badge tone="brand" icon={Sparkles}>
              Level {user.level}
            </Badge>
            <TierBadge tier={user.tier} size="md" />
            <RoleBadge role={user.role} size="md" />
            {user.streak > 1 ? (
              <Badge tone="accent" icon={Flame}>
                {user.streak}-day streak
              </Badge>
            ) : null}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <Stat value={counts.posts} label={counts.posts === 1 ? 'post' : 'posts'} />
            <Stat value={counts.followers} label={counts.followers === 1 ? 'follower' : 'followers'} onClick={() => setConnections('followers')} />
            <Stat value={counts.following} label="following" onClick={() => setConnections('following')} />
          </div>
        </div>
      </div>

      {connections ? <ConnectionsDialog open onClose={() => setConnections(null)} member={user} direction={connections} isMe={profile.isMe} /> : null}
      {reporting ? <ReportDialog open onClose={() => setReporting(false)} targetType="user" targetId={user.id} /> : null}
    </Card>
  );
}

function About({ profile }: { profile: MemberProfile }) {
  const { user, counts } = profile;
  const facts: { label: string; value: string }[] = [
    { label: 'Member since', value: formatDate(user.joinedAt, 'long') },
    { label: 'Plan', value: planFor(user.tier).name },
    { label: 'Level', value: `${user.level} (${formatNumber(user.xp)} XP)` },
    { label: 'Comments written', value: formatNumber(counts.comments) },
  ];
  return (
    <Card>
      <h2 className="text-heading text-fg">About {profile.isMe ? 'you' : user.name}</h2>
      {user.bio ? (
        <p className="mt-3 text-body whitespace-pre-line text-fg">{user.bio}</p>
      ) : (
        <p className="mt-3 text-body text-muted">
          {profile.isMe ? 'You have not written a bio yet. A few lines about what you sell and who you help make it easier for others to help you.' : `${user.name} has not written a bio yet.`}
        </p>
      )}
      {profile.isMe && !user.bio ? (
        <Button to="/settings/profile" variant="secondary" size="sm" className="mt-3">
          Write your bio
        </Button>
      ) : null}
      <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-line pt-5 sm:grid-cols-2">
        {facts.map((fact) => (
          <div key={fact.label} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="flex items-center gap-1.5 text-caption text-muted">
              {fact.label === 'Member since' ? <CalendarDays className="size-3.5" aria-hidden="true" /> : null}
              {fact.label}
            </dt>
            <dd className="text-sm font-semibold text-fg sm:mt-0.5">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <>
      <h1 className="sr-only">Profile</h1>
      <Card padding="none" className="p-5 sm:p-7">
        <SkeletonGroup label="Loading profile" className="flex flex-col gap-4 sm:flex-row sm:gap-6">
          <Skeleton circle className="size-20 shrink-0 sm:size-28" />
          <div className="flex-1">
            <Skeleton className="h-8 w-56 max-w-full" />
            <Skeleton className="mt-3 mb-5 h-4 w-28" />
            <SkeletonText lines={2} />
          </div>
        </SkeletonGroup>
      </Card>
    </>
  );
}

/** /u/:handle — a member's public profile: who they are, what they post, their badges and learning. */
export default function ProfilePage() {
  const { handle = '' } = useParams();
  const query = useProfile(handle);
  const profile = query.data;
  useDocumentTitle(profile?.user.name);

  if (query.isPending) return <ProfileSkeleton />;
  if (query.isError || !profile) {
    if (isApiError(query.error, 'not_found') || isApiError(query.error, 'bad_request')) {
      return (
        <EmptyState
          headingLevel={1}
          title="No member with that handle"
          description={`Nobody goes by @${handle} here. They may have changed their handle.`}
          action={{ label: 'Browse members', to: '/members' }}
        />
      );
    }
    return (
      <>
        <h1 className="sr-only">Profile</h1>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      </>
    );
  }

  const { user } = profile;
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <ProfileHeader profile={profile} />
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
        <Tabs defaultValue="posts" className="min-w-0">
          <TabList label={`${user.name}'s profile`}>
            <Tab value="posts" trailing={profile.counts.posts > 0 ? <span className="text-caption text-faint tabular-nums">{formatCompactNumber(profile.counts.posts)}</span> : undefined}>
              Posts
            </Tab>
            <Tab value="about">About</Tab>
          </TabList>
          <TabPanel value="posts" className="flex flex-col gap-3 pt-4">
            <PostFeed
              label={`Posts by ${user.name}`}
              filters={{ author: user.handle }}
              empty={{
                title: profile.isMe ? 'You have not posted yet' : `${user.name} has not posted yet`,
                description: profile.isMe ? 'Your posts collect here. An introduction is a good first one.' : 'When they do, their posts show up here.',
                action: profile.isMe ? { label: 'Go to the community', to: '/community' } : undefined,
              }}
            />
          </TabPanel>
          <TabPanel value="about" className="pt-4">
            <About profile={profile} />
          </TabPanel>
        </Tabs>
        <aside aria-label="Achievements and learning" className="flex min-w-0 flex-col gap-5">
          <Slot>
            <BadgeShelf userId={user.id} />
          </Slot>
          <Slot>
            <UserLearningStats userId={user.id} />
          </Slot>
        </aside>
      </div>
    </div>
  );
}
