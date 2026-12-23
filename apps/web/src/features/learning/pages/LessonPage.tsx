import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronRight,
  CircleCheck,
  Compass,
  Keyboard,
  ListChecks,
  NotebookPen,
} from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { BRAND, planFor } from '@guild/shared';
import { type CompleteLessonResult, type LessonDetail, type LessonSummary, lessonIdOf, lessonPath, quizPassMark, trackPath } from '@guild/shared/learning';
import { SlotBoundary } from '@/app/shell/SlotBoundary.tsx';
import LessonCoach from '@/features/ai/LessonCoach.tsx';
import LessonDiscussion from '@/features/community/LessonDiscussion.tsx';
import { errorMessage, isApiError } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Kbd,
  PageHeader,
  RelativeTime,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  UpgradePrompt,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { useCompleteLesson, useLearningSync, useLesson, useSetBookmark, useStartLesson } from '../api.ts';
import { LevelBadge, Minutes, PlanLockBadge } from '../components.tsx';
import { useShortcuts } from '../hooks.ts';
import { LessonBody, LessonOutline, type OutlineItem } from '../lesson/LessonBody.tsx';
import { LessonNoteEditor } from '../lesson/LessonNoteEditor.tsx';
import { LessonQuiz } from '../lesson/LessonQuiz.tsx';
import { ReadingProgressBar, useReadingProgress } from '../lesson/ReadingProgress.tsx';
import { splitSections } from '../lesson/sections.ts';

// The reader is about to render Markdown: fetch the renderer while the lesson itself is loading.
preloadMarkdown();

const QUIZ_ID = 'lesson-quiz';
const NOTE_ID = 'lesson-note';
const DISCUSSION_ID = 'lesson-discussion';

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ['N'], action: 'Next lesson' },
  { keys: ['P'], action: 'Previous lesson' },
  { keys: ['M'], action: 'Mark the lesson complete' },
  { keys: ['B'], action: 'Bookmark, or remove the bookmark' },
  { keys: ['Q'], action: 'Jump to the quiz' },
  { keys: ['E'], action: 'Write in your note' },
  { keys: ['T'], action: 'Back to the track' },
  { keys: ['/'], action: 'Search' },
  { keys: ['?'], action: 'Show these shortcuts' },
];

function formatUpdated(updated: string): string {
  const [year, month] = updated.split('-').map(Number);
  if (!year || !month) return updated;
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function jumpTo(id: string, focus?: HTMLElement | null): void {
  const element = document.getElementById(id);
  if (!element) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  (focus ?? element).focus({ preventScroll: true });
}

function LessonSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[44rem]">
      <h1 className="sr-only">Loading the lesson</h1>
      <SkeletonGroup label="Loading the lesson">
        <Skeleton className="mb-6 h-4 w-48" />
        <Skeleton className="mb-3 h-10 w-full" />
        <Skeleton className="mb-6 h-10 w-2/3" />
        <SkeletonText lines={2} />
        <Skeleton className="my-8 h-32 w-full rounded-xl" />
        <SkeletonText lines={8} />
      </SkeletonGroup>
    </div>
  );
}

/** Section headings of the reader that are not part of the lesson text (quiz, note). */
function BlockHeading({ id, icon: Icon, children }: { id: string; icon: typeof ListChecks; children: ReactNode }) {
  return (
    <h2 id={id} tabIndex={-1} className="flex scroll-mt-24 items-center gap-2.5 text-heading text-fg outline-none">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text">
        <Icon className="size-[1.125rem]" />
      </span>
      {children}
    </h2>
  );
}

