import { useState } from 'react';
import { ArrowRight, Check, ChevronDown, Play, Route, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { type LearningPath, type LearningPathStep, lessonPath, trackPath } from '@guild/shared/learning';
import { cn } from '@/lib/cn.ts';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton, SkeletonGroup, SkeletonText, formatDuration, pluralize } from '@/ui';
import { useLearningSync, usePaths } from '../api.ts';
import { LevelBadge, Minutes, PlanLockBadge } from '../components.tsx';

function moduleLabel(step: LearningPathStep): string {
  const numbers = step.modules.map((module) => module.number);
  const consecutive = numbers.every((number, index) => index === 0 || number === (numbers[index - 1] ?? 0) + 1);
  if (numbers.length === 1) return `Module ${numbers[0]}`;
  if (consecutive) return `Modules ${numbers[0]} to ${numbers.at(-1)}`;
  return `Modules ${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)}`;
}

function StepItem({ step, index, isNext }: { step: LearningPathStep; index: number; isNext: boolean }) {
  const done = step.completed === step.lessons;
  const firstModule = step.modules[0]?.number ?? 1;
  return (
    <li className="group relative flex gap-3.5 pb-6 last:pb-0">
      {/* The line that joins the steps into a route. */}
      <span aria-hidden="true" className="absolute top-9 bottom-0 left-[1.0625rem] w-px bg-line group-last:hidden" />
      <span
        aria-hidden="true"
        className={cn(
          'relative grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums',
          done ? 'bg-success-soft text-success-text' : isNext ? 'bg-brand text-on-brand' : 'bg-sunken text-muted',
        )}
      >
        {done ? <Check className="size-[1.125rem]" /> : index + 1}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link to={`${trackPath(step.trackId)}#module-${firstModule}`} className="text-subheading text-fg underline-offset-4 hover:text-brand-text hover:underline">
            {step.trackTitle}
          </Link>
          {step.locked ? <PlanLockBadge /> : null}
          {done ? <span className="sr-only">(done)</span> : null}
        </p>
        <p className="mt-0.5 text-caption text-muted">
          {moduleLabel(step)}: {step.modules.map((module) => module.title).join(' · ')}
        </p>
        <p className="mt-1.5 text-body text-fg">{step.why}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
          <span>
            {step.completed} of {pluralize(step.lessons, 'lesson')} done
          </span>
          <Minutes minutes={step.minutes} />
          {isNext && step.nextLesson ? (
            <Link to={lessonPath(step.nextLesson.id)} className="font-semibold text-brand-text underline underline-offset-2">
              {step.completed > 0 ? 'Continue here' : 'Start here'}
            </Link>
          ) : null}
        </p>
      </div>
    </li>
  );
}

function PathCard({ path, open, onToggle }: { path: LearningPath; open: boolean; onToggle: () => void }) {
  const done = path.completed === path.lessons;
  const touched = path.completed > 0;
  const nextStep = path.steps.findIndex((step) => step.completed < step.lessons);
  const stepsId = `path-${path.id}-steps`;

  return (
    <Card as="article" id={`path-${path.id}`} aria-labelledby={`path-${path.id}-title`} padding="none" className="scroll-mt-24 overflow-hidden">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <LevelBadge level={path.level} />
          {done ? (
            <Badge tone="success" size="sm" icon={Check}>
              Completed
            </Badge>
          ) : null}
        </div>
        <h2 id={`path-${path.id}-title`} className="mt-3 text-heading text-fg">
          {path.title}
        </h2>
        <p className="mt-1 text-subheading font-medium text-muted">{path.tagline}</p>
        <p className="mt-3 max-w-[68ch] text-body text-fg">{path.description}</p>
        <p className="mt-3 flex items-start gap-2 text-caption text-muted">
          <Users className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>For: {path.audience}</span>
        </p>

        <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1 basis-56">
            <ProgressBar
              size="sm"
              tone={done ? 'success' : 'brand'}
              value={path.completed}
              max={Math.max(path.lessons, 1)}
              label={`Progress on ${path.title}`}
              hideLabel
              valueText={`${path.completed} of ${pluralize(path.lessons, 'lesson')}`}
            />
            <p className="mt-2 text-caption text-muted">
              {pluralize(path.steps.length, 'step')} · {pluralize(path.lessons, 'lesson')} · {formatDuration(path.minutes)}
            </p>
          </div>
          {path.nextLesson ? (
            <Button to={lessonPath(path.nextLesson.id)} icon={touched ? undefined : Play} iconRight={touched ? ArrowRight : undefined}>
              {touched ? 'Continue path' : 'Start path'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="border-t border-line">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={stepsId}
          onClick={onToggle}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-5 text-left text-sm font-semibold text-fg hover:bg-fg/3 focus-visible:outline-offset-[-2px] sm:px-6"
        >
          {open ? 'Hide the route' : `See the route: ${pluralize(path.steps.length, 'step')}`}
          <ChevronDown className={cn('size-4 text-muted transition-transform duration-(--duration-base)', open && 'rotate-180')} aria-hidden="true" />
        </button>
        <div id={stepsId} hidden={!open} className="px-5 pt-2 pb-6 sm:px-6">
          <ol>
            {path.steps.map((step, index) => (
              <StepItem key={`${step.trackId}-${step.modules.map((module) => module.number).join('-')}`} step={step} index={index} isNext={index === nextStep} />
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}

/** /learn/paths — curated routes across tracks, each for one goal. */
export default function PathsPage() {
  const paths = usePaths();
  useLearningSync();
  const [params] = useSearchParams();
  const requested = params.get('path');
  // A path that is under way opens by itself; so does one linked to with ?path=.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isOpen = (path: LearningPath): boolean => toggled[path.id] ?? (path.id === requested || (path.completed > 0 && path.completed < path.lessons));

  return (
    <>
      <PageHeader
        back={{ to: '/learn', label: 'Library' }}
        title="Learning paths"
        description="A track goes deep on one subject. A path crosses tracks to reach one goal: follow the modules in order, or use it as a map."
      />
      {paths.isPending ? (
        <SkeletonGroup label="Loading learning paths" className="grid gap-5">
          {Array.from({ length: 3 }, (_, index) => (
            <Card key={index}>
              <Skeleton className="mb-3 h-6 w-56" />
              <SkeletonText lines={3} />
              <Skeleton className="mt-5 h-2 w-full" />
            </Card>
          ))}
        </SkeletonGroup>
      ) : paths.isError ? (
        <ErrorState error={paths.error} onRetry={() => void paths.refetch()} retrying={paths.isFetching} />
      ) : paths.data.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={Route}
            title="Paths open as the library fills"
            description="A path appears here once the lessons it runs through are published."
            action={{ label: 'Browse the library', to: '/learn', variant: 'secondary' }}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:gap-6">
          {paths.data.map((path) => (
            <PathCard key={path.id} path={path} open={isOpen(path)} onToggle={() => setToggled((current) => ({ ...current, [path.id]: !isOpen(path) }))} />
          ))}
        </div>
      )}
    </>
  );
}
