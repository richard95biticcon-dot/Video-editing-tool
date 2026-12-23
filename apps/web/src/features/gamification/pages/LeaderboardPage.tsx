import { Trophy } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LEADERBOARD_PERIODS, type Leaderboard, type LeaderboardEntry, type LeaderboardPeriod } from '@guild/shared/gamification';
import { cn } from '@/lib/cn.ts';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, SegmentedControl, Skeleton, SkeletonGroup, formatNumber, pluralize } from '@/ui';
import { useLeaderboard } from '../api.ts';
import { LeaderboardRow } from '../components/LeaderboardRow.tsx';

const LIMIT = 50;

const PERIOD_OPTIONS: ReadonlyArray<{ value: LeaderboardPeriod; label: string }> = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
];

const EMPTY_COPY: Record<LeaderboardPeriod, { title: string; description: string }> = {
  week: { title: 'Nobody is on the board yet this week', description: 'The week has just started. Complete a lesson and you will be the first.' },
  month: { title: 'Nobody is on the board yet this month', description: 'Complete a lesson and you will be the first.' },
  all: { title: 'The board is empty', description: 'XP from lessons, quizzes and community activity appears here.' },
};

const isPeriod = (value: string | null): value is LeaderboardPeriod => (LEADERBOARD_PERIODS as readonly string[]).includes(value ?? '');

const formatUtcDate = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** "Mar 8 – Mar 14" for a week or a month; periods end at midnight UTC, so the last day is the one before `endsAt`. */
function rangeLabel(board: Leaderboard): string | null {
  if (!board.startsAt || !board.endsAt) return null;
  return `${formatUtcDate(board.startsAt)} – ${formatUtcDate(new Date(Date.parse(board.endsAt) - 1).toISOString())}`;
}

const PODIUM = {
  1: { order: 'order-2', step: 'h-20 bg-gold-soft text-gold-text', ring: 'ring-gold', avatar: 'lg' },
  2: { order: 'order-1', step: 'h-14 bg-fg/8 text-muted', ring: 'ring-fg/30', avatar: 'md' },
  3: { order: 'order-3', step: 'h-10 bg-accent-soft text-accent-text', ring: 'ring-accent/50', avatar: 'md' },
} as const;

/** The top three, drawn as a podium (second, first, third) while staying an ordered list for assistive technology. */
function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol aria-label="Top three" className="mx-auto mb-6 grid max-w-lg grid-cols-3 items-end gap-2 sm:gap-4">
      {entries.map((entry) => {
        const place = PODIUM[entry.rank as 1 | 2 | 3] ?? PODIUM[3];
        return (
          <li key={entry.member.id} aria-current={entry.isMe ? 'true' : undefined} className={cn('flex min-w-0 flex-col items-center text-center', place.order)}>
            <Avatar
              name={entry.member.name}
              src={entry.member.avatarUrl}
              seed={entry.member.id}
              size={place.avatar}
              decorative
              className={cn('ring-2 ring-offset-2 ring-offset-canvas', place.ring)}
            />
            <Link to={`/u/${entry.member.handle}`} className="mt-2 block max-w-full truncate rounded-sm text-sm font-semibold hover:underline">
              {entry.member.name}
            </Link>
            {entry.isMe ? (
              <Badge tone="brand" size="sm" className="mt-0.5">
                You
              </Badge>
            ) : null}
            <span className="mt-0.5 text-caption text-muted tabular-nums">{formatNumber(entry.xp)} XP</span>
            <span className={cn('mt-2 grid w-full place-items-start justify-center rounded-t-lg pt-2 font-display text-xl font-semibold', place.step)}>
              <span className="sr-only">Rank </span>
              {entry.rank}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BoardSkeleton() {
  return (
    <SkeletonGroup label="Loading the leaderboard">
      <div className="mx-auto mb-6 grid max-w-lg grid-cols-3 items-end gap-2 sm:gap-4">
        {['h-14', 'h-20', 'h-10'].map((height) => (
          <div key={height} className="flex flex-col items-center gap-2">
            <Skeleton circle className="size-12" />
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className={cn('w-full rounded-t-lg', height)} />
          </div>
        ))}
      </div>
      <Card padding="none" className="divide-y divide-line">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="h-4 w-6" />
            <Skeleton circle className="size-10" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </Card>
    </SkeletonGroup>
  );
}

function Board({ board }: { board: Leaderboard }) {
  if (board.entries.length === 0) {
    return (
      <Card padding="none">
        <EmptyState icon={Trophy} {...EMPTY_COPY[board.period]} action={{ label: 'Find a lesson', to: '/learn' }} />
      </Card>
    );
  }

  const podium = board.entries.length >= 3 ? board.entries.slice(0, 3) : [];
  const rest = board.entries.slice(podium.length);
  const { me } = board;
  const range = rangeLabel(board);

  return (
    <>
      <p className="mb-5 text-caption text-muted">
        {range ? `${range} (UTC) · ` : ''}
        {pluralize(board.participants, 'member')} on the board
        {board.participants > board.entries.length ? ` · showing the top ${board.entries.length}` : ''}
      </p>

      {me.rank === null ? (
        <Card variant="brand" className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-subheading">You are not on this board yet</h2>
            <p className="mt-1 text-sm text-muted">Your first XP in this period puts you on it. A lesson is the quickest way.</p>
          </div>
          <Button to="/learn" size="sm">
            Find a lesson
          </Button>
        </Card>
      ) : null}

      {podium.length > 0 ? <Podium entries={podium} /> : null}

      {rest.length > 0 ? (
        <Card padding="none" className="overflow-hidden">
          <ol start={podium.length + 1} className="divide-y divide-line">
            {rest.map((entry) => (
              <LeaderboardRow key={entry.member.id} {...entry} />
            ))}
          </ol>
        </Card>
      ) : null}

      {me.rank !== null ? (
        <section aria-label="Your position" className="sticky bottom-[calc(var(--shell-bottom)+0.75rem)] z-10 mt-4">
          <Card variant="raised" padding="none" className="overflow-hidden shadow-lg">
            <LeaderboardRow as="div" rank={me.rank} xp={me.xp} member={me.member} isMe className="bg-transparent" />
            <p className="border-t border-line px-3 py-2 text-caption text-muted sm:px-4">
              {me.xpToNextRank === null
                ? 'You are in first place.'
                : `${formatNumber(me.xpToNextRank)} XP to move up one place.`}
            </p>
          </Card>
        </section>
      ) : null}
    </>
  );
}

/** /leaderboard — who earned the most XP this week, this month and overall, with the member's own place pinned. */
export default function LeaderboardPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('period');
  const period: LeaderboardPeriod = isPeriod(requested) ? requested : 'week';
  const query = useLeaderboard(period, LIMIT);

  const changePeriod = (next: LeaderboardPeriod) => {
    setParams(next === 'week' ? {} : { period: next }, { replace: true });
  };

  return (
    <>
      <PageHeader title="Leaderboard" description="Members ranked by the XP they earned from lessons, quizzes and community activity.">
        <SegmentedControl label="Period" value={period} onValueChange={changePeriod} options={PERIOD_OPTIONS} />
      </PageHeader>
      {query.isPending ? (
        <div className="max-w-3xl">
          <BoardSkeleton />
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : (
        <div className="max-w-3xl">
          <Board board={query.data} />
        </div>
      )}
    </>
  );
}
