import { BookOpenCheck, Clock, GraduationCap, Trophy, type LucideIcon } from 'lucide-react';
import { isApiError } from '@/lib/api.ts';
import { Card, CardHeader, EmptyState, ErrorState, Skeleton, SkeletonGroup, formatDuration, formatNumber } from '@/ui';
import { useLearningSync, useUserLearningStats } from '../api.ts';

function Stat({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg bg-sunken px-3 py-3 sm:px-4">
      <dt className="order-2 text-caption leading-tight text-muted">{label}</dt>
      <dd className="order-1 flex items-center gap-2 font-display text-[1.375rem] leading-none font-semibold tracking-[-0.02em] text-fg tabular-nums">
        <Icon className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
        <span className="truncate">{value}</span>
      </dd>
    </div>
  );
}

/** Slot: profile page. What a member has completed in the library: lessons, tracks and time. */
export default function UserLearningStats({ userId }: { userId: string }) {
  const query = useUserLearningStats(userId);
  useLearningSync();
  const stats = query.data;
  const missing = query.isError && isApiError(query.error, 'not_found');
  const empty = missing || (stats !== undefined && stats.lessonsCompleted === 0 && stats.tracksCompleted === 0 && stats.minutesLearned === 0);

  return (
    <Card>
      <CardHeader title="Learning" />
      {query.isPending ? (
        <SkeletonGroup label="Loading learning stats" className="grid grid-cols-3 gap-2 sm:gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-16 rounded-lg" />
          ))}
        </SkeletonGroup>
      ) : query.isError && !missing ? (
        <ErrorState size="sm" error={query.error} title="Learning stats could not load" onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : empty || !stats ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={GraduationCap}
          title="No learning activity to show yet"
          description="Completed lessons and tracks appear here."
        />
      ) : (
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
          <Stat icon={BookOpenCheck} value={formatNumber(stats.lessonsCompleted)} label={stats.lessonsCompleted === 1 ? 'Lesson completed' : 'Lessons completed'} />
          <Stat icon={Trophy} value={formatNumber(stats.tracksCompleted)} label={stats.tracksCompleted === 1 ? 'Track completed' : 'Tracks completed'} />
          <Stat icon={Clock} value={formatDuration(stats.minutesLearned)} label="Time learning" />
        </dl>
      )}
    </Card>
  );
}
