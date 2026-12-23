import { z } from 'zod';
import type { SearchHit, Tier } from './core.ts';

/**
 * Contracts of the learning feature: the lesson library, progress, quizzes, bookmarks, notes,
 * learning paths, recommendations, search and learning stats.
 *
 *   GET    /api/learning/library                              -> LibraryOverview
 *   GET    /api/learning/tracks/:trackId                      -> TrackDetail
 *   GET    /api/learning/lessons/:trackId/:slug               -> LessonDetail
 *   POST   /api/learning/lessons/:trackId/:slug/start         -> LessonProgress
 *   POST   /api/learning/lessons/:trackId/:slug/complete      -> CompleteLessonResult
 *   POST   /api/learning/lessons/:trackId/:slug/quiz          SubmitQuizInput -> QuizResult
 *   PUT    /api/learning/lessons/:trackId/:slug/bookmark      -> BookmarkState
 *   DELETE /api/learning/lessons/:trackId/:slug/bookmark      -> BookmarkState
 *   PUT    /api/learning/lessons/:trackId/:slug/note          SaveNoteInput -> LessonNote
 *   DELETE /api/learning/lessons/:trackId/:slug/note          -> {}
 *   GET    /api/learning/bookmarks                            -> Page<SavedBookmark>
 *   GET    /api/learning/notes                                -> Page<SavedNote>
 *   GET    /api/learning/continue                             -> ContinueLearning
 *   GET    /api/learning/recommendations?limit=               -> Recommendation[]
 *   GET    /api/learning/paths                                -> LearningPath[]
 *   GET    /api/learning/stats                                -> MyLearningStats
 *   GET    /api/search/lessons?q=&track=&level=&limit=        -> LessonSearchHit[]   (a SearchHit[])
 *   GET    /api/users/:userId/learning-stats                  -> PublicLearningStats
 *
 * Every endpoint needs a signed-in member. Access to a lesson's body and quiz is decided only by
 * `canAccessLesson` (plans.ts): a locked lesson still returns its title, summary, objectives and credits.
 *
 * Realtime messages pushed to every open stream of the member, so their other tabs and devices follow:
 * "learning.progress" (LearningProgressMessage) and "learning.saved" (LearningSavedMessage).
 */

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export const LESSON_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type LessonLevel = (typeof LESSON_LEVELS)[number];

export const LESSON_LEVEL_LABELS: Record<LessonLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/**
 * What a member sees on a lesson row:
 *   locked     their plan does not include the lesson
 *   available  open to them, not opened yet
 *   started    opened, not completed
 *   completed  marked complete
 */
export type LessonState = 'locked' | 'available' | 'started' | 'completed';

/** Correct answers needed to pass a quiz of `total` questions: 2 of 3. */
export const QUIZ_PASS_SCORE = 2;
export const quizPassMark = (total: number): number => Math.min(QUIZ_PASS_SCORE, Math.max(1, total));

/** Lesson ids are "<track>/<slug>". */
export const lessonIdOf = (trackId: string, slug: string): string => `${trackId}/${slug}`;
export const lessonPath = (lessonId: string): string => `/learn/${lessonId}`;
export const trackPath = (trackId: string): string => `/learn/${trackId}`;

// ---------------------------------------------------------------------------
// Realtime
// ---------------------------------------------------------------------------

export const LEARNING_REALTIME = { progress: 'learning.progress', saved: 'learning.saved' } as const;

/** The member completed a lesson for the first time, completed a track, or passed a quiz for the first time. */
export interface LearningProgressMessage {
  lessonId: string;
  trackId: string;
  state: 'completed' | 'quiz-passed';
  /** with "completed": this lesson also completed the track */
  trackCompleted?: boolean;
}

/** The member's bookmark on a lesson, or their note on it, changed. Exactly one of the two is present. */
export type LearningSavedMessage =
  | { lessonId: string; bookmarked: boolean; note?: undefined }
  /** `note` is false when the note was deleted; a saved note is fetched, it does not travel on the stream */
  | { lessonId: string; note: boolean; bookmarked?: undefined };

