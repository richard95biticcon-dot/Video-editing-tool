import { Trophy } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, ErrorState, Skeleton, SkeletonGroup } from '@/ui';
import { useLeaderboard } from '../api.ts';
import { LeaderboardRow } from '../components/LeaderboardRow.tsx';

const TOP = 5;

/** Slot: home dashboard. The top of this week's leaderboard, and where the member stands. */
export default function LeaderboardMini() {
  const query = useLeaderboard('week', TOP);
  const board = query.data;
  const meListed = board?.entries.some((entry) => entry.isMe) ?? false;

  return (
    <Card>
      <CardHeader
        title="Leaderboard"
        description="XP earned this week"
        action={
          <Button to="/leaderboard" variant="ghost" size="sm" className="-mr-2">
            See all
          </Button>
        }
      />
      {query.isPending ? (
        <SkeletonGroup label="Loading the leaderboard" className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton circle className="size-8" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : !board || board.entries.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={Trophy}
          title="Nobody is on the board yet this week"
          description="Complete a lesson and you will be the first."
          action={{ label: 'Find a lesson', to: '/learn', variant: 'secondary' }}
        />
      ) : (
        <>
          <ol className="flex flex-col">
            {board.entries.map((entry) => (
              <LeaderboardRow key={entry.member.id} density="compact" {...entry} />
            ))}
          </ol>
          {meListed ? null : (
            <div className="mt-2 border-t border-line pt-2">
              <LeaderboardRow as="div" density="compact" rank={board.me.rank} xp={board.me.xp} member={board.me.member} isMe />
              {board.me.rank === null ? <p className="mt-1 text-caption text-muted">Your first XP this week puts you on the board.</p> : null}
            </div>
          )}
        </>
      )}
    </Card>
  );
}
