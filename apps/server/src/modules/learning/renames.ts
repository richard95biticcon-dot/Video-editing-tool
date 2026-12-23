import type { LessonRename } from '@guild/shared/learning';
import type { Db } from '../../core/index.ts';

/**
 * Keeps what members have on a lesson when its slug changes.
 *
 * Progress, notes and bookmarks are stored under the lesson's id ("<track>/<slug>"). A lesson that is renamed
 * lists its former slugs in the curriculum (`lessonRenames` in @guild/shared/learning); when the library loads,
 * everything stored under a former id moves to the current one, in one transaction. A rename is applied once:
 * a former id is no longer served, so nothing new can be stored under it afterwards.
 */

const PENDING = 'SELECT former_id FROM learning_lesson_renames WHERE applied_at IS NULL';

export interface RenamesFollowed {
  /** renames applied by this call (0 when every declared rename had been applied before) */
  renames: number;
  progress: number;
  notes: number;
  bookmarks: number;
}

export function followLessonRenames(db: Db, renames: readonly LessonRename[], now: string): RenamesFollowed {
  const result: RenamesFollowed = { renames: 0, progress: 0, notes: 0, bookmarks: 0 };
  if (renames.length === 0) return result;
  const applied = new Map(
    db.all<{ former_id: string; lesson_id: string }>('SELECT former_id, lesson_id FROM learning_lesson_renames').map((row) => [row.former_id, row.lesson_id]),
  );
  const pending = renames.filter((rename) => applied.get(rename.formerId) !== rename.lessonId);
  if (pending.length === 0) return result;
  result.renames = pending.length;

  db.transaction(() => {
    for (const rename of pending) {
      db.run(
        `INSERT INTO learning_lesson_renames (former_id, lesson_id, track_id, applied_at) VALUES (?, ?, ?, NULL)
         ON CONFLICT (former_id) DO UPDATE SET lesson_id = excluded.lesson_id, track_id = excluded.track_id, applied_at = NULL`,
        rename.formerId,
        rename.lessonId,
        rename.trackId,
      );
    }

    // Progress moves to the current id. A member who has a row under both (they opened the renamed lesson before
    // the rename was declared) keeps one row with the best of the two: the first start, the first completion and
    // the minutes credited for it, the first pass, the best score, every attempt.
    result.progress = db.run(
      `INSERT INTO learning_progress (user_id, lesson_id, track_id, started_at, last_viewed_at, completed_at, minutes,
                                      quiz_best_score, quiz_total, quiz_attempts, quiz_passed_at, quiz_last_answers)
       SELECT p.user_id, r.lesson_id, r.track_id, p.started_at, p.last_viewed_at, p.completed_at, p.minutes,
              p.quiz_best_score, p.quiz_total, p.quiz_attempts, p.quiz_passed_at, p.quiz_last_answers
         FROM learning_progress p CROSS JOIN learning_lesson_renames r ON r.former_id = p.lesson_id
        WHERE r.applied_at IS NULL
        ORDER BY p.started_at, p.lesson_id
       ON CONFLICT (user_id, lesson_id) DO UPDATE SET
         track_id = excluded.track_id,
         started_at = MIN(started_at, excluded.started_at),
         last_viewed_at = MAX(last_viewed_at, excluded.last_viewed_at),
         minutes = CASE WHEN completed_at IS NULL OR excluded.completed_at < completed_at THEN excluded.minutes ELSE minutes END,
         completed_at = COALESCE(MIN(completed_at, excluded.completed_at), completed_at, excluded.completed_at),
         quiz_best_score = COALESCE(MAX(quiz_best_score, excluded.quiz_best_score), quiz_best_score, excluded.quiz_best_score),
         quiz_total = COALESCE(quiz_total, excluded.quiz_total),
         quiz_attempts = quiz_attempts + excluded.quiz_attempts,
         quiz_passed_at = COALESCE(MIN(quiz_passed_at, excluded.quiz_passed_at), quiz_passed_at, excluded.quiz_passed_at),
         quiz_last_answers = COALESCE(quiz_last_answers, excluded.quiz_last_answers)`,
    ).changes;
    db.run(`DELETE FROM learning_progress WHERE lesson_id IN (${PENDING})`);

    // A note is never merged or dropped: where the member already wrote one on the renamed lesson, the earlier
    // note stays where it is and remains in their saved notes.
    result.notes = db.run(
      `UPDATE OR IGNORE learning_notes
          SET lesson_id = (SELECT r.lesson_id FROM learning_lesson_renames r WHERE r.former_id = learning_notes.lesson_id)
        WHERE lesson_id IN (${PENDING})`,
    ).changes;

    result.bookmarks = db.run(
      `UPDATE OR IGNORE learning_bookmarks
          SET lesson_id = (SELECT r.lesson_id FROM learning_lesson_renames r WHERE r.former_id = learning_bookmarks.lesson_id)
        WHERE lesson_id IN (${PENDING})`,
    ).changes;
    // What is left is a second bookmark on the same lesson.
    db.run(`DELETE FROM learning_bookmarks WHERE lesson_id IN (${PENDING})`);

    db.run('UPDATE learning_lesson_renames SET applied_at = ? WHERE applied_at IS NULL', now);
  });
  return result;
}

export interface DepartedLesson {
  lessonId: string;
  /** members with progress on it */
  members: number;
}

/** Of the given lesson ids, the ones members have progress on, most members first. */
export function lessonsWithProgress(db: Db, lessonIds: readonly string[]): DepartedLesson[] {
  if (lessonIds.length === 0) return [];
  return db
    .all<{ lesson_id: string; members: number }>(
      `SELECT lesson_id, COUNT(*) AS members FROM learning_progress
        WHERE lesson_id IN (SELECT value FROM json_each(?))
        GROUP BY lesson_id ORDER BY members DESC, lesson_id`,
      JSON.stringify(lessonIds),
    )
    .map((row) => ({ lessonId: row.lesson_id, members: row.members }));
}
