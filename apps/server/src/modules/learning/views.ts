import { type Tier, canAccessLesson, requiredTierForLesson } from '@guild/shared';
import {
  type LearningPath,
  type LearningPathStep,
  type LessonCard,
  type LessonNote,
  type LessonProgress,
  type LessonState,
  type LessonSummary,
  type LibraryOverview,
  type QuizQuestionResult,
  type TrackDetail,
  type TrackModule,
  type TrackProgress,
  type TrackSummary,
  quizPassMark,
} from '@guild/shared/learning';
import type { ContentService, LoadedLesson, LoadedTrack } from '../../core/index.ts';
import type { PathDefinition } from './paths.ts';
import type { NoteRow, ProgressMap, ProgressRow } from './store.ts';

/**
 * Pure functions that turn the library (ctx.content) and a member's rows into API shapes.
 * Nothing here touches the database or keeps lessons between requests.
 */

export function lessonState(tier: Tier, lesson: LoadedLesson, row: ProgressRow | undefined): LessonState {
  // What a member finished stays finished, even if their plan no longer opens the lesson.
  if (row?.completed_at) return 'completed';
  if (!canAccessLesson(tier, lesson)) return 'locked';
  return row ? 'started' : 'available';
}

export function toLessonSummary(tier: Tier, lesson: LoadedLesson, row: ProgressRow | undefined): LessonSummary {
  return {
    id: lesson.id,
    trackId: lesson.track,
    slug: lesson.slug,
    title: lesson.title,
    module: lesson.module,
    order: lesson.order,
    level: lesson.level,
    summary: lesson.summary,
    minutes: lesson.minutes,
    locked: !canAccessLesson(tier, lesson),
    requiredTier: requiredTierForLesson(lesson),
    state: lessonState(tier, lesson, row),
    quizPassed: Boolean(row?.quiz_passed_at),
  };
}

export function moduleTitle(track: LoadedTrack | undefined, number: number): string {
  return track?.curriculum?.modules.find((module) => module.number === number)?.title ?? `Module ${number}`;
}

export function toLessonCard(content: ContentService, tier: Tier, lesson: LoadedLesson, row: ProgressRow | undefined): LessonCard {
  const track = content.getTrack(lesson.track);
  return {
    ...toLessonSummary(tier, lesson, row),
    trackTitle: track?.title ?? lesson.track,
    moduleTitle: moduleTitle(track, lesson.module),
  };
}

export function toLessonProgress(tier: Tier, lesson: LoadedLesson, row: ProgressRow | undefined): LessonProgress {
  return {
    state: lessonState(tier, lesson, row),
    startedAt: row?.started_at ?? null,
    completedAt: row?.completed_at ?? null,
    quizBestScore: row && row.quiz_attempts > 0 ? (row.quiz_best_score ?? 0) : null,
    quizTotal: row && row.quiz_attempts > 0 ? row.quiz_total : null,
    quizAttempts: row?.quiz_attempts ?? 0,
    quizPassed: Boolean(row?.quiz_passed_at),
  };
}

export function toNote(row: NoteRow): LessonNote {
  return { lessonId: row.lesson_id, body: row.body, createdAt: row.created_at, updatedAt: row.updated_at };
}

export function trackProgress(lessons: LoadedLesson[], rows: ProgressMap, completedAt: string | null): TrackProgress {
  let completed = 0;
  let started = 0;
  for (const lesson of lessons) {
    const row = rows.get(lesson.id);
    if (!row) continue;
    if (row.completed_at) completed += 1;
    else started += 1;
  }
  return {
    lessons: lessons.length,
    completed,
    started,
    percent: lessons.length === 0 ? 0 : Math.round((completed / lessons.length) * 100),
    completedAt,
  };
}

/** True when the track has lessons and the member has completed every one that is published. */
export function isTrackComplete(lessons: LoadedLesson[], rows: ProgressMap): boolean {
  return lessons.length > 0 && lessons.every((lesson) => Boolean(rows.get(lesson.id)?.completed_at));
}

/** The first lesson, in reading order, that the member may open and has not completed. */
export function firstOpenLesson(tier: Tier, lessons: LoadedLesson[], rows: ProgressMap, from = 0): LoadedLesson | undefined {
  for (let offset = 0; offset < lessons.length; offset++) {
    const lesson = lessons[(from + offset) % lessons.length];
    if (lesson && canAccessLesson(tier, lesson) && !rows.get(lesson.id)?.completed_at) return lesson;
  }
  return undefined;
}

function toTrackSummary(track: LoadedTrack, rows: ProgressMap, completedAt: string | null, interests: ReadonlySet<string>): TrackSummary {
  const levels = { beginner: 0, intermediate: 0, advanced: 0 };
  let minutes = 0;
  for (const lesson of track.lessons) {
    levels[lesson.level] += 1;
    minutes += lesson.minutes;
  }
  return {
    id: track.id,
    title: track.title,
    category: track.category,
    tagline: track.tagline,
    thinkers: track.thinkers ?? [],
    lessons: track.lessons.length,
    minutes,
    levels,
    interest: interests.has(track.id),
    progress: trackProgress(track.lessons, rows, completedAt),
  };
}

export function toLibraryOverview(
  content: ContentService,
  rows: ProgressMap,
  completions: ReadonlyMap<string, string>,
  interests: ReadonlySet<string>,
): LibraryOverview {
  const tracks = content.tracks.map((track) => toTrackSummary(track, rows, completions.get(track.id) ?? null, interests));
  const perCategory = new Map<string, number>();
  for (const track of tracks) perCategory.set(track.category, (perCategory.get(track.category) ?? 0) + 1);
  return {
    categories: content.categories
      .map((category) => ({ id: category.id, title: category.title, tracks: perCategory.get(category.id) ?? 0 }))
      .filter((category) => category.tracks > 0),
    tracks,
    totals: {
      tracks: content.totals.tracks,
      lessons: content.totals.lessons,
      minutes: content.totals.minutes,
      completedLessons: tracks.reduce((sum, track) => sum + track.progress.completed, 0),
      completedTracks: tracks.filter((track) => track.progress.lessons > 0 && track.progress.completed === track.progress.lessons).length,
    },
  };
}

