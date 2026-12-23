import { LeaderboardQuerySchema, UserIdParamSchema } from '@guild/shared/gamification';
import { lessonRenames } from '@guild/shared/learning';
import { AppError, PageQuerySchema, authUser, defineModule, ok, parseParams, parseQuery, requireAuth } from '../../core/index.ts';
import { createEngine } from './engine.ts';
import { seedDemoProgress } from './seed.ts';

const MAINTENANCE_INTERVAL_MS = 60 * 60_000;
const FIRST_MAINTENANCE_MS = 15_000;

/**
 * Gamification: XP, levels, streaks, badges and leaderboards.
 *
 * Nothing here is called by another module. XP is awarded by listening to what the other modules announce on
 * the event bus; the rules, the storage and the day boundaries (UTC) are documented in `engine.ts` and in
 * `@guild/shared/gamification`.
 */
export default defineModule({
  name: 'gamification',
  migrations: [
    {
      id: 'gamification-001-init',
      sql: `
        CREATE TABLE gamification_xp_ledger (
          id         TEXT PRIMARY KEY,
          user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          amount     INTEGER NOT NULL CHECK (amount >= 0),
          reason     TEXT NOT NULL,
          source_key TEXT NOT NULL,
          day        TEXT NOT NULL,
          created_at TEXT NOT NULL,
          UNIQUE (user_id, source_key)
        );
        CREATE INDEX gamification_xp_by_user ON gamification_xp_ledger (user_id, id);
        CREATE INDEX gamification_xp_by_user_day ON gamification_xp_ledger (user_id, day, reason);
        CREATE INDEX gamification_xp_by_time ON gamification_xp_ledger (created_at);

        CREATE TABLE gamification_lesson_days (
          user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          day        TEXT NOT NULL,
          lesson_id  TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, day, lesson_id)
        ) WITHOUT ROWID;
        CREATE INDEX gamification_lesson_days_by_day ON gamification_lesson_days (day, user_id);

        CREATE TABLE gamification_streaks (
          user_id         TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
          current         INTEGER NOT NULL DEFAULT 0,
          longest         INTEGER NOT NULL DEFAULT 0,
          last_active_day TEXT,
          updated_at      TEXT NOT NULL
        );
        CREATE INDEX gamification_streaks_running ON gamification_streaks (last_active_day) WHERE current > 0;

        CREATE TABLE gamification_badges (
          user_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          badge_id  TEXT NOT NULL,
          earned_at TEXT NOT NULL,
          PRIMARY KEY (user_id, badge_id)
        ) WITHOUT ROWID;
        CREATE INDEX gamification_badges_by_badge ON gamification_badges (badge_id);
      `,
    },
    {
      // The week and month leaderboards read one range of this index and nothing else (see PERIOD_RANKING_SQL).
      // It replaces the index on created_at, which no query uses any more.
      id: 'gamification-002-xp-by-day',
      sql: `
        CREATE INDEX gamification_xp_by_day ON gamification_xp_ledger (day, user_id, amount, id);
        DROP INDEX gamification_xp_by_time;
      `,
    },
    {
      // Lesson renames that have been followed (engine.followLessonRenames). applied_at is NULL only inside the
      // transaction that applies a rename.
      id: 'gamification-003-lesson-renames',
      sql: `
        CREATE TABLE gamification_lesson_renames (
          former_id  TEXT PRIMARY KEY,
          lesson_id  TEXT NOT NULL,
          applied_at TEXT
        ) WITHOUT ROWID;
      `,
    },
  ],

  register(app, ctx) {
    const { bus, users } = ctx;
    const log = ctx.log.child('gamification');
    const engine = createEngine(ctx);

    // --- XP from what the other modules announce --------------------------------------------------------------
    // Every award carries a source key, so an event that is delivered twice is paid once.

    bus.on('lesson.completed', ({ userId, lessonId, firstTime }) => {
      engine.recordLesson({ userId, lessonId, firstTime });
    });

    bus.on('quiz.passed', ({ userId, lessonId, score, total, firstTime }) => {
      if (firstTime) engine.award({ userId, reason: 'quiz', sourceKey: `quiz:${lessonId}` });
      if (total > 0 && score >= total) {
        // Full marks earn the bonus on the first pass only; acing a retake still counts towards the mastery badges.
        engine.award({ userId, reason: 'quiz_perfect', sourceKey: `quiz-perfect:${lessonId}`, amount: firstTime ? undefined : 0 });
      }
      engine.evaluateBadges(userId);
    });

    bus.on('track.completed', ({ userId, trackId }) => {
      engine.award({ userId, reason: 'track', sourceKey: `track:${trackId}` });
      engine.evaluateBadges(userId);
    });

    bus.on('user.onboarded', ({ userId }) => {
      engine.award({ userId, reason: 'onboarding', sourceKey: 'onboarding' });
      engine.evaluateBadges(userId);
    });

    bus.on('post.created', ({ userId, postId }) => {
      engine.award({ userId, reason: 'post', sourceKey: `post:${postId}` });
      engine.evaluateBadges(userId);
    });

    bus.on('comment.created', ({ userId, commentId }) => {
      engine.award({ userId, reason: 'comment', sourceKey: `comment:${commentId}` });
      engine.evaluateBadges(userId);
    });

    bus.on('reaction.added', ({ userId, targetType, targetId, targetAuthorId }) => {
      // The author of the post or comment earns the XP, never for reacting to their own work. The key holds the
      // member who reacted, so removing a reaction and adding it again pays nothing.
      if (userId === targetAuthorId) return;
      engine.award({ userId: targetAuthorId, reason: 'reaction', sourceKey: `reaction:${targetType}:${targetId}:${userId}` });
      engine.evaluateBadges(targetAuthorId);
    });

    // --- renamed lessons --------------------------------------------------------------------------------------
    // XP is keyed by lesson id. When the library says a lesson used to have another id, its awards and lesson
    // days follow it, at start-up and after every content reload, so a rename can never pay a lesson twice.

    const followRenames = (): void => {
      try {
        engine.followLessonRenames(lessonRenames(ctx.content.tracks).renames);
      } catch (err) {
        // Never a reason to refuse to start: it is reported, and the next load tries again.
        log.error('Following renamed lessons failed', { error: err });
      }
    };
    followRenames();
    ctx.onClose(ctx.content.onReload(followRenames));

    // --- routes -----------------------------------------------------------------------------------------------

    const reads = ctx.rateLimit({
      name: 'gamification.read',
      limit: 240,
      windowMs: 60_000,
      message: 'You are refreshing your progress very quickly. Please wait a moment.',
    });

    app.get('/api/gamification/me', requireAuth, reads, (c) => ok(c, engine.summary(authUser(c))));

    app.get('/api/gamification/badges', requireAuth, reads, (c) => ok(c, engine.badgeList(authUser(c))));

    app.get('/api/gamification/xp', requireAuth, reads, (c) => ok(c, engine.xpHistory(authUser(c).id, parseQuery(c, PageQuerySchema))));

    app.get('/api/gamification/leaderboard', requireAuth, reads, (c) => {
      const query = parseQuery(c, LeaderboardQuerySchema);
      return ok(c, engine.leaderboard(authUser(c), query.period, query.limit));
    });

    app.get('/api/users/:userId/badges', requireAuth, reads, (c) => {
      const { userId } = parseParams(c, UserIdParamSchema);
      const member = users.getById(userId);
      if (!member || member.status !== 'active') throw AppError.notFound('Member not found');
      return ok(c, engine.userBadges(member.id));
    });

    // --- clock-driven housekeeping ----------------------------------------------------------------------------

    let closing = false;
    const maintain = (): void => {
      engine.runMaintenance(new Date(), () => !closing).catch((err: unknown) => log.error('maintenance failed', { error: err }));
    };
    const first = setTimeout(maintain, FIRST_MAINTENANCE_MS);
    const every = setInterval(maintain, MAINTENANCE_INTERVAL_MS);
    first.unref();
    every.unref();
    ctx.onClose(() => {
      closing = true;
      clearTimeout(first);
      clearInterval(every);
    });

    ctx.stats.register('gamification', () => engine.stats());
  },

  seed(ctx) {
    seedDemoProgress(ctx, createEngine(ctx));
  },
});
