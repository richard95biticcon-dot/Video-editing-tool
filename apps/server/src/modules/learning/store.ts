import { type Db, type LoadedLesson, type Migration, newId } from '../../core/index.ts';

export const migrations: Migration[] = [
  {
    id: 'learning-001-progress',
    sql: `
      CREATE TABLE learning_progress (
        user_id           TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        lesson_id         TEXT NOT NULL,
        track_id          TEXT NOT NULL,
        started_at        TEXT NOT NULL,
        last_viewed_at    TEXT NOT NULL,
        completed_at      TEXT,
        -- reading time credited when the lesson was completed, so stats survive later edits to the lesson
        minutes           INTEGER NOT NULL DEFAULT 0,
        quiz_best_score   INTEGER,
        quiz_total        INTEGER,
        quiz_attempts     INTEGER NOT NULL DEFAULT 0,
        quiz_passed_at    TEXT,
        -- JSON array: the options chosen in the latest attempt
        quiz_last_answers TEXT,
        PRIMARY KEY (user_id, lesson_id)
      );
      CREATE INDEX learning_progress_by_track ON learning_progress (user_id, track_id);
      CREATE INDEX learning_progress_recent ON learning_progress (user_id, last_viewed_at);
      CREATE INDEX learning_progress_completed ON learning_progress (user_id, completed_at) WHERE completed_at IS NOT NULL;
      CREATE INDEX learning_progress_activity ON learning_progress (last_viewed_at);

      CREATE TABLE learning_track_completions (
        user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        track_id     TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        PRIMARY KEY (user_id, track_id)
      );
    `,
  },
  {
    id: 'learning-002-saved',
    sql: `
      CREATE TABLE learning_bookmarks (
        id         TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        lesson_id  TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (user_id, lesson_id)
      );
      CREATE INDEX learning_bookmarks_by_user ON learning_bookmarks (user_id, id);

      CREATE TABLE learning_notes (
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        lesson_id  TEXT NOT NULL,
        body       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, lesson_id)
      );
      CREATE INDEX learning_notes_recent ON learning_notes (user_id, updated_at, lesson_id);
    `,
  },
  {
    id: 'learning-003-search',
    sql: `
      CREATE VIRTUAL TABLE learning_search USING fts5 (
        lesson_id UNINDEXED,
        track_id UNINDEXED,
        level UNINDEXED,
        title,
        summary,
        tags,
        body,
        tokenize = 'porter unicode61 remove_diacritics 2'
      );
    `,
  },
  {
    // Renames that have been followed (see renames.ts). applied_at is NULL only inside the transaction that
    // applies a rename.
    id: 'learning-004-renames',
    sql: `
      CREATE TABLE learning_lesson_renames (
        former_id  TEXT PRIMARY KEY,
        lesson_id  TEXT NOT NULL,
        track_id   TEXT NOT NULL,
        applied_at TEXT
      ) WITHOUT ROWID;
    `,
  },
];

export interface ProgressRow {
  user_id: string;
  lesson_id: string;
  track_id: string;
  started_at: string;
  last_viewed_at: string;
  completed_at: string | null;
  minutes: number;
  quiz_best_score: number | null;
  quiz_total: number | null;
  quiz_attempts: number;
  quiz_passed_at: string | null;
  quiz_last_answers: string | null;
}

export interface BookmarkRow {
  id: string;
  lesson_id: string;
  created_at: string;
}

export interface NoteRow {
  lesson_id: string;
  body: string;
  created_at: string;
  updated_at: string;
}

const PROGRESS_COLUMNS =
  'user_id, lesson_id, track_id, started_at, last_viewed_at, completed_at, minutes, quiz_best_score, quiz_total, ' +
  'quiz_attempts, quiz_passed_at, quiz_last_answers';

export type ProgressMap = Map<string, ProgressRow>;

const byLesson = (rows: ProgressRow[]): ProgressMap => new Map(rows.map((row) => [row.lesson_id, row]));