export function toTrackDetail(
  content: ContentService,
  track: LoadedTrack,
  tier: Tier,
  rows: ProgressMap,
  completedAt: string | null,
  interests: ReadonlySet<string>,
): TrackDetail {
  const published = new Set(track.lessons.map((lesson) => lesson.slug));
  const numbers = new Set<number>([...(track.curriculum?.modules.map((module) => module.number) ?? []), ...track.lessons.map((lesson) => lesson.module)]);

  const modules: TrackModule[] = [...numbers]
    .sort((a, b) => a - b)
    .map((number) => {
      const planned = track.curriculum?.modules.find((module) => module.number === number);
      const lessons = track.lessons.filter((lesson) => lesson.module === number);
      return {
        number,
        title: planned?.title ?? `Module ${number}`,
        description: planned?.description ?? '',
        locked: !canAccessLesson(tier, { module: number }),
        requiredTier: requiredTierForLesson({ module: number }),
        lessons: lessons.map((lesson) => toLessonSummary(tier, lesson, rows.get(lesson.id))),
        completed: lessons.filter((lesson) => rows.get(lesson.id)?.completed_at).length,
        minutes: lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
        upcoming: (planned?.lessons ?? []).filter((lesson) => !published.has(lesson.slug)).map((lesson) => lesson.title),
      };
    });

  const next = firstOpenLesson(tier, track.lessons, rows);
  return {
    id: track.id,
    title: track.title,
    category: { id: track.category, title: content.categories.find((category) => category.id === track.category)?.title ?? track.category },
    tagline: track.tagline,
    scope: track.scope,
    thinkers: track.thinkers ?? [],
    overview: track.curriculum?.overview ?? '',
    outcomes: track.curriculum?.outcomes ?? [],
    lessons: track.lessons.length,
    minutes: track.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
    interest: interests.has(track.id),
    progress: trackProgress(track.lessons, rows, completedAt),
    modules,
    nextLesson: next ? toLessonSummary(tier, next, rows.get(next.id)) : null,
  };
}

/** Grades answers against a lesson's quiz. `answers` must already have one valid option per question. */
export function gradeQuiz(lesson: LoadedLesson, answers: number[]): { score: number; total: number; passed: boolean; questions: QuizQuestionResult[] } {
  const questions = lesson.quiz.map((question, index) => {
    const selected = answers[index] ?? -1;
    return { selected, answer: question.answer, correct: selected === question.answer, explanation: question.why };
  });
  const score = questions.filter((question) => question.correct).length;
  const total = lesson.quiz.length;
  return { score, total, passed: total > 0 && score >= quizPassMark(total), questions };
}

/** The answers of a stored attempt, if they still fit the lesson's quiz (a rewritten quiz invalidates them). */
export function storedAnswers(lesson: LoadedLesson, row: ProgressRow | undefined): number[] | null {
  if (!row?.quiz_last_answers || lesson.quiz.length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(row.quiz_last_answers);
    if (!Array.isArray(parsed) || parsed.length !== lesson.quiz.length) return null;
    const answers: number[] = [];
    for (const [index, value] of parsed.entries()) {
      const options = lesson.quiz[index]?.options.length ?? 0;
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= options) return null;
      answers.push(value);
    }
    return answers;
  } catch {
    return null;
  }
}

/** Resolves a path definition against the library. Returns null when none of its steps is published. */
export function toLearningPath(content: ContentService, definition: PathDefinition, tier: Tier, rows: ProgressMap): LearningPath | null {
  const steps: LearningPathStep[] = [];
  let pathNext: LessonSummary | null = null;

  for (const step of definition.steps) {
    const track = content.getTrack(step.track);
    if (!track) continue;
    const wanted = new Set(step.modules);
    const lessons = track.lessons.filter((lesson) => wanted.has(lesson.module));
    if (lessons.length === 0) continue;

    const nextLesson = lessons.find((lesson) => !rows.get(lesson.id)?.completed_at);
    const next = nextLesson ? toLessonSummary(tier, nextLesson, rows.get(nextLesson.id)) : null;
    pathNext ??= next;
    steps.push({
      trackId: track.id,
      trackTitle: track.title,
      modules: [...new Set(lessons.map((lesson) => lesson.module))].sort((a, b) => a - b).map((number) => ({ number, title: moduleTitle(track, number) })),
      why: step.why,
      lessons: lessons.length,
      completed: lessons.filter((lesson) => rows.get(lesson.id)?.completed_at).length,
      minutes: lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
      locked: lessons.some((lesson) => !canAccessLesson(tier, lesson)),
      nextLesson: next,
    });
  }
  if (steps.length === 0) return null;

  const lessons = steps.reduce((sum, step) => sum + step.lessons, 0);
  const completed = steps.reduce((sum, step) => sum + step.completed, 0);
  return {
    id: definition.id,
    title: definition.title,
    tagline: definition.tagline,
    description: definition.description,
    audience: definition.audience,
    level: definition.level,
    steps,
    lessons,
    completed,
    minutes: steps.reduce((sum, step) => sum + step.minutes, 0),
    percent: lessons === 0 ? 0 : Math.round((completed / lessons) * 100),
    nextLesson: pathNext,
  };
}
