import { useMemo, useState } from 'react';
import { Award, CircleCheck, Flame, Info, Target, Zap } from 'lucide-react';
import {
  BADGE_CATEGORIES,
  XP_REASONS,
  XP_RULES,
  type BadgeList,
  type BadgeStatus,
  type GamificationSummary,
} from '@guild/shared/gamification';
import { cn } from '@/lib/cn.ts';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  LoadMore,
  PageHeader,
  ProgressBar,
  ProgressRing,
  RelativeTime,
  Section,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  formatDate,
  formatNumber,
  pluralize,
} from '@/ui';
import { useBadgeList, useSummary, useXpHistory } from '../api.ts';
import { ActivityCalendar } from '../components/ActivityCalendar.tsx';
import { BadgeDetailDialog } from '../components/BadgeDetailDialog.tsx';
import { BadgeMedal } from '../components/BadgeMedal.tsx';
import { LevelRing } from '../components/LevelRing.tsx';

type BadgeFilter = 'all' | 'earned' | 'locked';

function LevelCard({ summary }: { summary: GamificationSummary }) {
  const { level } = summary;
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle as="h2">Level</CardTitle>
      </CardHeader>
      <div className="flex items-center gap-4">
        <LevelRing level={level} size={96} />
        <div className="min-w-0">
          <p className="text-subheading">{level.title}</p>
          <p className="mt-0.5 text-sm text-muted tabular-nums">{formatNumber(level.xp)} XP in total</p>
        </div>
      </div>
      {level.nextLevelXp === null ? (
        <p className="mt-4 text-sm text-muted">You have reached the highest level.</p>
      ) : (
        <ProgressBar
          className="mt-4"
          label={`To level ${level.level + 1}`}
          tone="gold"
          value={level.xpIntoLevel}
          max={level.xpForThisLevel}
          valueText={`${formatNumber(level.xpToNextLevel)} XP to go`}
        />
      )}
    </Card>
  );
}

function StreakCard({ summary }: { summary: GamificationSummary }) {
  const { streak } = summary;
  const week = summary.calendar.days.slice(-7);
  const status = streak.activeToday
    ? 'Today is counted.'
    : streak.current > 0
      ? `A lesson today makes it ${formatNumber(streak.current + 1)}.`
      : 'A streak starts with one completed lesson.';
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle as="h2">Streak</CardTitle>
      </CardHeader>
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className={cn('grid size-16 shrink-0 place-items-center rounded-full', streak.current > 0 ? 'bg-accent-soft text-accent-text' : 'bg-sunken text-faint')}
        >
          <Flame className="size-8" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="font-display text-3xl leading-none font-semibold tabular-nums">
            {formatNumber(streak.current)} <span className="font-sans text-sm font-medium text-muted">{streak.current === 1 ? 'day' : 'days'}</span>
          </p>
          <p className="mt-1.5 text-sm text-muted">{status}</p>
        </div>
      </div>
      <ul aria-label="The last seven days" className="mt-4 flex justify-between gap-1">
        {week.map((day) => {
          const done = day.lessons > 0;
          const weekday = new Date(`${day.date}T00:00:00.000Z`).toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short' });
          return (
            <li key={day.date} className="flex flex-1 flex-col items-center gap-1 text-[0.6875rem] text-muted">
              <span
                aria-hidden="true"
                className={cn('grid size-7 place-items-center rounded-full', done ? 'bg-accent text-on-accent' : 'border border-line-strong text-transparent')}
              >
                <CircleCheck className="size-4" />
              </span>
              <span aria-hidden="true">{weekday.slice(0, 2)}</span>
              <span className="sr-only">
                {weekday}: {done ? 'lesson completed' : 'no lesson'}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-line pt-3 text-caption text-muted">
        Longest streak: {pluralize(streak.longest, 'day')}
      </p>
    </Card>
  );
}

function WeeklyGoalCard({ summary }: { summary: GamificationSummary }) {
  const goal = summary.weeklyGoal;
  const left = Math.max(0, goal.goal - goal.completed);
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle as="h2">Weekly goal</CardTitle>
      </CardHeader>
      <div className="flex items-center gap-4">
        <ProgressRing
          value={Math.min(goal.completed, goal.goal)}
          max={goal.goal}
          label={`Weekly goal: ${goal.completed} of ${goal.goal} lessons`}
          size={96}
          thickness={9}
          tone={goal.reached ? 'success' : 'brand'}
        >
          <span className="flex flex-col items-center leading-none">
            <span className="font-display text-2xl font-semibold tabular-nums">
              {formatNumber(goal.completed)}
              <span className="text-base text-muted">/{formatNumber(goal.goal)}</span>
            </span>
            <span className="mt-1 text-[0.625rem] font-semibold tracking-wide text-muted uppercase">lessons</span>
          </span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="text-subheading">{goal.reached ? 'Goal reached' : `${formatNumber(left)} to go`}</p>
          <p className="mt-0.5 text-sm text-muted">
            {goal.reached
              ? 'You hit the goal you set for this week.'
              : `${formatNumber(goal.completed)} of ${formatNumber(goal.goal)} lessons since Monday.`}
          </p>
        </div>
      </div>
      <div className="mt-auto pt-4">
        <Button to="/settings/learning" variant="secondary" size="sm" icon={Target}>
          Change your goal
        </Button>
      </div>
    </Card>
  );
}

function SummarySkeleton() {
  return (
    <SkeletonGroup label="Loading your progress" className="grid gap-5 md:grid-cols-3">
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index}>
          <Skeleton className="mb-4 h-5 w-24" />
          <div className="flex items-center gap-4">
            <Skeleton circle className="size-24" />
            <SkeletonText lines={2} className="flex-1" />
          </div>
          <Skeleton className="mt-5 h-3 w-full" />
        </Card>
      ))}
    </SkeletonGroup>
  );
}

