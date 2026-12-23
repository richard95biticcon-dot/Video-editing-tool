import { Suspense, type ReactNode } from 'react';
import CoachPrompt from '@/features/ai/widgets/CoachPrompt.tsx';
import LatestPosts from '@/features/community/widgets/LatestPosts.tsx';
import LeaderboardMini from '@/features/gamification/widgets/LeaderboardMini.tsx';
import ProgressSummary from '@/features/gamification/widgets/ProgressSummary.tsx';
import ContinueLearning from '@/features/learning/widgets/ContinueLearning.tsx';
import UpcomingEvents from '@/features/messaging/widgets/UpcomingEvents.tsx';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { Card, ErrorState, Skeleton, SkeletonGroup, SkeletonText } from '@/ui';
import { ErrorBoundary } from '../ErrorBoundary.tsx';

function greetingFor(hour: number): string {
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function WidgetSkeleton() {
  return (
    <Card>
      <SkeletonGroup label="Loading">
        <Skeleton className="mb-4 h-5 w-40" />
        <SkeletonText lines={3} />
      </SkeletonGroup>
    </Card>
  );
}

/** One dashboard tile: a widget owned by a feature team, isolated so a failure never takes the page down. */
function WidgetSlot({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('min-w-0', className)}>
      <ErrorBoundary
        fallback={(_error, reset) => (
          <Card padding="none">
            <ErrorState size="sm" title={`${label} could not load`} description="The rest of your dashboard is fine." onRetry={reset} />
          </Card>
        )}
      >
        <Suspense fallback={<WidgetSkeleton />}>{children}</Suspense>
      </ErrorBoundary>
    </div>
  );
}

/**
 * /home — the member's dashboard, composed from slot widgets that the feature teams own.
 * Phones read top to bottom in priority order; large screens split into a main column and a rail.
 */
export default function HomePage() {
  const user = useMe();
  const now = new Date();
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const today = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <>
      <header className="mb-6 sm:mb-8">
        <p className="text-eyebrow text-accent-text">{today}</p>
        <h1 className="mt-2 text-title">
          {greetingFor(now.getHours())}, <span className="mark-ember">{firstName}</span>.
        </h1>
        <p className="mt-2 text-body text-muted">
          {user.streak > 1 ? `You are on a ${user.streak}-day streak. Keep it alive with one lesson today.` : 'One lesson a day compounds. Here is where to pick things up.'}
        </p>
      </header>

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-3 lg:items-start lg:gap-6">
        <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-6">
          <WidgetSlot label="Continue learning" className="order-1">
            <ContinueLearning />
          </WidgetSlot>
          <WidgetSlot label="Latest posts" className="order-4">
            <LatestPosts />
          </WidgetSlot>
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <WidgetSlot label="Your progress" className="order-2">
            <ProgressSummary />
          </WidgetSlot>
          <WidgetSlot label="The coach" className="order-3">
            <CoachPrompt />
          </WidgetSlot>
          <WidgetSlot label="Upcoming events" className="order-5">
            <UpcomingEvents />
          </WidgetSlot>
          <WidgetSlot label="The leaderboard" className="order-6">
            <LeaderboardMini />
          </WidgetSlot>
        </div>
      </div>
    </>
  );
}