// ---------------------------------------------------------------------------
// Renamed lessons
// ---------------------------------------------------------------------------

/**
 * A lesson's id is its identity: progress, notes, bookmarks, XP and streak days are stored under it. A lesson
 * whose slug has to change therefore says which slugs it used to have, on its entry in
 * content/curriculum/<track>.json:
 *
 *   { "slug": "write-your-offer-statement", "formerSlugs": ["offer-statement-basics"], "title": ... }
 *
 * When the library loads, every module that stores something under a lesson id moves it from the former id to
 * the current one, so members keep what they had and the lesson cannot be paid for twice.
 */
export interface LessonRename {
  /** the id the lesson used to have */
  formerId: string;
  /** the id it has now */
  lessonId: string;
  trackId: string;
}

/** A track as the content loader returns it, reduced to what renames are read from. */
export interface TrackWithPlannedLessons {
  id: string;
  planned: readonly { slug: string; formerSlugs?: unknown }[];
}

const LESSON_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The renames a library declares. A former slug that cannot be followed safely is left out and explained in
 * `problems`: one that is not a slug, one that a lesson of the track still uses (its members' progress would be
 * taken away), and one that a second lesson claims as well.
 */
export function lessonRenames(tracks: readonly TrackWithPlannedLessons[]): { renames: LessonRename[]; problems: string[] } {
  const renames: LessonRename[] = [];
  const problems: string[] = [];
  for (const track of tracks) {
    const current = new Set(track.planned.map((entry) => entry.slug));
    const claimed = new Map<string, string>();
    for (const entry of track.planned) {
      if (entry.formerSlugs === undefined) continue;
      const where = `content/curriculum/${track.id}.json, lesson "${entry.slug}"`;
      if (!Array.isArray(entry.formerSlugs)) {
        problems.push(`${where}: "formerSlugs" must be a list of slugs`);
        continue;
      }
      for (const former of entry.formerSlugs as unknown[]) {
        if (typeof former !== 'string' || !LESSON_SLUG.test(former)) {
          problems.push(`${where}: the former slug ${JSON.stringify(former)} is not a lowercase kebab-case slug`);
        } else if (current.has(former)) {
          problems.push(`${where}: the former slug "${former}" is the slug of a lesson in this track`);
        } else if (claimed.has(former)) {
          problems.push(`${where}: the former slug "${former}" is already listed by lesson "${claimed.get(former)}"`);
        } else {
          claimed.set(former, entry.slug);
          renames.push({ formerId: lessonIdOf(track.id, former), lessonId: lessonIdOf(track.id, entry.slug), trackId: track.id });
        }
      }
    }
  }
  return { renames, problems };
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export interface TrackProgress {
  /** published lessons in the track */
  lessons: number;
  completed: number;
  /** opened but not completed */
  started: number;
  /** 0-100, whole number */
  percent: number;
  /** when the member first finished every published lesson of the track, or null */
  completedAt: string | null;
}

export interface LessonProgress {
  state: LessonState;
  startedAt: string | null;
  completedAt: string | null;
  /** best number of correct answers so far, or null before the first attempt */
  quizBestScore: number | null;
  quizTotal: number | null;
  quizAttempts: number;
  quizPassed: boolean;
}

// ---------------------------------------------------------------------------
// Library and tracks
// ---------------------------------------------------------------------------

export interface LibraryCategory {
  id: string;
  title: string;
  /** tracks in the category */
  tracks: number;
}

export interface TrackSummary {
  id: string;
  title: string;
  category: string;
  tagline: string;
  thinkers: string[];
  /** published lessons */
  lessons: number;
  minutes: number;
  /** published lessons by level, for the level filter */
  levels: Record<LessonLevel, number>;
  /** the member picked this track as an interest */
  interest: boolean;
  progress: TrackProgress;
}

export interface LibraryOverview {
  categories: LibraryCategory[];
  tracks: TrackSummary[];
  totals: {
    tracks: number;
    lessons: number;
    minutes: number;
    completedLessons: number;
    completedTracks: number;
  };
}

/** A lesson as it appears in lists: never carries the body or the quiz. */
export interface LessonSummary {
  /** "<track>/<slug>" */
  id: string;
  trackId: string;
  slug: string;
  title: string;
  module: number;
  /** position inside the module, 1-based */
  order: number;
  level: LessonLevel;
  summary: string;
  minutes: number;
  locked: boolean;
  /** the lowest tier that opens the lesson */
  requiredTier: Tier;
  state: LessonState;
  quizPassed: boolean;
}

/** A lesson card with enough track context to stand alone (dashboards, saved lists, recommendations). */
export interface LessonCard extends LessonSummary {
  trackTitle: string;
  moduleTitle: string;
}

export interface TrackModule {
  number: number;
  title: string;
  description: string;
  /** the member's plan does not include this module */
  locked: boolean;
  requiredTier: Tier;
  lessons: LessonSummary[];
  completed: number;
  minutes: number;
  /** titles of lessons the curriculum plans for this module that are not published yet */
  upcoming: string[];
}

export interface TrackDetail {
  id: string;
  title: string;
  category: { id: string; title: string };
  tagline: string;
  scope: string;
  thinkers: string[];
  overview: string;
  outcomes: string[];
  lessons: number;
  minutes: number;
  interest: boolean;
  progress: TrackProgress;
  modules: TrackModule[];
  /** where to start or pick the track back up: the first lesson that is open and not completed */
  nextLesson: LessonSummary | null;
}

// ---------------------------------------------------------------------------
// Lesson reader
// ---------------------------------------------------------------------------

/** A quiz question as sent before it is answered: no answer, no explanation. */
export interface QuizQuestionView {
  question: string;
  options: string[];
}

export interface QuizQuestionResult {
  /** the option the member chose */
  selected: number;
  /** the correct option */
  answer: number;
  correct: boolean;
  /** why the correct option is right */
  explanation: string;
}

export interface QuizResult {
  lessonId: string;
  score: number;
  total: number;
  passed: boolean;
  /** this attempt is the first one that passed */
  firstPass: boolean;
  bestScore: number;
  attempts: number;
  questions: QuizQuestionResult[];
  progress: LessonProgress;
}

export interface LessonNote {
  lessonId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonDetail {
  lesson: LessonSummary & {
    objectives: string[];
    /** the people, works and practices the lesson credits */
    buildsOn: string[];
    tags: string[];
    /** "YYYY-MM" */
    updated: string;
    wordCount: number;
  };
  track: {
    id: string;
    title: string;
    thinkers: string[];
    moduleTitle: string;
    /** 1-based position of the lesson among the track's published lessons */
    position: number;
    lessons: number;
  };
  /** Markdown body; null when the lesson is locked for this member */
  body: string | null;
  /** null when the lesson is locked */
  quiz: QuizQuestionView[] | null;
  /** the member's latest graded attempt (answers and explanations), or null */
  lastQuiz: QuizResult | null;
  previous: LessonSummary | null;
  next: LessonSummary | null;
  progress: LessonProgress;
  bookmarked: boolean;
  note: LessonNote | null;
}

export interface CompleteLessonResult {
  progress: LessonProgress;
  /** false when the lesson was already complete */
  firstTime: boolean;
  /** this completion finished the track for the first time */
  trackCompleted: boolean;
  trackProgress: TrackProgress;
  next: LessonSummary | null;
}

export const SubmitQuizSchema = z.object({
  answers: z
    .array(z.number().int('Choose one of the options').min(0, 'Choose one of the options').max(9, 'Choose one of the options'))
    .min(1, 'Answer every question')
    .max(10, 'Too many answers'),
});
export type SubmitQuizInput = z.infer<typeof SubmitQuizSchema>;

// ---------------------------------------------------------------------------
// Bookmarks and notes
// ---------------------------------------------------------------------------

export interface BookmarkState {
  lessonId: string;
  bookmarked: boolean;
}

export interface SavedBookmark {
  lessonId: string;
  createdAt: string;
  /** null when the lesson is no longer in the library */
  lesson: LessonCard | null;
}

export const NOTE_MAX_LENGTH = 5000;

export const SaveNoteSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write something first, or delete the note')
    .max(NOTE_MAX_LENGTH, `Keep a note under ${NOTE_MAX_LENGTH.toLocaleString('en-US')} characters`),
});
export type SaveNoteInput = z.infer<typeof SaveNoteSchema>;

