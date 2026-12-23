import { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronsDownUp, ChevronsUpDown, Compass, Hourglass, Play, RotateCcw, Star, Target } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { BRAND, planFor } from '@guild/shared';
import { LESSON_LEVELS, LESSON_LEVEL_LABELS, type LessonLevel, type TrackDetail, type TrackModule, lessonPath } from '@guild/shared/learning';
import { useAccess } from '@/lib/auth.tsx';
import { isApiError } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  ProgressBar,
  ProgressRing,
  Section,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  UpgradePrompt,
  formatDuration,
  pluralize,
} from '@/ui';
import { useLearningSync, useTrack } from '../api.ts';
import { LessonRow, PlanLockBadge } from '../components.tsx';

type LevelFilter = LessonLevel | 'all';
const LEVEL_OPTIONS: { value: LevelFilter; label: string }[] = [
  { value: 'all', label: 'All levels' },
  ...LESSON_LEVELS.map((level) => ({ value: level, label: LESSON_LEVEL_LABELS[level] })),
];
const isLevel = (value: string | null): value is LessonLevel => LESSON_LEVELS.some((level) => level === value);

function TrackSkeleton() {
  return (
    <>
      <PageHeader
        back={{ to: '/learn', label: 'Library' }}
        title={
          <>
            <span className="sr-only">Loading the track</span>
            <Skeleton className="h-9 w-64 max-w-full" />
          </>
        }
      />
      <SkeletonGroup label="Loading the track">
        <SkeletonText lines={3} className="max-w-xl" />
        <div className="mt-8 grid gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      </SkeletonGroup>
    </>
  );
}

interface ModulePanelProps {
  module: TrackModule;
  open: boolean;
  onToggle: () => void;
  level: LevelFilter;
  /** The lesson the track resumes at. */
  nextLessonId: string | null;
}

