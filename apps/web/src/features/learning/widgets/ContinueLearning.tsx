import { ArrowRight, BookOpen, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { type ContinueLearning as ContinueLearningData, type LessonCard, lessonPath, trackPath } from '@guild/shared/learning';
import { Button, Card, CardHeader, EmptyState, ErrorState, ProgressBar, Skeleton, SkeletonGroup, SkeletonText, pluralize } from '@/ui';
import { useContinueLearning, useLearningSync } from '../api.ts';
import { LessonRow, LevelBadge, Minutes } from '../components.tsx';

function WeekGoal({ week }: { week: ContinueLearningData['week'] }) {
  const met = week.completed >= week.goal;
  return (
    <div className="mt-5 border-t border-line pt-4">
      <ProgressBar
        size="sm"
        tone={met ? 'success' : 'accent'}
        value={Math.min(week.completed, week.goal)}
        max={week.goal}
        label="This week"
        valueText={met ? `Goal met: ${pluralize(week.completed, 'lesson')}` : `${week.completed} of ${pluralize(week.goal, 'lesson')}`}
      />
      <p className="mt-2 text-caption text-muted">
        {met ? 'Anything more this week is a bonus.' : 'Your weekly goal.'}{' '}
        <Link to="/settings/learning" className="underline underline-offset-2 hover:text-fg">
          Change it
        </Link>
      </p>
    </div>
  );
}

function Featured({ lesson, label, cta, progress }: { lesson: LessonCard; label: string; cta: string; progress?: ContinueLearningData['currentTrack'] }) {
  return (
    <div className="rounded-xl bg-sunken p-4 sm:p-5">
      <p className="text-eyebrow text-accent-text">{label}</p>
      <p className="mt-2 text-caption text-muted">
        <Link to={trackPath(lesson.trackId)} className="font-medium underline-offset-2 hover:text-fg hover:underline">
          {lesson.trackTitle}
        </Link>{' '}
        · {lesson.moduleTitle}
      </p>
      <h4 className="mt-1 font-display text-[1.25rem] leading-snug font-semibold tracking-[-0.015em] text-balance text-fg">
        <Link to={lessonPath(lesson.id)} className="hover:text-brand-text">
          {lesson.title}
        </Link>
      </h4>
      <p className="mt-1.5 line-clamp-2 text-caption text-muted">{lesson.summary}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button to={lessonPath(lesson.id)} icon={Play}>
          {cta}
        </Button>
        <span className="flex items-center gap-3">
          <LevelBadge level={lesson.level} />
          <Minutes minutes={lesson.minutes} />
        </span>
      </div>
      {progress && progress.progress.lessons > 0 ? (
        <ProgressBar
          className="mt-4"
          size="sm"
          value={progress.progress.completed}
          max={progress.progress.lessons}
          label={`Progress in ${progress.title}`}
          hideLabel
          valueText={`${progress.progress.completed} of ${pluralize(progress.progress.lessons, 'lesson')} in this track`}
        />
      ) : null}
    </div>
  );
}

/** Slot: home dashboard. The lesson the member is in the middle of, what comes next, and their weekly goal. */
export default function ContinueLearning() {
  const query = useContinueLearning();
  useLearningSync();
  const data = query.data;
  const featured = data?.current ?? data?.upNext[0] ?? null;
  const rest = data ? (data.current ? data.upNext : data.upNext.slice(1)) : [];

  return (
    <Card>
      <CardHeader
        title={data && !data.hasStarted ? 'Start learning' : 'Continue learning'}
        action={
          <Button to="/learn" variant="link" size="sm" iconRight={ArrowRight}>
            Library
          </Button>
        }
      />
      {query.isPending ? (
        <SkeletonGroup label="Loading your lessons">
          <Skeleton className="mb-3 h-5 w-48" />
          <SkeletonText lines={3} />
          <Skeleton className="mt-4 h-10 w-36 rounded-full" />
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} title="Your lessons could not load" onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : !data || !featured ? (
        <EmptyState
          size="sm"
          headingLevel={4}
          icon={BookOpen}
          title={data?.hasStarted ? 'You are all caught up' : 'Your next lesson shows up here'}
          description={
            data?.hasStarted
              ? 'You have finished every lesson your plan opens in the tracks you started. Pick another track.'
              : 'Start any lesson and this is where you pick it back up.'
          }
          action={{ label: 'Browse the library', to: '/learn', variant: 'secondary' }}
        />
      ) : (
        <>
          <Featured
            lesson={featured}
            label={data.current ? (data.current.state === 'started' ? 'In progress' : 'Next up') : data.hasStarted ? 'Suggested next' : 'A good place to start'}
            cta={data.current?.state === 'started' ? 'Resume' : 'Start lesson'}
            progress={data.current ? data.currentTrack : null}
          />
          {rest.length > 0 ? (
            <div className="mt-4">
              <p className="px-3 text-eyebrow text-faint">{data.current ? 'After that' : 'Or try'}</p>
              <ul className="mt-1">
                {rest.slice(0, 2).map((lesson) => (
                  <li key={lesson.id}>
                    <LessonRow lesson={lesson} showTrack={!data.current} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {data.hasStarted ? <WeekGoal week={data.week} /> : null}
        </>
      )}
    </Card>
  );
}