function BadgeCard({ badge, onOpen }: { badge: BadgeStatus; onOpen: (badge: BadgeStatus) => void }) {
  const state = badge.earned
    ? `earned ${badge.earnedAt ? formatDate(badge.earnedAt) : ''}`.trim()
    : `locked, ${formatNumber(badge.progress.current)} of ${formatNumber(badge.progress.target)}`;
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={() => onOpen(badge)}
        aria-label={`${badge.name}: ${state}. Show details`}
        className={cn(
          'flex h-full w-full flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors duration-(--duration-fast)',
          badge.earned ? 'border-line bg-surface shadow-xs hover:border-line-strong' : 'border-dashed border-line bg-transparent hover:bg-fg/4',
        )}
      >
        <BadgeMedal badge={badge} earned={badge.earned} />
        <span className={cn('text-sm leading-tight font-semibold', badge.earned ? 'text-fg' : 'text-muted')}>{badge.name}</span>
        {badge.earned ? (
          <span className="text-[0.6875rem] text-muted">{badge.earnedAt ? formatDate(badge.earnedAt, 'short') : 'Earned'}</span>
        ) : (
          <span className="mt-auto w-full">
            <span className="block text-[0.6875rem] text-muted tabular-nums">
              {formatNumber(badge.progress.current)} / {formatNumber(badge.progress.target)}
            </span>
            <span aria-hidden="true" className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-fg/10">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round(badge.progress.ratio * 100)}%` }} />
            </span>
          </span>
        )}
      </button>
    </li>
  );
}