/** One module of the accordion: a button that names the module and its progress, and the lessons it reveals. */
function ModulePanel({ module, open, onToggle, level, nextLessonId }: ModulePanelProps) {
  const lessons = level === 'all' ? module.lessons : module.lessons.filter((lesson) => lesson.level === level);
  const done = module.lessons.length > 0 && module.completed === module.lessons.length;
  const headingId = `module-${module.number}-heading`;
  const panelId = `module-${module.number}-lessons`;

  return (
    <li id={`module-${module.number}`} className="scroll-mt-24 overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
      <h3 id={headingId}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--duration-fast) hover:bg-fg/3 focus-visible:outline-offset-[-2px] sm:px-5"
        >
          <span
            aria-hidden="true"
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums',
              done ? 'bg-success-soft text-success-text' : 'bg-sunken text-muted',
            )}
          >
            {done ? <Check className="size-[1.125rem]" /> : module.number}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-eyebrow text-faint">Module {module.number}</span>
            <span className="mt-0.5 block text-subheading text-fg">{module.title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
              <span>
                {module.lessons.length === 0
                  ? 'Being written'
                  : `${module.completed} of ${pluralize(module.lessons.length, 'lesson')} done`}
              </span>
              {module.minutes > 0 ? <span>{formatDuration(module.minutes)}</span> : null}
              {module.locked ? <PlanLockBadge tier={module.requiredTier} /> : module.number === 1 ? <Badge tone="success" size="sm">Free</Badge> : null}
            </span>
          </span>
          <ChevronDown aria-hidden="true" className={cn('size-5 shrink-0 text-muted transition-transform duration-(--duration-base)', open && 'rotate-180')} />
        </button>
      </h3>
      <div id={panelId} role="region" aria-labelledby={headingId} hidden={!open} className="border-t border-line px-2 pt-3 pb-2 sm:px-3">
        {module.description ? <p className="px-3 pb-2 text-body text-muted">{module.description}</p> : null}
        {lessons.length > 0 ? (
          <ol className="grid">
            {lessons.map((lesson) => (
              <li key={lesson.id} className="relative">
                <LessonRow lesson={lesson} className={cn(lesson.id === nextLessonId && 'bg-brand-soft/60')} />
              </li>
            ))}
          </ol>
        ) : module.lessons.length > 0 ? (
          <p className="px-3 py-2 text-caption text-muted">No {level === 'all' ? '' : `${LESSON_LEVEL_LABELS[level].toLowerCase()} `}lessons in this module.</p>
        ) : null}
        {level === 'all' && module.upcoming.length > 0 ? (
          <ul className="mt-1 grid" aria-label="Lessons being written">
            {module.upcoming.map((title) => (
              <li key={title} className="flex min-h-12 items-center gap-3 px-3 py-2 text-[0.9375rem] text-faint">
                <span className="inline-grid size-6 shrink-0 place-items-center">
                  <Hourglass className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">{title}</span>
                <span className="shrink-0 text-caption">Coming soon</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

function TrackView({ track }: { track: TrackDetail }) {
  const { hasTier } = useAccess();
  const [params, setParams] = useSearchParams();
  const levelParam = params.get('level');
  const level: LevelFilter = isLevel(levelParam) ? levelParam : 'all';

  // Open where the member resumes, and the module a link points at (#module-3 from a lesson or a learning path).
  const { hash } = useLocation();
  const linkedModule = Number(/^#module-(\d+)$/.exec(hash)?.[1] ?? Number.NaN);
  const resumeModule = track.nextLesson?.module ?? track.modules[0]?.number ?? 1;
  const [openModules, setOpenModules] = useState<ReadonlySet<number>>(() => new Set(Number.isNaN(linkedModule) ? [resumeModule] : [resumeModule, linkedModule]));
  useEffect(() => {
    if (Number.isNaN(linkedModule)) return;
    setOpenModules((current) => (current.has(linkedModule) ? current : new Set([...current, linkedModule])));
    const frame = requestAnimationFrame(() => document.getElementById(`module-${linkedModule}`)?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [linkedModule]);
  const allNumbers = track.modules.map((module) => module.number);
  const allOpen = allNumbers.every((number) => openModules.has(number));
  const toggle = (number: number) =>
    setOpenModules((current) => {
      const next = new Set(current);
      if (next.has(number)) next.delete(number);
      else next.add(number);
      return next;
    });

  const { progress } = track;
  const done = progress.lessons > 0 && progress.completed === progress.lessons;
  const touched = progress.completed > 0 || progress.started > 0;
  const lockedModule = track.modules.find((module) => module.locked && module.lessons.length > 0);
  const visibleModules = level === 'all' ? track.modules : track.modules.filter((module) => module.lessons.some((lesson) => lesson.level === level));
  const firstLesson = track.modules.flatMap((module) => module.lessons)[0];

  const setLevel = (value: LevelFilter) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === 'all') next.delete('level');
        else next.set('level', value);
        return next;
      },
      { replace: true },
    );
  };

  return (
    <>
      <PageHeader
        back={{ to: '/learn', label: 'Library' }}
        eyebrow={track.category.title}
        title={track.title}
        description={track.tagline}
        actions={
          track.nextLesson ? (
            <Button to={lessonPath(track.nextLesson.id)} size="lg" icon={Play}>
              {touched ? 'Continue' : 'Start track'}
            </Button>
          ) : done && firstLesson ? (
            <Button to={lessonPath(firstLesson.id)} variant="secondary" icon={RotateCcw}>
              Review from the start
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        <Card className="lg:col-span-2" as="section" aria-label="About this track">
          {track.overview ? <p className="max-w-[68ch] text-[1.0625rem] leading-relaxed text-fg">{track.overview}</p> : <p className="text-body text-muted">{track.scope}</p>}
          {track.outcomes.length > 0 ? (
            <>
              <h2 className="mt-6 flex items-center gap-2 text-subheading text-fg">
                <Target className="size-4 text-accent-text" aria-hidden="true" />
                What you will be able to do
              </h2>
              <ul className="mt-3 grid gap-2.5">
                {track.outcomes.map((outcome) => (
                  <li key={outcome} className="flex items-start gap-2.5 text-body text-fg">
                    <Check className="mt-1 size-4 shrink-0 text-success-text" aria-hidden="true" />
                    {outcome}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>

        <div className="flex flex-col gap-5">
          <Card as="section" aria-label="Your progress" className="flex items-center gap-4">
            <ProgressRing value={progress.completed} max={Math.max(progress.lessons, 1)} label={`Progress in ${track.title}`} tone={done ? 'success' : 'brand'} size={76} />
            <div className="min-w-0">
              <p className="text-subheading text-fg">
                {done ? 'Track complete' : touched ? `${progress.completed} of ${progress.lessons} ${progress.lessons === 1 ? 'lesson' : 'lessons'} done` : 'Not started yet'}
              </p>
              <p className="mt-1 text-caption text-muted">
                {pluralize(track.lessons, 'lesson')} · {formatDuration(track.minutes)}
                {progress.started > 0 ? ` · ${progress.started} in progress` : ''}
              </p>
              {track.interest ? (
                <Badge tone="brand" size="sm" icon={Star} className="mt-2">
                  Your interest
                </Badge>
              ) : null}
            </div>
          </Card>

          {track.thinkers.length > 0 ? (
            <Card as="section" aria-labelledby="track-thinkers" variant="sunken">
              <h2 id="track-thinkers" className="text-eyebrow text-accent-text">
                Builds on the work of
              </h2>
              <ul className="mt-3 grid gap-1.5 text-[0.9375rem] text-fg">
                {track.thinkers.map((thinker) => (
                  <li key={thinker}>{thinker}</li>
                ))}
              </ul>
              <p className="mt-4 text-caption text-muted">
                {BRAND.independenceNotice}{' '}
                <Link to="/sources" className="underline underline-offset-2 hover:text-fg">
                  Sources
                </Link>
              </p>
            </Card>
          ) : null}
        </div>
      </div>

      {track.nextLesson ? (
        <Card variant="brand" className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 lg:mt-6" as="section" aria-label="Next lesson">
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-eyebrow text-brand-text">{touched ? 'Next up' : 'Start here'}</p>
            <p className="mt-1.5 text-subheading text-fg">{track.nextLesson.title}</p>
            <p className="mt-1 line-clamp-2 text-caption text-muted">{track.nextLesson.summary}</p>
          </div>
          <Button to={lessonPath(track.nextLesson.id)} iconRight={ArrowRight}>
            {track.nextLesson.state === 'started' ? 'Resume lesson' : 'Open lesson'}
          </Button>
        </Card>
      ) : null}

      <Section
        title="Curriculum"
        description={`${pluralize(track.modules.length, 'module')}. Open a module to see its lessons.`}
        action={
          <Button
            variant="ghost"
            size="sm"
            icon={allOpen ? ChevronsDownUp : ChevronsUpDown}
            onClick={() => setOpenModules(allOpen ? new Set() : new Set(allNumbers))}
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </Button>
        }
      >
        {track.lessons === 0 ? (
          <Card padding="none">
            <EmptyState
              icon={Hourglass}
              title="This track is being written"
              description="Its lessons will appear here as soon as they are published."
              action={{ label: 'Browse the library', to: '/learn', variant: 'secondary' }}
            />
          </Card>
        ) : (
          <>
            <div className="scrollbar-none -mx-(--page-gutter) mb-4 overflow-x-auto px-(--page-gutter) sm:mx-0 sm:px-0">
              <SegmentedControl label="Filter lessons by level" size="sm" value={level} onValueChange={setLevel} options={LEVEL_OPTIONS} />
            </div>
            {visibleModules.length === 0 ? (
              <Card padding="sm" className="text-body text-muted">
                This track has no {level === 'all' ? '' : LESSON_LEVEL_LABELS[level].toLowerCase()} lessons.{' '}
                <button type="button" className="font-semibold text-brand-text underline underline-offset-2" onClick={() => setLevel('all')}>
                  Show all levels
                </button>
              </Card>
            ) : (
              <ol className="grid grid-cols-1 gap-3">
                {visibleModules.map((module) => (
                  <ModulePanel
                    key={module.number}
                    module={module}
                    // With a level filter the matching lessons are the point: show them without another click.
                    open={level !== 'all' || openModules.has(module.number)}
                    onToggle={() => toggle(module.number)}
                    level={level}
                    nextLessonId={track.nextLesson?.id ?? null}
                  />
                ))}
              </ol>
            )}
          </>
        )}
      </Section>

      {lockedModule && !hasTier(lockedModule.requiredTier) ? (
        <UpgradePrompt
          compact
          tier={lockedModule.requiredTier}
          feature={`Modules ${lockedModule.number} to ${track.modules.at(-1)?.number ?? lockedModule.number}`}
          className="mt-6"
        />
      ) : null}
      {lockedModule && !hasTier(lockedModule.requiredTier) ? (
        <p className="mt-3 text-caption text-muted">
          Module 1 is free on every track. {planFor(lockedModule.requiredTier).name} opens the rest of this one and every other track.
        </p>
      ) : null}
    </>
  );
}

/** /learn/:trackId — one track: what it teaches, who it builds on, and its eight modules of lessons. */
export default function TrackPage() {
  const { trackId } = useParams();
  const track = useTrack(trackId);
  useLearningSync();
  useDocumentTitle(track.data?.title ?? (track.isError ? 'Track' : undefined));

  if (track.isPending) return <TrackSkeleton />;
  if (track.isError) {
    if (isApiError(track.error, 'not_found')) {
      return (
        <EmptyState
          headingLevel={1}
          icon={Compass}
          title="Track not found"
          description="This track does not exist, or it was renamed."
          action={{ label: 'Browse the library', to: '/learn' }}
        />
      );
    }
    return (
      <>
        <PageHeader back={{ to: '/learn', label: 'Library' }} title="Track" />
        <ErrorState error={track.error} onRetry={() => void track.refetch()} retrying={track.isFetching} />
      </>
    );
  }
  // Keyed by track so the accordion state starts fresh when the member moves to another track.
  return <TrackView key={track.data.id} track={track.data} />;
}
