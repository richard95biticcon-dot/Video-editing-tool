import { type Page, canAccessLesson, requiredTierForLesson } from '@guild/shared';
import {
  type BookmarkState,
  type CompleteLessonResult,
  LEARNING_REALTIME,
  type LearningPath,
  type LearningProgressMessage,
  type LearningSavedMessage,
  type LessonDetail,
  type LessonSearchHit,
  LESSON_LEVEL_LABELS,
  LessonSearchQuerySchema,
  type MyLearningStats,
  type PublicLearningStats,
  type QuizResult,
  RecommendationsQuerySchema,
  SaveNoteSchema,
  type SavedBookmark,
  type SavedNote,
  SubmitQuizSchema,
  lessonIdOf,
  lessonPath,
  lessonRenames,
  trackPath,
} from '@guild/shared/learning';
import { z } from 'zod';
import {
  type AppContext,
  type LoadedLesson,
  type User,
  AppError,
  PageQuerySchema,
  authUser,
  decodeCursor,
  defineModule,
  isoFromNow,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireAuth,
  toPage,
} from '../../core/index.ts';
import { LEARNING_PATHS } from './paths.ts';
import { continueLearning, recommend, weekStartIso } from './recommend.ts';
import { followLessonRenames, lessonsWithProgress } from './renames.ts';
import { createSearchIndex, searchTerms } from './search.ts';
import { seedLearning } from './seed.ts';
import { type ProgressRow, createStore, migrations } from './store.ts';
import {
  gradeQuiz,
  isTrackComplete,
  moduleTitle,
  storedAnswers,
  toLearningPath,
  toLessonCard,
  toLessonProgress,
  toLessonSummary,
  toLibraryOverview,
  toNote,
  toTrackDetail,
  trackProgress,
} from './views.ts';

const WEEK_MS = 7 * 24 * 60 * 60_000;
const MAX_TRACK_HITS = 3;
/** How many departed lessons one warning names. */
const MAX_DEPARTED_LISTED = 20;