function BadgeGrid({ list }: { list: BadgeList }) {
  const [filter, setFilter] = useState<BadgeFilter>('all');
  const [open, setOpen] = useState<BadgeStatus | null>(null);
  const locked = list.total - list.earned;

  const groups = useMemo(
    () =>
      BADGE_CATEGORIES.map((category) => ({
        category,
        badges: list.badges.filter((badge) => badge.category === category.id && (filter === 'all' || (filter === 'earned') === badge.earned)),
      })).filter((group) => group.badges.length > 0),
    [list.badges, filter],
  );

  return (
    <>
      <SegmentedControl
        label="Show badges"
        size="sm"
        className="mb-5"
        value={filter}
        onValueChange={setFilter}
        options={[
          { value: 'all', label: `All ${list.total}` },
          { value: 'earned', label: `Earned ${list.earned}` },
          { value: 'locked', label: `Locked ${locked}` },
        ]}
      />
      {groups.length === 0 ? (
        <Card padding="none">
          {filter === 'earned' ? (
            <EmptyState
              size="sm"
              headingLevel={3}
              icon={Award}
              title="No badges yet"
              description="Your first completed lesson earns the first one."
              action={{ label: 'Find a lesson', to: '/learn', variant: 'secondary' }}
            />
          ) : (
            <EmptyState size="sm" headingLevel={3} icon={Award} title="Every badge earned" description="There is nothing left to unlock. That is a rare sight." />
          )}
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map(({ category, badges }) => (
            <div key={category.id}>
              <h3 className="text-subheading">{category.title}</h3>
              <p className="mt-0.5 mb-3 text-caption text-muted">{category.description}</p>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {badges.map((badge) => (
                  <BadgeCard key={badge.id} badge={badge} onOpen={setOpen} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <BadgeDetailDialog badge={open} onClose={() => setOpen(null)} />
    </>
  );
}

function BadgesSection() {
  const query = useBadgeList();
  return (
    <Section title="Badges" description={query.data ? `${query.data.earned} of ${query.data.total} earned` : 'Milestones along the way.'}>
      {query.isPending ? (
        <SkeletonGroup label="Loading badges" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-32 rounded-xl" />
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <Card padding="none">
          <ErrorState size="sm" error={query.error} title="Badges could not load" onRetry={() => void query.refetch()} retrying={query.isRefetching} />
        </Card>
      ) : (
        <BadgeGrid list={query.data} />
      )}
    </Section>
  );
}

function XpHistorySection() {
  const query = useXpHistory();
  const entries = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Section title="Recent XP" description="Where your XP came from, newest first.">
      {query.isPending ? (
        <Card>
          <SkeletonGroup label="Loading your XP history">
            <SkeletonText lines={5} />
          </SkeletonGroup>
        </Card>
      ) : query.isError ? (
        <Card padding="none">
          <ErrorState size="sm" error={query.error} title="Your XP history could not load" onRetry={() => void query.refetch()} retrying={query.isRefetching} />
        </Card>
      ) : entries.length === 0 ? (
        <Card padding="none">
          <EmptyState
            size="sm"
            headingLevel={3}
            icon={Zap}
            title="No XP yet"
            description="Complete a lesson or pass a quiz and it shows up here."
            action={{ label: 'Find a lesson', to: '/learn', variant: 'secondary' }}
          />
        </Card>
      ) : (
        <>
          <Card padding="none">
            <ul className="divide-y divide-line">
              {entries.map((entry) => (
                <li key={entry.id} className="flex min-h-12 items-center gap-3 px-4 py-2.5 sm:px-5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold-soft text-gold-text" aria-hidden="true">
                    <Zap className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{entry.label}</span>
                    <RelativeTime date={entry.createdAt} className="text-caption text-muted" />
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">+{formatNumber(entry.amount)} XP</span>
                </li>
              ))}
            </ul>
          </Card>
          <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Show older XP" />
        </>
      )}
    </Section>
  );
}

/** The rules, in the open: what earns XP, where the daily caps are and how days are counted. */
function HowXpWorksDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="How XP works"
      footer={
        <Button variant="secondary" onClick={onClose} data-autofocus="">
          Got it
        </Button>
      }
    >
      <table className="w-full text-sm">
        <caption className="sr-only">What earns XP</caption>
        <thead>
          <tr className="text-left text-caption text-muted">
            <th scope="col" className="pb-2 font-medium">
              For
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              XP
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {XP_REASONS.map((reason) => {
            const rule = XP_RULES[reason];
            return (
              <tr key={reason}>
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  {rule.label}
                  {rule.dailyCap !== null ? <span className="block text-caption font-normal text-muted">Counts up to {rule.dailyCap} times a day</span> : null}
                </th>
                <td className="py-2 text-right font-semibold tabular-nums">+{rule.amount}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="mt-4 flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
        <li>Lessons and quizzes earn XP the first time you complete them. Revisiting a lesson still counts for your streak and weekly goal.</li>
        <li>A streak grows by one for every day with a completed lesson, and starts again after a day without one.</li>
        <li>Days, weeks (Monday to Sunday) and months follow UTC for every member, so the leaderboard is the same for everyone.</li>
      </ul>
    </Dialog>
  );
}

/** /achievements — the member's level and XP, streak, weekly goal, activity calendar, badges and XP history. */
export default function AchievementsPage() {
  const summary = useSummary();
  const [rulesOpen, setRulesOpen] = useState(false);

  return (
    <>
      <PageHeader
        title="Achievements"
        description="Your level, streak, weekly goal and every badge you can earn."
        actions={
          <Button variant="secondary" size="sm" icon={Info} onClick={() => setRulesOpen(true)}>
            How XP works
          </Button>
        }
      />

      {summary.isPending ? (
        <SummarySkeleton />
      ) : summary.isError ? (
        <Card padding="none">
          <ErrorState error={summary.error} title="Your progress could not load" onRetry={() => void summary.refetch()} retrying={summary.isRefetching} />
        </Card>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-3">
            <LevelCard summary={summary.data} />
            <StreakCard summary={summary.data} />
            <WeeklyGoalCard summary={summary.data} />
          </div>
          <Section title="Activity" description="Lessons completed per day over the last twelve weeks. Days follow UTC.">
            <Card>
              <ActivityCalendar calendar={summary.data.calendar} />
            </Card>
          </Section>
        </>
      )}

      <BadgesSection />
      <XpHistorySection />
      <HowXpWorksDialog open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}