/** Everything the learning module reads and writes in the database. Lesson content never lives here. */
export function createStore(db: Db) {
  const count = (sql: string, ...params: (string | number)[]): number => db.get<{ n: number }>(sql, ...params)?.n ?? 0;

  /** Makes sure the member has a progress row for the lesson and records that they looked at it. */
  const open = (userId: string, lesson: LoadedLesson, now: string): void => {
    db.run(
      `INSERT INTO learning_progress (user_id, lesson_id, track_id, started_at, last_viewed_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, lesson_id) DO UPDATE SET last_viewed_at = excluded.last_viewed_at, track_id = excluded.track_id`,
      userId,
      lesson.id,
      lesson.track,
      now,
      now,
    );
  };

  const one = (userId: string, lessonId: string): ProgressRow | undefined =>
    db.get<ProgressRow>(`SELECT ${PROGRESS_COLUMNS} FROM learning_progress WHERE user_id = ? AND lesson_id = ?`, userId, lessonId);

  const note = (userId: string, lessonId: string): NoteRow | undefined =>
    db.get<NoteRow>('SELECT lesson_id, body, created_at, updated_at FROM learning_notes WHERE user_id = ? AND lesson_id = ?', userId, lessonId);

  return {
    progress: {
      one,
      forUser: (userId: string): ProgressMap =>
        byLesson(db.all<ProgressRow>(`SELECT ${PROGRESS_COLUMNS} FROM learning_progress WHERE user_id = ?`, userId)),
      forTrack: (userId: string, trackId: string): ProgressMap =>
        byLesson(db.all<ProgressRow>(`SELECT ${PROGRESS_COLUMNS} FROM learning_progress WHERE user_id = ? AND track_id = ?`, userId, trackId)),
      forLessons: (userId: string, lessonIds: string[]): ProgressMap => {
        if (lessonIds.length === 0) return new Map();
        const marks = lessonIds.map(() => '?').join(', ');
        return byLesson(
          db.all<ProgressRow>(`SELECT ${PROGRESS_COLUMNS} FROM learning_progress WHERE user_id = ? AND lesson_id IN (${marks})`, userId, ...lessonIds),
        );
      },
      /** Most recently viewed first. */
      recent: (userId: string, limit: number): ProgressRow[] =>
        db.all<ProgressRow>(
          `SELECT ${PROGRESS_COLUMNS} FROM learning_progress WHERE user_id = ? ORDER BY last_viewed_at DESC, lesson_id LIMIT ?`,
          userId,
          limit,
        ),
      latestCompleted: (userId: string): ProgressRow | undefined =>
        db.get<ProgressRow>(
          `SELECT ${PROGRESS_COLUMNS} FROM learning_progress WHERE user_id = ? AND completed_at IS NOT NULL
            ORDER BY completed_at DESC, lesson_id LIMIT 1`,
          userId,
        ),

      /** Records that the member opened the lesson; returns the row. */
      start(userId: string, lesson: LoadedLesson, now: string): ProgressRow {
        open(userId, lesson, now);
        return one(userId, lesson.id) as ProgressRow;
      },

      /** Marks the lesson complete. `firstTime` is false when it already was. */
      complete(userId: string, lesson: LoadedLesson, now: string): { row: ProgressRow; firstTime: boolean } {
        return db.transaction(() => {
          open(userId, lesson, now);
          const changed = db.run(
            'UPDATE learning_progress SET completed_at = ?, minutes = ? WHERE user_id = ? AND lesson_id = ? AND completed_at IS NULL',
            now,
            lesson.minutes,
            userId,
            lesson.id,
          );
          return { row: one(userId, lesson.id) as ProgressRow, firstTime: changed.changes > 0 };
        });
      },

      /** Records a graded quiz attempt and keeps the best score. `firstPass` is true only for the first passing attempt. */
      recordQuiz(
        userId: string,
        lesson: LoadedLesson,
        attempt: { answers: number[]; score: number; total: number; passed: boolean },
        now: string,
      ): { row: ProgressRow; firstPass: boolean } {
        return db.transaction(() => {
          open(userId, lesson, now);
          const before = one(userId, lesson.id) as ProgressRow;
          const firstPass = attempt.passed && before.quiz_passed_at === null;
          db.run(
            `UPDATE learning_progress
                SET quiz_attempts = quiz_attempts + 1,
                    quiz_best_score = MAX(COALESCE(quiz_best_score, 0), :score),
                    quiz_total = :total,
                    quiz_last_answers = :answers,
                    quiz_passed_at = CASE WHEN :first_pass = 1 THEN :now ELSE quiz_passed_at END
              WHERE user_id = :user_id AND lesson_id = :lesson_id`,
            {
              score: attempt.score,
              total: attempt.total,
              answers: JSON.stringify(attempt.answers),
              first_pass: firstPass,
              now,
              user_id: userId,
              lesson_id: lesson.id,
            },
          );
          return { row: one(userId, lesson.id) as ProgressRow, firstPass };
        });
      },

      completedSince: (userId: string, sinceIso: string): number =>
        count('SELECT COUNT(*) AS n FROM learning_progress WHERE user_id = ? AND completed_at >= ?', userId, sinceIso),
    },

    tracks: {
      completions: (userId: string): Map<string, string> =>
        new Map(
          db
            .all<{ track_id: string; completed_at: string }>('SELECT track_id, completed_at FROM learning_track_completions WHERE user_id = ?', userId)
            .map((row) => [row.track_id, row.completed_at]),
        ),
      completion: (userId: string, trackId: string): string | null =>
        db.get<{ completed_at: string }>('SELECT completed_at FROM learning_track_completions WHERE user_id = ? AND track_id = ?', userId, trackId)
          ?.completed_at ?? null,
      /** Records the completion once; returns true only when this call recorded it. */
      markCompleted: (userId: string, trackId: string, now: string): boolean =>
        db.run('INSERT OR IGNORE INTO learning_track_completions (user_id, track_id, completed_at) VALUES (?, ?, ?)', userId, trackId, now).changes > 0,
    },

    bookmarks: {
      has: (userId: string, lessonId: string): boolean =>
        db.get('SELECT 1 AS found FROM learning_bookmarks WHERE user_id = ? AND lesson_id = ?', userId, lessonId) !== undefined,
      add: (userId: string, lessonId: string, now: string): boolean =>
        db.run('INSERT OR IGNORE INTO learning_bookmarks (id, user_id, lesson_id, created_at) VALUES (?, ?, ?, ?)', newId(), userId, lessonId, now)
          .changes > 0,
      remove: (userId: string, lessonId: string): boolean =>
        db.run('DELETE FROM learning_bookmarks WHERE user_id = ? AND lesson_id = ?', userId, lessonId).changes > 0,
      /** Newest first; `before` is the id of the last row of the previous page. */
      page: (userId: string, before: string | null, limit: number): BookmarkRow[] =>
        db.all<BookmarkRow>(
          `SELECT id, lesson_id, created_at FROM learning_bookmarks
            WHERE user_id = ? AND (? IS NULL OR id < ?)
            ORDER BY id DESC LIMIT ?`,
          userId,
          before,
          before,
          limit,
        ),
      count: (userId: string): number => count('SELECT COUNT(*) AS n FROM learning_bookmarks WHERE user_id = ?', userId),
    },

    notes: {
      get: note,
      save(userId: string, lessonId: string, body: string, now: string): NoteRow {
        db.run(
          `INSERT INTO learning_notes (user_id, lesson_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (user_id, lesson_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
          userId,
          lessonId,
          body,
          now,
          now,
        );
        return note(userId, lessonId) as NoteRow;
      },
      remove: (userId: string, lessonId: string): boolean =>
        db.run('DELETE FROM learning_notes WHERE user_id = ? AND lesson_id = ?', userId, lessonId).changes > 0,
      /** Most recently edited first; `before` is the position of the last row of the previous page. */
      page: (userId: string, before: { updatedAt: string; lessonId: string } | null, limit: number): NoteRow[] =>
        db.all<NoteRow>(
          `SELECT lesson_id, body, created_at, updated_at FROM learning_notes
            WHERE user_id = :user_id
              AND (:updated_at IS NULL OR updated_at < :updated_at OR (updated_at = :updated_at AND lesson_id > :lesson_id))
            ORDER BY updated_at DESC, lesson_id LIMIT :limit`,
          { user_id: userId, updated_at: before?.updatedAt ?? null, lesson_id: before?.lessonId ?? null, limit },
        ),
      count: (userId: string): number => count('SELECT COUNT(*) AS n FROM learning_notes WHERE user_id = ?', userId),
    },

    stats: {
      /** Counts that are a matter of record: they include lessons that have since left the library. */
      forUser(userId: string) {
        const row = db.get<{ completed: number; in_progress: number; minutes: number; passed: number; quiz_ratio: number | null }>(
          `SELECT COALESCE(SUM(completed_at IS NOT NULL), 0) AS completed,
                  COALESCE(SUM(completed_at IS NULL), 0) AS in_progress,
                  COALESCE(SUM(CASE WHEN completed_at IS NOT NULL THEN minutes ELSE 0 END), 0) AS minutes,
                  COALESCE(SUM(quiz_passed_at IS NOT NULL), 0) AS passed,
                  AVG(CASE WHEN quiz_attempts > 0 AND quiz_total > 0 THEN 1.0 * quiz_best_score / quiz_total END) AS quiz_ratio
             FROM learning_progress WHERE user_id = ?`,
          userId,
        );
        return {
          lessonsCompleted: row?.completed ?? 0,
          lessonsInProgress: row?.in_progress ?? 0,
          minutesLearned: row?.minutes ?? 0,
          quizzesPassed: row?.passed ?? 0,
          averageQuizScore: row?.quiz_ratio === null || row?.quiz_ratio === undefined ? null : Math.round(row.quiz_ratio * 100),
          tracksCompleted: count('SELECT COUNT(*) AS n FROM learning_track_completions WHERE user_id = ?', userId),
        };
      },
      platform(activeSinceIso: string): Record<string, number> {
        return {
          lessonsStarted: count('SELECT COUNT(*) AS n FROM learning_progress'),
          lessonsCompleted: count('SELECT COUNT(*) AS n FROM learning_progress WHERE completed_at IS NOT NULL'),
          quizzesPassed: count('SELECT COUNT(*) AS n FROM learning_progress WHERE quiz_passed_at IS NOT NULL'),
          tracksCompleted: count('SELECT COUNT(*) AS n FROM learning_track_completions'),
          activeLearners7d: count('SELECT COUNT(DISTINCT user_id) AS n FROM learning_progress WHERE last_viewed_at >= ?', activeSinceIso),
        };
      },
    },
  };
}

export type Store = ReturnType<typeof createStore>;
