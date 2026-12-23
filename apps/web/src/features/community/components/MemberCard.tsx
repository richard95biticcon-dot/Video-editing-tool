import { Link } from 'react-router-dom';
import type { MemberSummary } from '@guild/shared/community';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { Avatar, Badge, Card, pluralize } from '@/ui';
import { RoleBadge, TierBadge } from './bits.tsx';
import { FollowButton } from './FollowButton.tsx';

export interface MemberCardProps {
  member: MemberSummary;
  /** A single row for dialogs and narrow lists, instead of the directory card. */
  compact?: boolean;
  className?: string;
}

/** One member in the directory or in a list of followers: who they are, and a follow button. */
export function MemberCard({ member, compact = false, className }: MemberCardProps) {
  const me = useMe();
  const isMe = member.id === me.id;
  const profile = `/u/${member.handle}`;

  if (compact) {
    return (
      <div className={cn('flex items-center gap-3 py-2.5', className)}>
        <Link to={profile} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg">
          <Avatar name={member.name} src={member.avatarUrl} seed={member.id} decorative />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-fg">{member.name}</span>
            <span className="block truncate text-caption text-muted">{member.headline || `@${member.handle}`}</span>
          </span>
        </Link>
        {isMe ? <Badge size="sm">You</Badge> : <FollowButton member={member} following={member.isFollowing} size="sm" />}
      </div>
    );
  }

  return (
    <Card as="li" padding="none" className={cn('flex flex-col gap-3 p-4', className)}>
      <div className="flex items-start gap-3">
        <Link to={profile} aria-hidden="true" tabIndex={-1} className="shrink-0 rounded-full">
          <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size="lg" decorative />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={profile} className="block truncate text-subheading text-fg hover:underline">
            {member.name}
          </Link>
          <p className="truncate text-caption text-muted">@{member.handle}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="brand" size="sm">
              Level {member.level}
            </Badge>
            <RoleBadge role={member.role} />
            <TierBadge tier={member.tier} />
            {member.followsYou ? <Badge size="sm">Follows you</Badge> : null}
          </div>
        </div>
      </div>
      {member.headline ? <p className="line-clamp-2 text-sm text-fg">{member.headline}</p> : null}
      <div className="mt-auto flex items-center justify-between gap-3 pt-1">
        <p className="text-caption text-muted">
          {pluralize(member.postCount, 'post')} · {pluralize(member.followerCount, 'follower')}
        </p>
        {isMe ? <Badge size="sm">You</Badge> : <FollowButton member={member} following={member.isFollowing} size="sm" />}
      </div>
    </Card>
  );
}
