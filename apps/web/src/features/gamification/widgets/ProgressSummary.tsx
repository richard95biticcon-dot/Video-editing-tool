import { Flame, Target } from 'lucide-react';
import { levelProgress } from '@guild/shared/gamification';
import { useMe } from '@/lib/auth.tsx';
import { Button, Card, CardHeader, ProgressBar, Skeleton, SkeletonGroup, formatNumber, pluralize } from '@/ui';
import { useSummary } from '../api.ts';
import { LevelRing } from '../components/LevelRing.tsx';

/**
 * Slot: home dashboard. Level ring, XP to the next level, streak and weekly goal.
 * Level, XP and streak come from the member's own record, so they are on screen at once and stay live;
 * the weekly goal needs the summary and has its own loading and error states.
 */
export default function ProgressSummary() {
  const user = useMe();
  const summary = useSummary();
  const level = levelProgress(user.xp);
  const streak = summary.data?.streak.current ?? user.streak;
  const goal = summary.data?.weeklyGoal;

  return (
    <Card>
      <CardHeader
        title="Your progress"
        action={
          <Button to="/achievements" variant="ghost" size="sm" className="-mr-2">
            Achievements
          </Button>
        }
      />
      <div className="flex items-center gap-4">
        <LevelRing level={level} size={84} />
        <div className="min-w-0">
          <p className="text-subheading">{level.title}</p>
          <p className="mt-0.5 text-sm text-muted tabular-nums">{formatNumber(user.xp)} XP</p>
          <p className="mt-1 text-caption text-muted tabular-nums">
            {level.nextLevelXp === null ? 'You have reached the highest level.' : `${formatNumber(level.xpToNextLevel)} XP to level ${level.level + 1}`}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid gap-4 border-t border-line pt-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-text" aria-hidden="true">
            <Flame className="size-[1.125rem]" />
          </span>
          <div className="min-w-0">
            <dt className="text-caption text-muted">Streak</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {streak > 0 ? `${formatNumber(streak)} ${pluralize(streak, 'day')} in a row` : 'Starts with your next lesson'}
            </dd>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
            <Target className="size-[1.125rem]" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="text-caption text-muted">Weekly goal</dt>
            <dd>
              {goal ? (
                <>
                  <p className="text-sm font-semibold tabular-nums">
                    {goal.reached
                      ? `Goal reached: ${formatNumber(goal.completed)} ${pluralize(goal.completed, 'lesson')} this week`
                      : `${formatNumber(goal.completed)} of ${formatNumber(goal.goal)} lessons this week`}
                  </p>
                  <ProgressBar
                    className="mt-2"
                    label="Weekly goal"
                    hideLabel
                    size="sm"
                    tone={goal.reached ? 'success' : 'brand'}
                    value={Math.min(goal.completed, goal.goal)}
                    max={goal.goal}
                    valueText={`${goal.completed} of ${goal.goal} lessons`}
                  />
                </>
              ) : summary.isError ? (
                <p className="text-sm text-muted">
                  This week's count could not be loaded.{' '}
                  <button type="button" className="touch-target rounded-sm font-semibold text-brand-text underline underline-offset-4" onClick={() => void summary.refetch()}>
                    Try again
                  </button>
                </p>
              ) : (
                <SkeletonGroup label="Loading your weekly goal">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="mt-2.5 h-1.5 w-full" />
                </SkeletonGroup>
              )}
            </dd>
          </div>
        </div>
      </dl>
    </Card>
  );
}
