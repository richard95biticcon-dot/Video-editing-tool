import { canAccessLesson } from '@guild/shared';
import { quizPassMark } from '@guild/shared/learning';
import { type Ctx, type LoadedLesson, type User, newId } from '../../core/index.ts';
import type { Store } from './store.ts';
import { isTrackComplete } from './views.ts';

/**
 * Demo learning history for the demo members created by `npm run seed` (see src/seed.ts): a few weeks of
 * completed lessons, quiz scores, a lesson in progress, bookmarks and one note each. Everything is written
 * straight to the database, without domain events, so seeding never awards XP or sends notifications twice.
 */

/** Handles of the demo members, with how many lessons each has finished in their first, second and third track. */
const DEMO_LEARNERS: { handle: string; finished: number[] }[] = [
  { handle: 'demo_admin', finished: [6, 3, 2] },
  { handle: 'maya_okafor', finished: [14, 7, 4] },
  { handle: 'leo_brandt', finished: [9, 5, 3] },
  { handle: 'priya_raman', finished: [16, 6, 5] },
  { handle: 'sam_whitfield', finished: [3, 2, 1] },
];

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const HISTORY_DAYS = 24;

const DEMO_NOTE = (lesson: LoadedLesson): string =>
  `Demo note: try the action step from "${lesson.title}" on one real page this week, write down the starting number first, and review it in two weeks.`;

export function seedLearning(ctx: Ctx, store: Store): void {
  const { db, content, users } = ctx;
  if (content.lessons.length === 0) return;

  for (const learner of DEMO_LEARNERS) {
    const user = users.getByHandle(learner.handle);
    if (!user) continue;
    // Safe to run twice: a member who already has learning history is left alone.
    if (db.get('SELECT 1 AS found FROM learning_progress WHERE user_id = ? LIMIT 1', user.id)) continue;
    db.transaction(() => seedLearner(ctx, store, user, learner.finished));
  }
}

function seedLearner(ctx: Ctx, store: Store, user: User, finished: number[]): void {
  const { db, content } = ctx;

  // The member's interests first, then the start of the library, so a small library still gets history.
  const trackIds = [...new Set([...user.settings.interests, ...content.tracks.map((track) => track.id)])]
    .filter((trackId) => content.lessonsOfTrack(trackId).some((lesson) => canAccessLesson(user.tier, lesson)))
    .slice(0, finished.length);

  // Plan the history: completed lessons in the order they would have happened, tracks interleaved by position.
  const openLessons = trackIds.map((trackId) => content.lessonsOfTrack(trackId).filter((lesson) => canAccessLesson(user.tier, lesson)));
  const queues = openLessons.map((lessons, index) => lessons.slice(0, finished[index] ?? 0));
  const completed: LoadedLesson[] = [];
  for (let position = 0; queues.some((queue) => queue.length > position); position++) {
    for (const queue of queues) {
      const lesson = queue[position];
      if (lesson) completed.push(lesson);
    }
  }
  // The lesson after the last finished one of the first track is the one in progress.
  const inProgress = openLessons[0]?.[queues[0]?.length ?? 0];
  if (completed.length === 0 && !inProgress) return;

  const insert = (lesson: LoadedLesson, row: { startedAt: string; viewedAt: string; completedAt: string | null; missed: boolean }): void => {
    const total = lesson.quiz.length;
    const graded = row.completedAt !== null && total > 0;
    // A near miss gets the first question wrong and the rest right.
    const answers = lesson.quiz.map((question, index) =>
      row.missed && index === 0 ? (question.answer + 1) % Math.max(question.options.length, 1) : question.answer,
    );
    const score = answers.filter((answer, index) => answer === lesson.quiz[index]?.answer).length;
    db.run(
      `INSERT OR IGNORE INTO learning_progress
         (user_id, lesson_id, track_id, started_at, last_viewed_at, completed_at, minutes,
          quiz_best_score, quiz_total, quiz_attempts, quiz_passed_at, quiz_last_answers)
       VALUES (:user_id, :lesson_id, :track_id, :started_at, :last_viewed_at, :completed_at, :minutes,
          :quiz_best_score, :quiz_total, :quiz_attempts, :quiz_passed_at, :quiz_last_answers)`,
      {
        user_id: user.id,
        lesson_id: lesson.id,
        track_id: lesson.track,
        started_at: row.startedAt,
        last_viewed_at: row.viewedAt,
        completed_at: row.completedAt,
        minutes: row.completedAt ? lesson.minutes : 0,
        quiz_best_score: graded ? score : null,
        quiz_total: graded ? total : null,
        quiz_attempts: graded ? 1 : 0,
        quiz_passed_at: graded && score >= quizPassMark(total) ? row.completedAt : null,
        quiz_last_answers: graded ? JSON.stringify(answers) : null,
      },
    );
  };

  const now = Date.now();
  const step = (HISTORY_DAYS * DAY_MS) / Math.max(completed.length, 1);
  completed.forEach((lesson, index) => {
    // Oldest first; the latest completion was about a day ago. Every fourth quiz is a near miss, for variety.
    const at = new Date(now - DAY_MS - (completed.length - 1 - index) * step).toISOString();
    insert(lesson, { startedAt: at, viewedAt: at, completedAt: at, missed: index % 4 === 3 });
  });
  if (inProgress) {
    insert(inProgress, {
      startedAt: new Date(now - 3 * HOUR_MS).toISOString(),
      viewedAt: new Date(now - HOUR_MS).toISOString(),
      completedAt: null,
      missed: false,
    });
  }

  // A finished track is recorded as such (only reachable in a very small library).
  const rows = store.progress.forUser(user.id);
  for (const trackId of trackIds) {
    if (isTrackComplete(content.lessonsOfTrack(trackId), rows)) store.tracks.markCompleted(user.id, trackId, new Date(now - DAY_MS).toISOString());
  }

  // Two bookmarks a little further along, and one note on the latest completed lesson.
  const ahead = trackIds
    .map((trackId) => content.lessonsOfTrack(trackId).find((lesson) => !rows.has(lesson.id)))
    .filter((lesson): lesson is LoadedLesson => lesson !== undefined)
    .slice(0, 2);
  ahead.forEach((lesson, index) => {
    const at = now - (index + 2) * DAY_MS;
    db.run(
      'INSERT OR IGNORE INTO learning_bookmarks (id, user_id, lesson_id, created_at) VALUES (?, ?, ?, ?)',
      newId(at),
      user.id,
      lesson.id,
      new Date(at).toISOString(),
    );
  });
  const noted = completed.at(-1);
  if (noted) {
    const at = new Date(now - 2 * DAY_MS).toISOString();
    db.run(
      'INSERT OR IGNORE INTO learning_notes (user_id, lesson_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      user.id,
      noted.id,
      DEMO_NOTE(noted),
      at,
      at,
    );
  }
}
