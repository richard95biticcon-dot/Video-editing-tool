import { Link } from 'react-router-dom';
import type { LeaderboardMember } from '@guild/shared/gamification';
import { cn } from '@/lib/cn.ts';
import { Avatar, Badge, formatNumber } from '@/ui';

export interface LeaderboardRowProps {
  /** null while the member has no XP in the period */
  rank: number | null;
  xp: number;
  member: LeaderboardMember;
  isMe: boolean;
  /** "compact" drops the headline and tightens the row, for the dashboard widget */
  density?: 'default' | 'compact';
  /** Element to render: a list item inside the board, a plain block for the pinned row. */
  as?: 'li' | 'div';
  className?: string;
}

/** One place on a leaderboard: rank, member (linking to their profile), level and the XP of the period. */
export function LeaderboardRow({ rank, xp, member, isMe, density = 'default', as: Tag = 'li', className }: LeaderboardRowProps) {
  const compact = density === 'compact';
  return (
    <Tag
      aria-current={isMe ? 'true' : undefined}
      className={cn('flex items-center gap-3', compact ? 'min-h-11 py-1' : 'min-h-14 px-3 py-2 sm:px-4', isMe && !compact && 'bg-brand-soft', className)}
    >
      <span className={cn('shrink-0 text-center font-semibold text-muted tabular-nums', compact ? 'w-6 text-sm' : 'w-8 text-sm')}>
        <span className="sr-only">Rank </span>
        {rank ?? '–'}
      </span>
      <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size={compact ? 'sm' : 'md'} decorative />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <Link to={`/u/${member.handle}`} className="truncate rounded-sm text-sm font-semibold text-fg hover:underline">
            {member.name}
          </Link>
          {isMe ? (
            <Badge tone="brand" size="sm">
              You
            </Badge>
          ) : null}
        </span>
        <span className="block truncate text-caption text-muted">
          Level {member.level}
          {!compact && member.headline ? ` · ${member.headline}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-right text-sm font-semibold tabular-nums">
        {formatNumber(xp)} <span className="font-medium text-muted">XP</span>
      </span>
    </Tag>
  );
}