export interface SavedNote extends LessonNote {
  /** null when the lesson is no longer in the library */
  lesson: LessonCard | null;
}

// ---------------------------------------------------------------------------
// Continue learning and recommendations
// ---------------------------------------------------------------------------

export interface ContinueLearning {
  /** the lesson to resume: the latest one in progress, else the next one after the latest completion */
  current: LessonCard | null;
  /** progress of the track `current` belongs to */
  currentTrack: { id: string; title: string; progress: TrackProgress } | null;
  /** what follows, in order */
  upNext: LessonCard[];
  week: {
    /** lessons the member committed to per week (their setting) */
    goal: number;
    /** lessons completed since Monday 00:00 UTC */
    completed: number;
  };
  /** the member has opened at least one lesson */
  hasStarted: boolean;
}

export type RecommendationReason = 'in-progress' | 'interest' | 'related' | 'level' | 'starter';

export interface Recommendation {
  lesson: LessonCard;
  reason: RecommendationReason;
  /** one short sentence for the member, e.g. "Because you picked Email Marketing" */
  why: string;
}

export const RecommendationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(12).default(6),
});

// ---------------------------------------------------------------------------
// Learning paths: curated routes across tracks
// ---------------------------------------------------------------------------

export interface LearningPathStep {
  trackId: string;
  trackTitle: string;
  /** module numbers of the track that belong to the path */
  modules: { number: number; title: string }[];
  /** why this step is here */
  why: string;
  lessons: number;
  completed: number;
  minutes: number;
  /** the member's plan does not include every lesson of the step */
  locked: boolean;
  /** first lesson of the step that is not completed (it may be locked), or null when the step is done */
  nextLesson: LessonSummary | null;
}