/** The credit block: whose ideas the lesson builds on, and the notice that goes wherever those names appear. */
function BuildsOn({ buildsOn }: { buildsOn: string[] }) {
  if (buildsOn.length === 0) return null;
  return (
    <aside aria-labelledby="lesson-credits" className="rounded-2xl border border-line bg-wash p-5 sm:p-6">
      <h2 id="lesson-credits" className="text-eyebrow text-accent-text">
        This lesson builds on
      </h2>
      <ul className="mt-3 grid gap-2 text-[0.9375rem] leading-snug text-fg">
        {buildsOn.map((credit) => (
          <li key={credit} className="flex items-start gap-2.5">
            <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
            {credit}
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-line pt-4 text-caption text-muted">
        {BRAND.independenceNotice}{' '}
        <Link to="/sources" className="font-medium underline underline-offset-2 hover:text-fg">
          Sources and credits
        </Link>
      </p>
    </aside>
  );
}

function NeighbourLink({ lesson, direction }: { lesson: LessonSummary | null; direction: 'previous' | 'next' }) {
  if (!lesson) return <span className="hidden sm:block" />;
  const next = direction === 'next';
  return (
    <Link
      to={lessonPath(lesson.id)}
      rel={next ? 'next' : 'prev'}
      className={cn(
        'group flex min-h-20 flex-col justify-center gap-1 rounded-xl border border-line bg-surface px-4 py-3 shadow-xs transition-colors duration-(--duration-fast) hover:border-line-strong hover:bg-wash',
        next && 'sm:items-end sm:text-right',
      )}
    >
      <span className="flex items-center gap-1.5 text-eyebrow text-faint">
        {next ? null : <ArrowLeft className="size-3.5" aria-hidden="true" />}
        {next ? 'Next' : 'Previous'}
        {next ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
      </span>
      <span className="text-[0.9375rem] leading-snug font-semibold text-fg group-hover:text-brand-text">{lesson.title}</span>
      {lesson.locked ? (
        <span className="mt-0.5 block">
          <PlanLockBadge tier={lesson.requiredTier} />
        </span>
      ) : null}
    </Link>
  );
}

function LessonNeighbours({ previous, next }: { previous: LessonSummary | null; next: LessonSummary | null }) {
  if (!previous && !next) return null;
  return (
    <nav aria-label="Lessons before and after" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <NeighbourLink lesson={previous} direction="previous" />
      <NeighbourLink lesson={next} direction="next" />
    </nav>
  );
}

function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="sm">
      <dl className="grid gap-2.5">
        {SHORTCUTS.map((shortcut) => (
          <div key={shortcut.action} className="flex items-center justify-between gap-4 text-[0.9375rem]">
            <dt className="text-fg">{shortcut.action}</dt>
            <dd className="flex shrink-0 gap-1">
              {shortcut.keys.map((key) => (
                <Kbd key={key}>{key}</Kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-caption text-muted">Shortcuts pause while you are typing.</p>
    </Dialog>
  );
}

interface CompletionProps {
  detail: LessonDetail;
  completing: boolean;
  error: unknown;
  onComplete: () => void;
}

/** The end of the lesson: mark it complete, then go on to the next one. */
function Completion({ detail, completing, error, onComplete }: CompletionProps) {
  const { progress, next, track, quiz } = detail;
  const done = progress.state === 'completed';
  const total = quiz?.length ?? 0;

  if (!done) {
    return (
      <Card as="section" aria-label="Finish the lesson" className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-subheading text-fg">Finished reading?</p>
          <p className="mt-1 text-caption text-muted">
            {total > 0 && !progress.quizPassed
              ? `Mark the lesson complete to count it towards the track. The quiz is passed at ${quizPassMark(total)} of ${total}.`
              : 'Mark the lesson complete to count it towards the track and your weekly goal.'}
          </p>
          {error ? (
            <Alert tone="danger" className="mt-3">
              {errorMessage(error)}
            </Alert>
          ) : null}
        </div>
        <Button size="lg" icon={Check} onClick={onComplete} loading={completing}>
          Mark complete
        </Button>
      </Card>
    );
  }

  return (
    <Card as="section" aria-label="Lesson complete" variant="brand" className="flex flex-wrap items-center gap-x-5 gap-y-4">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-success text-on-success">
        <CircleCheck className="size-6" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-subheading text-fg">Lesson complete</p>
        <p className="mt-0.5 text-caption text-muted">
          {progress.completedAt ? (
            <>
              Completed <RelativeTime date={progress.completedAt} />.{' '}
            </>
          ) : null}
          {next ? (next.locked ? `The next lesson is part of ${planFor(next.requiredTier).name}.` : 'Keep the momentum going.') : `That was the last lesson of ${track.title}.`}
        </p>
      </div>
      {next ? (
        <Button to={lessonPath(next.id)} size="lg" iconRight={ArrowRight}>
          Next lesson
        </Button>
      ) : (
        <Button to={trackPath(track.id)} size="lg" variant="secondary">
          Back to the track
        </Button>
      )}
    </Card>
  );
}

function LessonView({ detail }: { detail: LessonDetail }) {
  const { lesson, track, progress, previous, next } = detail;
  const locked = lesson.locked || detail.body === null;
  const navigate = useNavigate();
  const toast = useToast();
  const start = useStartLesson();
  const complete = useCompleteLesson();
  const bookmark = useSetBookmark();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const article = useRef<HTMLDivElement>(null);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const reading = useReadingProgress(article);

  const sections = useMemo(() => (detail.body ? splitSections(detail.body) : []), [detail.body]);
  const outline = useMemo<OutlineItem[]>(() => {
    if (locked) return [];
    return [
      ...sections.filter((section) => section.title !== '').map((section) => ({ id: section.id, title: section.title })),
      ...((detail.quiz?.length ?? 0) > 0 ? [{ id: QUIZ_ID, title: 'Quiz' }] : []),
      { id: NOTE_ID, title: 'Your note' },
      { id: DISCUSSION_ID, title: 'Discussion' },
    ];
  }, [sections, locked, detail.quiz]);

  // Opening a lesson starts it (and moves it to the front of "continue learning"). Once per visit.
  const startedFor = useRef<string | null>(null);
  const { mutate: startLesson } = start;
  useEffect(() => {
    if (locked || progress.state === 'completed' || startedFor.current === lesson.id) return;
    startedFor.current = lesson.id;
    startLesson({ lessonId: lesson.id, trackId: lesson.trackId, wasStarted: progress.state === 'started' });
  }, [locked, progress.state, lesson.id, lesson.trackId, startLesson]);

  // A link can point into the lesson (#lesson-note from the saved notes, #lesson-quiz): go there once it has rendered.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const frame = requestAnimationFrame(() => jumpTo(id, id === NOTE_ID ? noteField.current : null));
    return () => cancelAnimationFrame(frame);
  }, []);

  const markComplete = () => {
    if (locked || progress.state === 'completed' || complete.isPending) return;
    complete.mutate(
      { lessonId: lesson.id, trackId: lesson.trackId },
      {
        onSuccess: (result: CompleteLessonResult) => {
          if (result.trackCompleted) {
            toast({ title: `Track complete: ${track.title}`, description: 'Every lesson of the track is done.', variant: 'success' });
          } else if (result.firstTime) {
            toast.success('Lesson complete', `${result.trackProgress.completed} of ${result.trackProgress.lessons} in ${track.title}`);
          }
        },
      },
    );
  };

  const toggleBookmark = () => {
    const bookmarked = !detail.bookmarked;
    bookmark.mutate(
      { lessonId: lesson.id, bookmarked },
      {
        onSuccess: () => toast.success(bookmarked ? 'Saved to your bookmarks' : 'Bookmark removed'),
        onError: (error) => toast.error('The bookmark was not changed', errorMessage(error)),
      },
    );
  };

  useShortcuts({
    n: next ? () => navigate(lessonPath(next.id)) : undefined,
    p: previous ? () => navigate(lessonPath(previous.id)) : undefined,
    t: () => navigate(trackPath(track.id)),
    b: toggleBookmark,
    m: locked ? undefined : markComplete,
    q: locked || (detail.quiz?.length ?? 0) === 0 ? undefined : () => jumpTo(QUIZ_ID),
    e: locked ? undefined : () => jumpTo(NOTE_ID, noteField.current),
    '?': () => setShortcutsOpen(true),
  });

  return (
    <>
      {locked ? null : <ReadingProgressBar progress={reading} />}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-12">
        <div className="mx-auto w-full max-w-[44rem] min-w-0">
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 text-caption text-muted">
              <li>
                <Link to="/learn" className="touch-target rounded-sm font-medium hover:text-fg">
                  Library
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRight className="size-3.5" />
              </li>
              <li className="min-w-0">
                <Link to={`${trackPath(track.id)}#module-${lesson.module}`} className="touch-target rounded-sm font-medium hover:text-fg">
                  {track.title}
                </Link>
              </li>
            </ol>
          </nav>

          <header>
            <p className="text-eyebrow text-accent-text">
              Module {lesson.module}: {track.moduleTitle} · Lesson {track.position} of {track.lessons}
            </p>
            <h1 className="mt-3 font-display text-[2rem] leading-[1.06] font-semibold tracking-[-0.03em] text-balance text-fg sm:text-[2.75rem]">{lesson.title}</h1>
            <p className="mt-4 text-[1.125rem] leading-relaxed text-muted sm:text-[1.1875rem]">{lesson.summary}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <LevelBadge level={lesson.level} />
              <Minutes minutes={lesson.minutes} />
              <span className="text-caption text-muted">Updated {formatUpdated(lesson.updated)}</span>
              {locked ? <PlanLockBadge tier={lesson.requiredTier} /> : null}
              {progress.state === 'completed' ? (
                <Badge tone="success" size="sm" icon={Check}>
                  Completed
                </Badge>
              ) : null}
              {progress.quizPassed ? (
                <Badge tone="brand" size="sm" icon={ListChecks}>
                  Quiz passed
                </Badge>
              ) : null}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 border-y border-line py-3">
              <Button
                variant={detail.bookmarked ? 'secondary' : 'ghost'}
                size="sm"
                icon={detail.bookmarked ? BookmarkCheck : Bookmark}
                aria-pressed={detail.bookmarked}
                onClick={toggleBookmark}
              >
                {detail.bookmarked ? 'Bookmarked' : locked ? 'Save for later' : 'Bookmark'}
              </Button>
              {locked ? null : (
                <Button variant="ghost" size="sm" icon={NotebookPen} onClick={() => jumpTo(NOTE_ID, noteField.current)}>
                  {detail.note ? 'Your note' : 'Add a note'}
                </Button>
              )}
              <Button variant="ghost" size="sm" icon={Keyboard} onClick={() => setShortcutsOpen(true)} className="ml-auto hidden md:inline-flex">
                Shortcuts
              </Button>
            </div>
          </header>

          {lesson.objectives.length > 0 ? (
            <section aria-labelledby="lesson-objectives" className="mt-8 rounded-2xl bg-sunken p-5 sm:p-6">
              <h2 id="lesson-objectives" className="text-eyebrow text-accent-text">
                {locked ? 'What this lesson covers' : 'By the end you will be able to'}
              </h2>
              <ul className="mt-3 grid gap-2.5">
                {lesson.objectives.map((objective) => (
                  <li key={objective} className="flex items-start gap-2.5 text-[0.9375rem] leading-snug text-fg sm:text-base">
                    <Check className="mt-0.5 size-[1.125rem] shrink-0 text-success-text" aria-hidden="true" />
                    {objective}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {locked ? (
            <div className="mt-8 grid grid-cols-1 gap-6">
              <UpgradePrompt tier={lesson.requiredTier} feature="This lesson" className="mx-0 max-w-none" />
              <p className="text-body text-muted">
                The first module of every track is free.{' '}
                <Link to={trackPath(track.id)} className="font-semibold text-brand-text underline underline-offset-2">
                  See the free lessons in {track.title}
                </Link>{' '}
                or{' '}
                <Link to="/upgrade" className="font-semibold text-brand-text underline underline-offset-2">
                  compare the plans
                </Link>
                .
              </p>
              <BuildsOn buildsOn={lesson.buildsOn} />
              <LessonNeighbours previous={previous} next={next} />
            </div>
          ) : (
            <>
              <div className="mt-6 xl:hidden">
                <LessonOutline items={outline} variant="inline" />
              </div>

              <article ref={article} aria-label={lesson.title} className="mt-10 sm:mt-12">
                <LessonBody sections={sections} />
              </article>

              <div className="mt-12 grid grid-cols-1 gap-10 sm:mt-14">
                <BuildsOn buildsOn={lesson.buildsOn} />

                {detail.quiz && detail.quiz.length > 0 ? (
                  <section aria-labelledby={QUIZ_ID}>
                    <BlockHeading id={QUIZ_ID} icon={ListChecks}>
                      Check your understanding
                    </BlockHeading>
                    <p className="mt-2 mb-6 text-body text-muted">
                      {detail.quiz.length} questions. You pass with {quizPassMark(detail.quiz.length)} correct, and every answer comes with its reason.
                    </p>
                    <LessonQuiz lessonId={lesson.id} trackId={lesson.trackId} questions={detail.quiz} lastResult={detail.lastQuiz} />
                  </section>
                ) : null}

                <Completion detail={detail} completing={complete.isPending} error={complete.error} onComplete={markComplete} />

                <section aria-labelledby={NOTE_ID}>
                  <BlockHeading id={NOTE_ID} icon={NotebookPen}>
                    Your note
                  </BlockHeading>
                  <div className="mt-4">
                    <LessonNoteEditor lessonId={lesson.id} note={detail.note} textareaRef={noteField} />
                  </div>
                </section>

                <LessonNeighbours previous={previous} next={next} />

                <SlotBoundary>
                  <LessonCoach lessonId={lesson.id} lessonTitle={lesson.title} />
                </SlotBoundary>
                <div id={DISCUSSION_ID} tabIndex={-1} className="scroll-mt-24 outline-none">
                  <SlotBoundary>
                    <LessonDiscussion lessonId={lesson.id} lessonTitle={lesson.title} />
                  </SlotBoundary>
                </div>
              </div>
            </>
          )}
        </div>

        {locked ? null : (
          <aside className="hidden xl:block" aria-label="Lesson tools">
            <div className="sticky top-[calc(var(--shell-topbar-h)+var(--safe-top)+2rem)]">
              <LessonOutline items={outline} variant="rail" />
              <p className="mt-5 px-2.5 text-caption text-faint tabular-nums" aria-hidden="true">
                {Math.round(reading * 100)}% read
              </p>
              <p className="mt-3 flex items-center gap-1.5 px-2.5 text-caption text-faint">
                Press <Kbd>?</Kbd> for shortcuts
              </p>
            </div>
          </aside>
        )}
      </div>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}

/** /learn/:trackId/:lessonSlug — the lesson reader. */
export default function LessonPage() {
  const { trackId = '', lessonSlug = '' } = useParams();
  const lessonId = trackId && lessonSlug ? lessonIdOf(trackId, lessonSlug) : undefined;
  const lesson = useLesson(lessonId);
  useLearningSync();
  useDocumentTitle(lesson.data?.lesson.title ?? (lesson.isError ? 'Lesson' : undefined));

  if (lesson.isPending) return <LessonSkeleton />;
  if (lesson.isError) {
    if (isApiError(lesson.error, 'not_found')) {
      const unpublished = /not published/i.test(lesson.error.message);
      return (
        <EmptyState
          headingLevel={1}
          icon={Compass}
          title={unpublished ? 'This lesson is still being written' : 'Lesson not found'}
          description={unpublished ? 'It is planned for this track and will open here when it is published.' : 'This lesson does not exist, or it was moved.'}
          action={{ label: 'Back to the track', to: trackPath(trackId) }}
          secondaryAction={{ label: 'Browse the library', to: '/learn' }}
        />
      );
    }
    return (
      <>
        <PageHeader back={{ to: trackPath(trackId), label: 'Back to the track' }} title="Lesson" />
        <ErrorState error={lesson.error} onRetry={() => void lesson.refetch()} retrying={lesson.isFetching} />
      </>
    );
  }
  // A link made before the lesson was renamed: the server answered with the lesson as it is now. Move to its address.
  if (lesson.data.lesson.id !== lessonId) return <Navigate to={lessonPath(lesson.data.lesson.id)} replace />;
  // Keyed by lesson: quiz answers, the note editor and reading progress all start fresh on the next lesson.
  return <LessonView key={lesson.data.lesson.id} detail={lesson.data} />;
}
