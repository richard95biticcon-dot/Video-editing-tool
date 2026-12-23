import type { ReactNode } from 'react';
import { CheckCircle2, Circle, CircleDot, Clock, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { planFor } from '@guild/shared';
import { LESSON_LEVEL_LABELS, type LessonCard, type LessonLevel, type LessonState, type LessonSummary, lessonPath } from '@guild/shared/learning';
import { cn } from '@/lib/cn.ts';
import { Badge, type Tone, formatDuration } from '@/ui';

/** Small pieces shared by the learning screens and widgets. */

const LEVEL_TONES: Record<LessonLevel, Tone> = { beginner: 'success', intermediate: 'info', advanced: 'accent' };

export function LevelBadge({ level, className }: { level: LessonLevel; className?: string }) {
  return (
    <Badge tone={LEVEL_TONES[level]} size="sm" className={className}>
      {LESSON_LEVEL_LABELS[level]}
    </Badge>
  );
}

/** A lock with the plan that opens a lesson or a module ("Pro"); "Locked" when the plan is not known. */
export function PlanLockBadge({ tier, className }: { tier?: LessonSummary['requiredTier']; className?: string }) {
  return (
    <Badge tone="gold" size="sm" icon={Lock} className={className}>
      {tier ? planFor(tier).name : 'Locked'}
    </Badge>
  );
}

const STATE_LABELS: Record<LessonState, string> = {
  completed: 'Completed',
  started: 'In progress',
  available: 'Not started',
  locked: 'Locked',
};

/** The state of a lesson as an icon with a text alternative. A locked lesson shows the lock even when it was completed before. */
export function LessonStateIcon({ state, locked, className }: { state: LessonState; locked: boolean; className?: string }) {
  const shown: LessonState = locked && state !== 'completed' ? 'locked' : state;
  const Icon = shown === 'completed' ? CheckCircle2 : shown === 'started' ? CircleDot : shown === 'locked' ? Lock : Circle;
  return (
    <span className={cn('inline-grid size-6 shrink-0 place-items-center', className)}>
      <Icon
        aria-hidden="true"
        className={cn(
          'size-5',
          shown === 'completed' && 'text-success',
          shown === 'started' && 'text-brand-text',
          shown === 'available' && 'text-faint',
          shown === 'locked' && 'size-4 text-gold-text',
        )}
      />
      <span className="sr-only">{STATE_LABELS[shown]}</span>
    </span>
  );
}

export function Minutes({ minutes, className }: { minutes: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 text-caption whitespace-nowrap text-muted', className)}>
      <Clock className="size-3.5" aria-hidden="true" />
      {formatDuration(minutes)}
    </span>
  );
}

function isCard(lesson: LessonSummary | LessonCard): lesson is LessonCard {
  return 'trackTitle' in lesson;
}

export interface LessonRowProps {
  lesson: LessonSummary | LessonCard;
  /** Show the summary under the title. */
  showSummary?: boolean;
  /** Show "Track · Module" above the title (needs a LessonCard). */
  showTrack?: boolean;
  /** Replaces the default trailing meta (level and minutes). */
  trailing?: ReactNode;
  className?: string;
}

/** One lesson as a full-width link: state, title, level and reading time. Used in tracks, saved lists and dashboards. */
export function LessonRow({ lesson, showSummary = false, showTrack = false, trailing, className }: LessonRowProps) {
  return (
    <Link
      to={lessonPath(lesson.id)}
      className={cn(
        'group flex min-h-14 items-start gap-3 rounded-lg px-3 py-3 transition-colors duration-(--duration-fast) hover:bg-fg/5 focus-visible:outline-offset-[-2px]',
        className,
      )}
    >
      <LessonStateIcon state={lesson.state} locked={lesson.locked} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        {showTrack && isCard(lesson) ? (
          <span className="mb-0.5 block truncate text-caption text-muted">
            {lesson.trackTitle} · {lesson.moduleTitle}
          </span>
        ) : null}
        <span className={cn('block text-[0.9375rem] leading-snug font-semibold text-fg group-hover:text-brand-text', lesson.state === 'completed' && 'font-medium')}>
          {lesson.title}
        </span>
        {showSummary ? <span className="mt-1 line-clamp-2 block text-caption text-muted">{lesson.summary}</span> : null}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 sm:hidden">
          {trailing ?? (
            <>
              <LevelBadge level={lesson.level} />
              <Minutes minutes={lesson.minutes} />
            </>
          )}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-3 pt-0.5 sm:flex">
        {trailing ?? (
          <>
            <LevelBadge level={lesson.level} />
            <Minutes minutes={lesson.minutes} className="w-16 justify-end" />
          </>
        )}
      </span>
    </Link>
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The words of a search query worth highlighting. */
export function queryTerms(query: string): string[] {
  return [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
}

/**
 * Text with the words of the search query marked. A word is marked when it starts with a query term, whole:
 * the index matches "headlines" for "headline", and half a highlighted word reads like a typo.
 */
export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>;
  // Group 1 is whatever precedes the word (so no lookbehind is needed), group 2 the word to mark.
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])((?:${terms.map(escapeRegExp).join('|')})[\\p{L}\\p{N}]*)`, 'giu');
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index + (match[1]?.length ?? 0);
    const word = match[2] ?? '';
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark key={start} className="rounded-xs bg-accent-soft text-inherit">
        {word}
      </mark>,
    );
    cursor = start + word.length;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}