export default defineModule({
  name: 'learning',
  migrations,

  register(app, ctx) {
    const { bus, content, realtime, users } = ctx;
    const log = ctx.log.child('learning');
    const store = createStore(ctx.db);
    const search = createSearchIndex(ctx);

    /** Former lesson id -> current id, for the renames the loaded library declares. */
    let currentIdOf = new Map<string, string>();

    /**
     * Brings what is stored per lesson in line with the library that was just loaded:
     *   1. a lesson that was renamed keeps its members' progress, notes and bookmarks (renames.ts);
     *   2. a lesson that left the library while members have progress on it is named in the log, because a
     *      rename that was not declared looks exactly like that and costs those members their progress.
     * It runs before the search index is rebuilt: the index still lists the lessons of the previous library,
     * which is how step 2 knows what left.
     */
    const keepProgress = (): void => {
      const { renames, problems } = lessonRenames(content.tracks);
      currentIdOf = new Map(renames.map((rename) => [rename.formerId, rename.lessonId]));
      for (const problem of problems) log.warn('A lesson rename in the curriculum was ignored', { problem });
      const followed = followLessonRenames(ctx.db, renames, nowIso());
      if (followed.renames > 0) log.info('Renamed lessons kept their progress, notes and bookmarks', { ...followed });

      const renamed = new Set(renames.map((rename) => rename.formerId));
      const departed = lessonsWithProgress(
        ctx.db,
        search.lessonIds().filter((lessonId) => !content.getLesson(lessonId) && !renamed.has(lessonId)),
      );
      if (departed.length > 0) {
        log.warn('Lessons that members have progress on are no longer in the library', {
          lessons: departed.length,
          listed: departed.slice(0, MAX_DEPARTED_LISTED),
          note:
            'They were removed, renamed, or no longer pass validation. If a lesson was renamed, list its old slug under ' +
            '"formerSlugs" on its entry in content/curriculum/<track>.json and reload the library: members then keep their ' +
            'progress, notes and bookmarks on it. Until then the renamed lesson is a new lesson to them, and completing it ' +
            'earns its XP a second time.',
        });
      }
    };

    // At start-up and after every content reload. The search index is rebuilt only if the library changed.
    const followLibrary = (): void => {
      try {
        keepProgress();
      } catch (err) {
        // Never a reason to stop serving the library: it is reported, and the next load tries again.
        log.error('Following renamed lessons failed', { error: err });
      }
      search.sync();
    };
    followLibrary();
    ctx.onClose(content.onReload(followLibrary));

    const interestsOf = (user: User): Set<string> => new Set(user.settings.interests);

    /**
     * The published lesson a request names, or a 404 that says whether it is merely not written yet. A link that
     * was made before a lesson was renamed still opens it: the answer carries the lesson's current id.
     */
    const lessonOf = (c: AppContext): LoadedLesson => {
      const trackId = c.req.param('trackId') ?? '';
      const slug = c.req.param('slug') ?? '';
      const lessonId = lessonIdOf(trackId, slug);
      const lesson = content.getLesson(lessonId) ?? content.getLesson(currentIdOf.get(lessonId) ?? '');
      if (lesson) return lesson;
      const planned = content.getTrack(trackId)?.planned.some((entry) => entry.slug === slug) ?? false;
      throw AppError.notFound(planned ? 'This lesson is not published yet' : 'Lesson not found');
    };

    /** Like `lessonOf`, for actions that need the lesson to be open to the member (402 otherwise). */
    const openLessonOf = (c: AppContext): LoadedLesson => {
      const lesson = lessonOf(c);
      if (!canAccessLesson(authUser(c).tier, lesson)) throw AppError.upgradeRequired(requiredTierForLesson(lesson));
      return lesson;
    };

    // Every open stream of the member hears about a change, so their other tabs and devices follow it.
    const announceProgress = (userId: string, data: LearningProgressMessage): void => realtime.publish(userId, { type: LEARNING_REALTIME.progress, data });
    const announceSaved = (userId: string, data: LearningSavedMessage): void => realtime.publish(userId, { type: LEARNING_REALTIME.saved, data });

    const writes = ctx.rateLimit({ name: 'learning.progress', limit: 120, windowMs: 60_000 });
    const quizzes = ctx.rateLimit({
      name: 'learning.quiz',
      limit: 30,
      windowMs: 60_000,
      message: 'That is a lot of quiz attempts. Take a minute with the lesson, then try again.',
    });
    const saves = ctx.rateLimit({ name: 'learning.saved', limit: 120, windowMs: 60_000 });
    const searches = ctx.rateLimit({ name: 'learning.search', limit: 90, windowMs: 60_000 });

    // --- library ---------------------------------------------------------------------------------------------

    app.get('/api/learning/library', requireAuth, (c) => {
      const me = authUser(c);
      return ok(c, toLibraryOverview(content, store.progress.forUser(me.id), store.tracks.completions(me.id), interestsOf(me)));
    });

    app.get('/api/learning/tracks/:trackId', requireAuth, (c) => {
      const me = authUser(c);
      const track = content.getTrack(c.req.param('trackId'));
      if (!track) throw AppError.notFound('Track not found');
      const rows = store.progress.forTrack(me.id, track.id);
      return ok(c, toTrackDetail(content, track, me.tier, rows, store.tracks.completion(me.id, track.id), interestsOf(me)));
    });

    // --- lesson reader ---------------------------------------------------------------------------------------

    app.get('/api/learning/lessons/:trackId/:slug', requireAuth, (c) => {
      const me = authUser(c);
      const lesson = lessonOf(c);
      const track = content.getTrack(lesson.track);
      const lessons = content.lessonsOfTrack(lesson.track);
      const rows = store.progress.forTrack(me.id, lesson.track);
      const row = rows.get(lesson.id);
      const locked = !canAccessLesson(me.tier, lesson);
      const position = lessons.findIndex((entry) => entry.id === lesson.id);
      const previous = position > 0 ? lessons[position - 1] : undefined;
      const next = position >= 0 ? lessons[position + 1] : undefined;
      const answers = locked ? null : storedAnswers(lesson, row);
      const note = store.notes.get(me.id, lesson.id);

      const body: LessonDetail = {
        lesson: {
          ...toLessonSummary(me.tier, lesson, row),
          objectives: lesson.objectives,
          buildsOn: lesson.buildsOn,
          tags: lesson.tags,
          updated: lesson.updated,
          wordCount: lesson.wordCount,
        },
        track: {
          id: lesson.track,
          title: track?.title ?? lesson.track,
          thinkers: track?.thinkers ?? [],
          moduleTitle: moduleTitle(track, lesson.module),
          position: position + 1,
          lessons: lessons.length,
        },
        // A locked lesson sells itself with its title, summary, objectives and credits; never its body or quiz.
        body: locked ? null : lesson.markdown,
        quiz: locked ? null : lesson.quiz.map(({ question, options }) => ({ question, options })),
        lastQuiz: answers && row ? toQuizResult(me, lesson, answers, row, false) : null,
        previous: previous ? toLessonSummary(me.tier, previous, rows.get(previous.id)) : null,
        next: next ? toLessonSummary(me.tier, next, rows.get(next.id)) : null,
        progress: toLessonProgress(me.tier, lesson, row),
        bookmarked: store.bookmarks.has(me.id, lesson.id),
        note: note ? toNote(note) : null,
      };
      return ok(c, body);
    });

    function toQuizResult(
      me: User,
      lesson: LoadedLesson,
      answers: number[],
      row: ProgressRow,
      firstPass: boolean,
    ): QuizResult {
      const graded = gradeQuiz(lesson, answers);
      return {
        lessonId: lesson.id,
        score: graded.score,
        total: graded.total,
        passed: graded.passed,
        firstPass,
        bestScore: row.quiz_best_score ?? graded.score,
        attempts: row.quiz_attempts,
        questions: graded.questions,
        progress: toLessonProgress(me.tier, lesson, row),
      };
    }

    app.post('/api/learning/lessons/:trackId/:slug/start', requireAuth, writes, (c) => {
      const me = authUser(c);
      const lesson = openLessonOf(c);
      const row = store.progress.start(me.id, lesson, nowIso());
      return ok(c, toLessonProgress(me.tier, lesson, row));
    });

    app.post('/api/learning/lessons/:trackId/:slug/complete', requireAuth, writes, (c) => {
      const me = authUser(c);
      const lesson = openLessonOf(c);
      const now = nowIso();
      const lessons = content.lessonsOfTrack(lesson.track);

      const { row, firstTime } = store.progress.complete(me.id, lesson, now);
      const rows = store.progress.forTrack(me.id, lesson.track);
      const trackCompleted = isTrackComplete(lessons, rows) && store.tracks.markCompleted(me.id, lesson.track, now);

      // Everything is committed: announce it. Repeats are announced too, marked as such, so nothing is awarded twice.
      bus.emit('lesson.completed', { userId: me.id, lessonId: lesson.id, trackId: lesson.track, firstTime });
      if (trackCompleted) bus.emit('track.completed', { userId: me.id, trackId: lesson.track });
      if (firstTime || trackCompleted) announceProgress(me.id, { lessonId: lesson.id, trackId: lesson.track, state: 'completed', trackCompleted });

      const position = lessons.findIndex((entry) => entry.id === lesson.id);
      const next = position >= 0 ? lessons[position + 1] : undefined;
      const body: CompleteLessonResult = {
        progress: toLessonProgress(me.tier, lesson, row),
        firstTime,
        trackCompleted,
        trackProgress: trackProgress(lessons, rows, store.tracks.completion(me.id, lesson.track)),
        next: next ? toLessonSummary(me.tier, next, rows.get(next.id)) : null,
      };
      return ok(c, body);
    });

    app.post('/api/learning/lessons/:trackId/:slug/quiz', requireAuth, quizzes, async (c) => {
      const me = authUser(c);
      const lesson = openLessonOf(c);
      const { answers } = await parseBody(c, SubmitQuizSchema);
      if (lesson.quiz.length === 0) throw AppError.notFound('This lesson has no quiz');

      const issues = [];
      if (answers.length !== lesson.quiz.length) {
        issues.push({ path: ['answers'], message: `Answer all ${lesson.quiz.length} questions`, code: 'custom' });
      } else {
        for (const [index, answer] of answers.entries()) {
          if (answer >= (lesson.quiz[index]?.options.length ?? 0)) {
            issues.push({ path: ['answers', index], message: 'Choose one of the options', code: 'custom' });
          }
        }
      }
      const [firstIssue] = issues;
      if (firstIssue) throw AppError.badRequest(`answers: ${firstIssue.message}`, issues);

      const graded = gradeQuiz(lesson, answers);
      const { row, firstPass } = store.progress.recordQuiz(me.id, lesson, { answers, ...graded }, nowIso());

      if (graded.passed) {
        bus.emit('quiz.passed', {
          userId: me.id,
          lessonId: lesson.id,
          trackId: lesson.track,
          score: graded.score,
          total: graded.total,
          firstTime: firstPass,
        });
        if (firstPass) announceProgress(me.id, { lessonId: lesson.id, trackId: lesson.track, state: 'quiz-passed' });
      }
      return ok(c, toQuizResult(me, lesson, answers, row, firstPass));
    });

    // --- bookmarks -------------------------------------------------------------------------------------------

    app.put('/api/learning/lessons/:trackId/:slug/bookmark', requireAuth, saves, (c) => {
      const me = authUser(c);
      // A locked lesson can be saved for later: the bookmark shows only what the lesson page already shows.
      const lesson = lessonOf(c);
      if (store.bookmarks.add(me.id, lesson.id, nowIso())) {
        announceSaved(me.id, { lessonId: lesson.id, bookmarked: true });
      }
      const body: BookmarkState = { lessonId: lesson.id, bookmarked: true };
      return ok(c, body);
    });

    app.delete('/api/learning/lessons/:trackId/:slug/bookmark', requireAuth, saves, (c) => {
      const me = authUser(c);
      // By id, not by lookup: a bookmark on a lesson that has left the library must still be removable.
      const lessonId = lessonIdOf(c.req.param('trackId'), c.req.param('slug'));
      if (store.bookmarks.remove(me.id, lessonId)) {
        announceSaved(me.id, { lessonId, bookmarked: false });
      }
      const body: BookmarkState = { lessonId, bookmarked: false };
      return ok(c, body);
    });

    app.get('/api/learning/bookmarks', requireAuth, (c) => {
      const me = authUser(c);
      const query = parseQuery(c, PageQuerySchema);
      const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
      const page = toPage(store.bookmarks.page(me.id, before, query.limit + 1), query.limit, (last) => ({ id: last.id }));
      const rows = store.progress.forLessons(me.id, page.items.map((row) => row.lesson_id));
      const body: Page<SavedBookmark> = {
        items: page.items.map((row) => {
          const lesson = content.getLesson(row.lesson_id);
          return {
            lessonId: row.lesson_id,
            createdAt: row.created_at,
            lesson: lesson ? toLessonCard(content, me.tier, lesson, rows.get(lesson.id)) : null,
          };
        }),
        nextCursor: page.nextCursor,
      };
      return ok(c, body);
    });

    // --- notes -----------------------------------------------------------------------------------------------

    app.put('/api/learning/lessons/:trackId/:slug/note', requireAuth, saves, async (c) => {
      const me = authUser(c);
      const lesson = openLessonOf(c);
      const input = await parseBody(c, SaveNoteSchema);
      const note = toNote(store.notes.save(me.id, lesson.id, input.body, nowIso()));
      announceSaved(me.id, { lessonId: lesson.id, note: true });
      return ok(c, note);
    });

    app.delete('/api/learning/lessons/:trackId/:slug/note', requireAuth, saves, (c) => {
      const me = authUser(c);
      const lessonId = lessonIdOf(c.req.param('trackId'), c.req.param('slug'));
      if (store.notes.remove(me.id, lessonId)) {
        announceSaved(me.id, { lessonId, note: false });
      }
      return ok(c, {});
    });

    app.get('/api/learning/notes', requireAuth, (c) => {
      const me = authUser(c);
      const query = parseQuery(c, PageQuerySchema);
      const before = decodeCursor(query.cursor, z.object({ updatedAt: z.string(), lessonId: z.string() }));
      const page = toPage(store.notes.page(me.id, before, query.limit + 1), query.limit, (last) => ({
        updatedAt: last.updated_at,
        lessonId: last.lesson_id,
      }));
      const rows = store.progress.forLessons(me.id, page.items.map((row) => row.lesson_id));
      const body: Page<SavedNote> = {
        items: page.items.map((row) => {
          const lesson = content.getLesson(row.lesson_id);
          return { ...toNote(row), lesson: lesson ? toLessonCard(content, me.tier, lesson, rows.get(lesson.id)) : null };
        }),
        nextCursor: page.nextCursor,
      };
      return ok(c, body);
    });

    // --- what next -------------------------------------------------------------------------------------------

    app.get('/api/learning/continue', requireAuth, (c) => ok(c, continueLearning(content, store, authUser(c))));

    app.get('/api/learning/recommendations', requireAuth, (c) => {
      const me = authUser(c);
      const { limit } = parseQuery(c, RecommendationsQuerySchema);
      return ok(c, recommend(content, me, store.progress.forUser(me.id), limit));
    });

    app.get('/api/learning/paths', requireAuth, (c) => {
      const me = authUser(c);
      const rows = store.progress.forUser(me.id);
      const paths = LEARNING_PATHS.map((definition) => toLearningPath(content, definition, me.tier, rows)).filter(
        (path): path is LearningPath => path !== null,
      );
      return ok(c, paths);
    });

    // --- search ----------------------------------------------------------------------------------------------

    app.get('/api/search/lessons', requireAuth, searches, (c) => {
      const me = authUser(c);
      const query = parseQuery(c, LessonSearchQuerySchema);
      const terms = searchTerms(query.q);
      if (terms.length === 0 || query.q.length < 2) return ok(c, [] satisfies LessonSearchHit[]);

      const hits: LessonSearchHit[] = [];

      // Tracks whose name, tagline or credited thinkers contain every word (not when the search is narrowed to lessons).
      if (!query.track && !query.level) {
        for (const track of content.tracks) {
          if (hits.length >= MAX_TRACK_HITS) break;
          const haystack = `${track.title} ${track.tagline} ${(track.thinkers ?? []).join(' ')}`.toLowerCase();
          if (!terms.every((term) => haystack.includes(term))) continue;
          hits.push({
            kind: 'track',
            id: track.id,
            title: track.title,
            subtitle: `Track · ${track.lessons.length} ${track.lessons.length === 1 ? 'lesson' : 'lessons'}`,
            url: trackPath(track.id),
            trackId: track.id,
            trackTitle: track.title,
            snippet: track.tagline,
            level: null,
            minutes: track.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
            locked: false,
            state: null,
          });
        }
      }

      const matches = search.find(terms, { trackId: query.track, level: query.level, limit: query.limit });
      const rows = store.progress.forLessons(me.id, matches.map((match) => match.lessonId));
      for (const match of matches) {
        // The index can be a moment behind a reload: skip anything that is no longer published.
        const lesson = content.getLesson(match.lessonId);
        if (!lesson) continue;
        const summary = toLessonSummary(me.tier, lesson, rows.get(lesson.id));
        const trackTitle = content.getTrack(lesson.track)?.title ?? lesson.track;
        hits.push({
          kind: 'lesson',
          id: lesson.id,
          title: lesson.title,
          subtitle: `${trackTitle} · ${LESSON_LEVEL_LABELS[lesson.level]} · ${lesson.minutes} min`,
          url: lessonPath(lesson.id),
          trackId: lesson.track,
          trackTitle,
          // The body of a locked lesson never leaves the server, not even as a search snippet.
          snippet: summary.locked ? lesson.summary : match.snippet,
          level: lesson.level,
          minutes: lesson.minutes,
          locked: summary.locked,
          state: summary.state,
        });
      }
      return ok(c, hits.slice(0, query.limit));
    });

    // --- stats -----------------------------------------------------------------------------------------------

    app.get('/api/learning/stats', requireAuth, (c) => {
      const me = authUser(c);
      const body: MyLearningStats = {
        userId: me.id,
        ...store.stats.forUser(me.id),
        bookmarks: store.bookmarks.count(me.id),
        notes: store.notes.count(me.id),
        week: { goal: me.settings.weeklyGoal, completed: store.progress.completedSince(me.id, weekStartIso()) },
      };
      return ok(c, body);
    });

    app.get('/api/users/:userId/learning-stats', requireAuth, (c) => {
      const user = users.getById(c.req.param('userId'));
      if (!user || user.status !== 'active') throw AppError.notFound('Member not found');
      const { lessonsCompleted, tracksCompleted, minutesLearned } = store.stats.forUser(user.id);
      const body: PublicLearningStats = { userId: user.id, lessonsCompleted, tracksCompleted, minutesLearned };
      return ok(c, body);
    });

    ctx.stats.register('learning', () => store.stats.platform(isoFromNow(-WEEK_MS)));
  },

  seed(ctx) {
    seedLearning(ctx, createStore(ctx.db));
  },
});