export interface LearningPath {
  id: string;
  title: string;
  tagline: string;
  description: string;
  /** who the path is for */
  audience: string;
  level: LessonLevel;
  steps: LearningPathStep[];
  lessons: number;
  completed: number;
  minutes: number;
  /** 0-100, whole number */
  percent: number;
  nextLesson: LessonSummary | null;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export const LessonSearchQuerySchema = z.object({
  q: z.string().trim().max(200, 'Use a shorter search').default(''),
  track: z.string().trim().max(60).optional(),
  level: z.enum(LESSON_LEVELS).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type LessonSearchQuery = z.infer<typeof LessonSearchQuerySchema>;

/**
 * A result of GET /api/search/lessons. It is a `SearchHit` (kind "lesson" or "track") with the extra
 * fields the learning screens use; other consumers can treat the response as `SearchHit[]`.
 */
export interface LessonSearchHit extends SearchHit {
  kind: 'lesson' | 'track';
  trackId: string;
  trackTitle: string;
  /** the matching passage for an open lesson, the summary for a locked one, the tagline for a track */
  snippet: string;
  /** lesson hits only */
  level: LessonLevel | null;
  minutes: number;
  locked: boolean;
  state: LessonState | null;
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/** What every signed-in member may see about another member's learning. */
export interface PublicLearningStats {
  userId: string;
  lessonsCompleted: number;
  tracksCompleted: number;
  minutesLearned: number;
}

export interface MyLearningStats extends PublicLearningStats {
  /** lessons opened and not completed */
  lessonsInProgress: number;
  quizzesPassed: number;
  /** 0-100, the mean of the member's best quiz scores; null before the first quiz */
  averageQuizScore: number | null;
  bookmarks: number;
  notes: number;
  week: { goal: number; completed: number };
}
