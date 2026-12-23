import {
  ACTIVITY_WEEKS,
  BADGES,
  XP_RULES,
  addUtcDays,
  getBadge,
  leaderboardRange,
  levelForXp,
  levelProgress,
  levelTitle,
  utcDay,
  utcWeekStart,
  xpReasonLabel,
  type ActivityCalendar,
  type ActivityDay,
  type BadgeDefinition,
  type BadgeEarnedMessage,
  type BadgeList,
  type BadgeMetrics,
  type BadgeStatus,
  type EarnedBadge,
  type GamificationSummary,
  type GoalReachedMessage,
  type Leaderboard,
  type LeaderboardEntry,
  type LeaderboardMember,
  type LeaderboardPeriod,
  type LevelUpMessage,
  type StreakInfo,
  type UserBadges,
  type WeeklyGoal,
  type XpAwardedMessage,
  type XpEntry,
  type XpReason,
  GAMIFICATION_REALTIME,
} from '@guild/shared/gamification';
import type { Page } from '@guild/shared';
import type { LessonRename } from '@guild/shared/learning';
import { z } from 'zod';
import { type Ctx, type PageQuery, type User, decodeCursor, newId, toPage } from '../../core/index.ts';

/**
 * The gamification engine: every rule lives here, the module's `register` only wires it to events and routes.
 *
 * Storage
 *   gamification_xp_ledger    one row per award. UNIQUE (user_id, source_key) is the idempotency guarantee: the
 *                             same lesson, quiz, post or reaction can never be paid twice, however often its
 *                             event is replayed. A row with amount 0 is activity that counted towards badges but
 *                             earned no XP (a daily cap was reached, or a quiz was aced on a retake).
 *   gamification_lesson_days  which lessons a member completed on which UTC day (first time or revisit). Drives
 *                             streaks, the weekly goal and the activity calendar.
 *   gamification_streaks      the materialized streak of each member.
 *   gamification_badges       badges earned.
 *   gamification_lesson_renames  lesson renames that have been followed (see followLessonRenames).
 *
 * users.xp is always the sum of the member's ledger, users.level follows from it through the shared level
 * curve, and users.streak mirrors gamification_streaks.current. All three are written through ctx.users.
 *
 * Days are UTC days. A streak grows by one for every UTC day with at least one completed lesson and ends when a
 * whole UTC day passes without one; the hourly maintenance run sets every ended streak back to 0.
 */

const DAY_MS = 86_400_000;
/** How long a computed board is served. A member's own XP shows on their next look whatever its age. */
const LEADERBOARD_CACHE_MS = 30_000;
const MAINTENANCE_BATCH = 500;
const RECENT_XP = 8;
const LATEST_BADGES = 4;

interface LedgerRow {
  id: string;
  amount: number;
  reason: string;
  created_at: string;
}

interface StreakRow {
  current: number;
  longest: number;
  last_active_day: string | null;
}

interface RankRow {
  user_id: string;
  xp: number;
  rank: number;
}

interface Ranking {
  rows: RankRow[];
  byUser: Map<string, RankRow>;
  /** members who earned XP after the board was computed: it is recomputed before one of them reads it */
  outdatedFor: Set<string>;
  since: string | null;
  computedAt: number;
}

/**
 * XP per member since a UTC day (week and month boards), best first; ties go to whoever got there first.
 * It reads one range of the covering index on (day, user_id, amount, id), so its cost follows the XP earned in
 * the period, not the size of the ledger. Left to itself SQLite walks the whole ledger in user order to save the
 * GROUP BY a sort, which is why the index is named.
 */
export const PERIOD_RANKING_SQL = `
  WITH totals AS (
    SELECT l.user_id, SUM(l.amount) AS xp, MAX(l.id) AS last_id
      FROM gamification_xp_ledger l INDEXED BY gamification_xp_by_day
     WHERE l.day >= ? AND l.amount > 0
     GROUP BY l.user_id
  )
  SELECT t.user_id, t.xp, ROW_NUMBER() OVER (ORDER BY t.xp DESC, t.last_id ASC, t.user_id ASC) AS rank
    FROM totals t JOIN users u ON u.id = t.user_id
   WHERE u.status = 'active'
   ORDER BY rank`;

/** Lets requests that arrived in the meantime run before the next slice of a long job. */
const yieldToRequests = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

export interface AwardInput {
  userId: string;
  reason: XpReason;
  /** identifies the thing that earned the XP; a second award with the same key is ignored */
  sourceKey: string;
  /** overrides the rule's amount (0 records the activity without XP) */
  amount?: number;
  at?: Date;
}

export interface AwardResult {
  amount: number;
  newXp: number;
  newLevel: number;
  leveledUp: boolean;
}

export interface LessonInput {
  userId: string;
  lessonId: string;
  firstTime: boolean;
  at?: Date;
}

export interface MaintenanceReport {
  streaksEnded: number;
  badgesGranted: number;
}

export interface EngineOptions {
  /** how many members one slice of the maintenance run handles before it lets requests through */
  maintenanceBatch?: number;
}

export type Engine = ReturnType<typeof createEngine>;

const toXpEntry = (row: LedgerRow): XpEntry => ({
  id: row.id,
  amount: row.amount,
  reason: row.reason,
  label: xpReasonLabel(row.reason),
  createdAt: row.created_at,
});

const toMember = (user: User): LeaderboardMember => ({
  id: user.id,
  handle: user.handle,
  name: user.name,
  headline: user.headline,
  avatarUrl: user.avatarUrl,
  level: user.level,
});

export function createEngine(ctx: Ctx, options: EngineOptions = {}) {
  const { db, users, bus, realtime } = ctx;
  const log = ctx.log.child('gamification');
  const maintenanceBatch = options.maintenanceBatch ?? MAINTENANCE_BATCH;

  const rankings = new Map<LeaderboardPeriod, Ranking>();

  // --- XP ---------------------------------------------------------------------------------------------------

  /** Makes users.xp and users.level match the ledger. Returns the member's new totals. */
  function syncXp(userId: string): { xp: number; level: number } {
    const xp = db.get<{ total: number }>('SELECT COALESCE(SUM(amount), 0) AS total FROM gamification_xp_ledger WHERE user_id = ?', userId)?.total ?? 0;
    const level = levelForXp(xp);
    const user = users.getById(userId);
    if (user && (user.xp !== xp || user.level !== level)) users.update(userId, { xp, level });
    return { xp, level };
  }

  /**
   * Writes one ledger row without telling anyone: no totals, no events. Returns the XP actually granted, or
   * null when this source was already recorded. Capped reasons earn 0 once the day's cap is used up.
   */
  function record(input: AwardInput): number | null {
    const rule = XP_RULES[input.reason];
    const at = input.at ?? new Date();
    const day = utcDay(at);
    return db.transaction(() => {
      let amount = Math.max(0, Math.trunc(input.amount ?? rule.amount));
      if (amount > 0 && rule.dailyCap !== null) {
        const paid =
          db.get<{ n: number }>(
            'SELECT COUNT(*) AS n FROM gamification_xp_ledger WHERE user_id = ? AND day = ? AND reason = ? AND amount > 0',
            input.userId,
            day,
            input.reason,
          )?.n ?? 0;
        if (paid >= rule.dailyCap) amount = 0;
      }
      const inserted = db.run(
        `INSERT OR IGNORE INTO gamification_xp_ledger (id, user_id, amount, reason, source_key, day, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        newId(input.at ? at.getTime() : undefined),
        input.userId,
        amount,
        input.reason,
        input.sourceKey,
        day,
        at.toISOString(),
      );
      return inserted.changes > 0 ? amount : null;
    });
  }

  /**
   * Awards XP once per source: records it, brings the member's totals up to date, emits `xp.awarded` and tells
   * the member's open tabs. Returns null when nothing was awarded (a replay, an unknown or suspended member,
   * or activity that earned 0 XP).
   */
  function award(input: AwardInput): AwardResult | null {
    const user = users.getById(input.userId);
    if (!user || user.status !== 'active') return null;

    const amount = record(input);
    if (amount === null || amount === 0) return null;

    // The cached boards stay for everyone else; the member who earned this sees it on their next look.
    for (const board of rankings.values()) board.outdatedFor.add(user.id);
    const { xp: newXp, level: newLevel } = syncXp(user.id);
    const leveledUp = newLevel > user.level;
    const result: AwardResult = { amount, newXp, newLevel, leveledUp };

    bus.emit('xp.awarded', { userId: user.id, amount, reason: input.reason, newXp, newLevel, leveledUp });
    const message: XpAwardedMessage = { amount, reason: input.reason, label: XP_RULES[input.reason].label, newXp, newLevel, leveledUp };
    realtime.publish(user.id, { type: GAMIFICATION_REALTIME.xpAwarded, data: message });
    if (leveledUp) {
      const levelUp: LevelUpMessage = { level: newLevel, title: levelTitle(newLevel), xp: newXp };
      realtime.publish(user.id, { type: GAMIFICATION_REALTIME.levelUp, data: levelUp });
      log.debug('level up', { userId: user.id, level: newLevel });
    }
    return result;
  }

  // --- streaks ----------------------------------------------------------------------------------------------

  const streakRow = (userId: string): StreakRow | undefined =>
    db.get<StreakRow>('SELECT current, longest, last_active_day FROM gamification_streaks WHERE user_id = ?', userId);

  function writeStreak(userId: string, current: number, longest: number, lastActiveDay: string | null): void {
    db.run(
      `INSERT INTO gamification_streaks (user_id, current, longest, last_active_day, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET current = excluded.current, longest = excluded.longest,
         last_active_day = excluded.last_active_day, updated_at = excluded.updated_at`,
      userId,
      current,
      longest,
      lastActiveDay,
      new Date().toISOString(),
    );
  }

  /** Tells the rest of the system about a streak that changed. */
  function publishStreak(userId: string, streak: number): void {
    const user = users.getById(userId);
    if (!user) return;
    if (user.streak !== streak) users.update(userId, { streak });
    bus.emit('streak.updated', { userId, streak });
  }

  /** Counts a day with a completed lesson towards the streak. Returns the new streak when it changed. */
  function extendStreak(userId: string, day: string): number | null {
    const row = streakRow(userId);
    // Already counted, or an event that arrived out of order for an earlier day.
    if (row?.last_active_day && row.last_active_day >= day) return null;
    const continues = row?.last_active_day === addUtcDays(day, -1) && row.current > 0;
    const current = continues ? row.current + 1 : 1;
    writeStreak(userId, current, Math.max(row?.longest ?? 0, current), day);
    return current;
  }

  /** The streak as it stands on `today`: a streak whose last day is before yesterday has ended. */
  function streakInfo(userId: string, today: string): StreakInfo {
    const row = streakRow(userId);
    const last = row?.last_active_day ?? null;
    const alive = last !== null && last >= addUtcDays(today, -1);
    return { current: alive ? (row?.current ?? 0) : 0, longest: row?.longest ?? 0, lastActiveDay: last, activeToday: last === today };
  }

  /** Recomputes a member's streak from their lesson days (used after history was written directly). */
  function rebuildStreak(userId: string, today: string): StreakInfo {
    const days = db
      .all<{ day: string }>('SELECT DISTINCT day FROM gamification_lesson_days WHERE user_id = ? ORDER BY day', userId)
      .map((row) => row.day);
    let longest = 0;
    let run = 0;
    let previous: string | null = null;
    for (const day of days) {
      run = previous !== null && addUtcDays(previous, 1) === day ? run + 1 : 1;
      longest = Math.max(longest, run);
      previous = day;
    }
    const alive = previous !== null && previous >= addUtcDays(today, -1);
    const current = alive ? run : 0;
    writeStreak(userId, current, longest, previous);
    const user = users.getById(userId);
    if (user && user.streak !== current) users.update(userId, { streak: current });
    return { current, longest, lastActiveDay: previous, activeToday: previous === today };
  }

  // --- weekly goal and calendar -----------------------------------------------------------------------------

  function weeklyGoal(user: User, today: string): WeeklyGoal {
    const weekStart = utcWeekStart(today);
    const weekEnd = addUtcDays(weekStart, 6);
    const completed =
      db.get<{ n: number }>(
        'SELECT COUNT(DISTINCT lesson_id) AS n FROM gamification_lesson_days WHERE user_id = ? AND day BETWEEN ? AND ?',
        user.id,
        weekStart,
        weekEnd,
      )?.n ?? 0;
    const goal = user.settings.weeklyGoal;
    return { goal, completed, reached: completed >= goal, weekStart, weekEnd };
  }

  function calendar(userId: string, today: string): ActivityCalendar {
    const start = addUtcDays(utcWeekStart(today), -7 * (ACTIVITY_WEEKS - 1));
    const lessons = new Map(
      db
        .all<{ day: string; n: number }>(
          'SELECT day, COUNT(*) AS n FROM gamification_lesson_days WHERE user_id = ? AND day BETWEEN ? AND ? GROUP BY day',
          userId,
          start,
          today,
        )
        .map((row) => [row.day, row.n]),
    );
    const xp = new Map(
      db
        .all<{ day: string; xp: number }>(
          'SELECT day, SUM(amount) AS xp FROM gamification_xp_ledger WHERE user_id = ? AND day BETWEEN ? AND ? GROUP BY day',
          userId,
          start,
          today,
        )
        .map((row) => [row.day, row.xp]),
    );
    const days: ActivityDay[] = [];
    for (let day = start; day <= today; day = addUtcDays(day, 1)) {
      days.push({ date: day, lessons: lessons.get(day) ?? 0, xp: xp.get(day) ?? 0 });
    }
    return { start, end: today, days };
  }

  // --- lessons ----------------------------------------------------------------------------------------------

  /**
   * A completed lesson: counts the day towards the streak and the weekly goal (first time or revisit), and
   * awards XP the first time only. Safe to replay.
   */
  function recordLesson(input: LessonInput): void {
    const user = users.getById(input.userId);
    if (!user || user.status !== 'active') return;
    const at = input.at ?? new Date();
    const day = utcDay(at);

    const weekStart = utcWeekStart(day);
    const countedThisWeek =
      db.get<{ n: number }>(
        'SELECT COUNT(*) AS n FROM gamification_lesson_days WHERE user_id = ? AND lesson_id = ? AND day BETWEEN ? AND ?',
        user.id,
        input.lessonId,
        weekStart,
        addUtcDays(weekStart, 6),
      )?.n ?? 0;
    const logged = db.run(
      'INSERT OR IGNORE INTO gamification_lesson_days (user_id, day, lesson_id, created_at) VALUES (?, ?, ?, ?)',
      user.id,
      day,
      input.lessonId,
      at.toISOString(),
    );
    if (logged.changes > 0) {
      const streak = extendStreak(user.id, day);
      if (streak !== null) publishStreak(user.id, streak);

      const goal = weeklyGoal(user, day);
      // Exactly on the lesson that completes the goal (a lesson that already counted this week does not
      // announce it again), and only for the current week.
      if (countedThisWeek === 0 && goal.completed === goal.goal && day === utcDay()) {
        const message: GoalReachedMessage = { goal: goal.goal, completed: goal.completed };
        realtime.publish(user.id, { type: GAMIFICATION_REALTIME.goalReached, data: message });
      }
    }
    if (input.firstTime) award({ userId: user.id, reason: 'lesson', sourceKey: `lesson:${input.lessonId}`, at: input.at });
    evaluateBadges(user.id, at);
  }

  // --- badges -----------------------------------------------------------------------------------------------

  function metricsOf(user: User, now: Date): BadgeMetrics {
    const counts = new Map(
      db
        .all<{ reason: string; n: number }>('SELECT reason, COUNT(*) AS n FROM gamification_xp_ledger WHERE user_id = ? GROUP BY reason', user.id)
        .map((row) => [row.reason, row.n]),
    );
    const count = (reason: XpReason): number => counts.get(reason) ?? 0;
    return {
      lessons: count('lesson'),
      longestStreak: streakRow(user.id)?.longest ?? 0,
      tracks: count('track'),
      quizzes: count('quiz'),
      perfectQuizzes: count('quiz_perfect'),
      posts: count('post'),
      comments: count('comment'),
      reactionsReceived: count('reaction'),
      tenureDays: Math.max(0, Math.floor((now.getTime() - Date.parse(user.createdAt)) / DAY_MS)),
    };
  }

  const earnedRows = (userId: string): { badge_id: string; earned_at: string }[] =>
    db.all<{ badge_id: string; earned_at: string }>(
      'SELECT badge_id, earned_at FROM gamification_badges WHERE user_id = ? ORDER BY earned_at DESC, badge_id',
      userId,
    );

  function grant(userId: string, badge: BadgeDefinition, at: Date, silent: boolean): boolean {
    const earnedAt = at.toISOString();
    const inserted = db.run('INSERT OR IGNORE INTO gamification_badges (user_id, badge_id, earned_at) VALUES (?, ?, ?)', userId, badge.id, earnedAt);
    if (inserted.changes === 0) return false;
    if (!silent) {
      bus.emit('badge.earned', { userId, badgeId: badge.id, badgeName: badge.name });
      const message: BadgeEarnedMessage = { badge: { ...badge, earnedAt } };
      realtime.publish(userId, { type: GAMIFICATION_REALTIME.badgeEarned, data: message });
    }
    return true;
  }

  /** Grants every badge whose criteria the member now meets. Returns the badges that are new. */
  function evaluateBadges(userId: string, now: Date = new Date(), options: { silent?: boolean } = {}): BadgeDefinition[] {
    const user = users.getById(userId);
    if (!user || user.status !== 'active') return [];
    const have = new Set(earnedRows(userId).map((row) => row.badge_id));
    if (have.size >= BADGES.length) return [];
    const metrics = metricsOf(user, now);
    const granted: BadgeDefinition[] = [];
    for (const badge of BADGES) {
      if (have.has(badge.id) || metrics[badge.metric] < badge.threshold) continue;
      if (grant(userId, badge, now, options.silent === true)) granted.push(badge);
    }
    return granted;
  }

  function toEarned(rows: { badge_id: string; earned_at: string }[]): EarnedBadge[] {
    const earned: EarnedBadge[] = [];
    for (const row of rows) {
      // A badge that was retired from the catalog is simply no longer shown.
      const badge = getBadge(row.badge_id);
      if (badge) earned.push({ ...badge, earnedAt: row.earned_at });
    }
    return earned;
  }

  function badgeList(user: User, now: Date = new Date()): BadgeList {
    const earnedAt = new Map(earnedRows(user.id).map((row) => [row.badge_id, row.earned_at]));
    const metrics = metricsOf(user, now);
    const badges: BadgeStatus[] = BADGES.map((badge) => {
      const at = earnedAt.get(badge.id) ?? null;
      const current = at !== null ? badge.threshold : Math.min(badge.threshold, metrics[badge.metric]);
      return { ...badge, earned: at !== null, earnedAt: at, progress: { current, target: badge.threshold, ratio: current / badge.threshold } };
    });
    return { badges, earned: badges.filter((badge) => badge.earned).length, total: badges.length };
  }

  function userBadges(userId: string): UserBadges {
    return { userId, earned: toEarned(earnedRows(userId)), total: BADGES.length };
  }

  // --- the member's own view ---------------------------------------------------------------------------------

  function summary(user: User, now: Date = new Date()): GamificationSummary {
    const today = utcDay(now);
    const cal = calendar(user.id, today);
    const todayCell = cal.days[cal.days.length - 1];
    const earned = toEarned(earnedRows(user.id));
    const recent = db.all<LedgerRow>(
      'SELECT id, amount, reason, created_at FROM gamification_xp_ledger WHERE user_id = ? AND amount > 0 ORDER BY id DESC LIMIT ?',
      user.id,
      RECENT_XP,
    );
    return {
      xp: user.xp,
      level: levelProgress(user.xp),
      streak: streakInfo(user.id, today),
      weeklyGoal: weeklyGoal(user, today),
      today: { date: today, lessons: todayCell?.lessons ?? 0, xp: todayCell?.xp ?? 0 },
      calendar: cal,
      badges: { earned: earned.length, total: BADGES.length, latest: earned.slice(0, LATEST_BADGES) },
      recentXp: recent.map(toXpEntry),
    };
  }

  function xpHistory(userId: string, query: PageQuery): Page<XpEntry> {
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    const rows = db.all<LedgerRow>(
      `SELECT id, amount, reason, created_at FROM gamification_xp_ledger
        WHERE user_id = ? AND amount > 0 AND (? IS NULL OR id < ?)
        ORDER BY id DESC LIMIT ?`,
      userId,
      before,
      before,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    return { items: page.items.map(toXpEntry), nextCursor: page.nextCursor };
  }

  // --- leaderboards -----------------------------------------------------------------------------------------

  /**
   * Everyone with XP in the period, best first. Ties go to whoever got there first. The all-time board reads
   * users.xp (which mirrors the ledger); week and month sum the ledger rows of the period.
   *
   * A board is computed at most once per LEADERBOARD_CACHE_MS, however much XP is awarded meanwhile, with one
   * exception: a member who earned XP since then gets a fresh one, so their own points never look lost.
   */
  function ranking(period: LeaderboardPeriod, viewerId: string, now: Date): Ranking {
    const since = leaderboardRange(period, now).startsAt;
    const cached = rankings.get(period);
    const age = cached ? now.getTime() - cached.computedAt : -1;
    if (cached && cached.since === since && age >= 0 && age < LEADERBOARD_CACHE_MS && !cached.outdatedFor.has(viewerId)) return cached;
    const rows =
      since === null
        ? db.all<RankRow>(
            `SELECT id AS user_id, xp, ROW_NUMBER() OVER (ORDER BY xp DESC, id ASC) AS rank
               FROM users WHERE status = 'active' AND xp > 0 ORDER BY rank`,
          )
        : // Periods start at midnight UTC and every ledger row carries its UTC day.
          db.all<RankRow>(PERIOD_RANKING_SQL, utcDay(since));
    const fresh: Ranking = { rows, byUser: new Map(rows.map((row) => [row.user_id, row])), outdatedFor: new Set(), since, computedAt: now.getTime() };
    rankings.set(period, fresh);
    return fresh;
  }

  function leaderboard(me: User, period: LeaderboardPeriod, limit: number, now: Date = new Date()): Leaderboard {
    const board = ranking(period, me.id, now);
    const top = board.rows.slice(0, limit);
    const members = users.getMany(top.map((row) => row.user_id));
    const entries: LeaderboardEntry[] = [];
    for (const row of top) {
      const member = members.get(row.user_id);
      // Suspended or deleted since the ranking was computed.
      if (!member || member.status !== 'active') continue;
      entries.push({ rank: row.rank, xp: row.xp, member: toMember(member), isMe: member.id === me.id });
    }
    const mine = board.byUser.get(me.id);
    const ahead = mine && mine.rank > 1 ? board.rows[mine.rank - 2] : undefined;
    return {
      period,
      ...leaderboardRange(period, now),
      entries,
      me: {
        rank: mine?.rank ?? null,
        xp: mine?.xp ?? 0,
        xpToNextRank: mine && ahead ? Math.max(1, ahead.xp - mine.xp + 1) : null,
        member: toMember(me),
      },
      participants: board.rows.length,
    };
  }

  // --- maintenance ------------------------------------------------------------------------------------------

  /**
   * One slice of the housekeeping: up to a batch of ended streaks and, per membership badge, a batch of members
   * who are due it. `more` says a batch came back full, so there is probably work left.
   */
  function maintenanceSlice(now: Date): MaintenanceReport & { more: boolean } {
    const today = utcDay(now);
    const slice = { streaksEnded: 0, badgesGranted: 0, more: false };

    const ended = db.all<{ user_id: string; longest: number; last_active_day: string | null }>(
      'SELECT user_id, longest, last_active_day FROM gamification_streaks WHERE current > 0 AND last_active_day < ? LIMIT ?',
      addUtcDays(today, -1),
      maintenanceBatch,
    );
    for (const row of ended) {
      writeStreak(row.user_id, 0, row.longest, row.last_active_day);
      publishStreak(row.user_id, 0);
      slice.streaksEnded += 1;
    }
    let full = ended.length >= maintenanceBatch;

    for (const badge of BADGES) {
      if (badge.metric !== 'tenureDays') continue;
      const cutoff = new Date(now.getTime() - badge.threshold * DAY_MS).toISOString();
      const due = db.all<{ id: string }>(
        `SELECT u.id FROM users u
          WHERE u.status = 'active' AND u.created_at <= ?
            AND NOT EXISTS (SELECT 1 FROM gamification_badges b WHERE b.user_id = u.id AND b.badge_id = ?)
          LIMIT ?`,
        cutoff,
        badge.id,
        maintenanceBatch,
      );
      for (const row of due) if (grant(row.id, badge, now, false)) slice.badgesGranted += 1;
      full ||= due.length >= maintenanceBatch;
    }
    // A slice that changed nothing cannot be followed by one that does.
    slice.more = full && slice.streaksEnded + slice.badgesGranted > 0;
    return slice;
  }

  /**
   * Housekeeping that depends on the clock rather than on an event: streaks that ended because a UTC day passed
   * without a lesson go back to 0, and membership badges are granted when their anniversary arrives.
   *
   * One run finishes the whole job, so users.streak (what profiles and member cards show) is right for every
   * member after it. It works in slices and lets waiting requests run between them; `keepGoing` returning
   * false stops it after the current slice (the server is closing).
   */
  async function runMaintenance(now: Date = new Date(), keepGoing: () => boolean = () => true): Promise<MaintenanceReport> {
    const report: MaintenanceReport = { streaksEnded: 0, badgesGranted: 0 };
    for (;;) {
      const slice = maintenanceSlice(now);
      report.streaksEnded += slice.streaksEnded;
      report.badgesGranted += slice.badgesGranted;
      if (!slice.more) break;
      await yieldToRequests();
      if (!keepGoing()) break;
    }
    if (report.streaksEnded > 0 || report.badgesGranted > 0) log.info('maintenance', { ...report });
    return report;
  }

  // --- renamed lessons --------------------------------------------------------------------------------------

  /**
   * Moves what is stored under a lesson's former id to its current one: the ledger keys of its lesson, quiz and
   * perfect-quiz awards, and its lesson days. This is what keeps the ledger's promise across a rename: the
   * lesson was paid under the old key, so the new key is already taken and it cannot be paid again.
   *
   * A member who was paid under both ids (they redid the lesson before the rename was declared) keeps one award,
   * the larger, and their XP is brought back in line. Each rename is applied once: nothing is announced under a
   * former id afterwards. Returns the number of ledger rows and lesson days that moved.
   */
  function followLessonRenames(renames: readonly LessonRename[]): { renames: number; awards: number; days: number; corrected: number } {
    const result = { renames: 0, awards: 0, days: 0, corrected: 0 };
    if (renames.length === 0) return result;
    const applied = new Map(
      db
        .all<{ former_id: string; lesson_id: string }>('SELECT former_id, lesson_id FROM gamification_lesson_renames')
        .map((row) => [row.former_id, row.lesson_id]),
    );
    const pending = renames.filter((rename) => applied.get(rename.formerId) !== rename.lessonId);
    if (pending.length === 0) return result;
    result.renames = pending.length;

    const overpaid = new Set<string>();
    db.transaction(() => {
      for (const rename of pending) {
        db.run(
          `INSERT INTO gamification_lesson_renames (former_id, lesson_id, applied_at) VALUES (?, ?, NULL)
           ON CONFLICT (former_id) DO UPDATE SET lesson_id = excluded.lesson_id, applied_at = NULL`,
          rename.formerId,
          rename.lessonId,
        );
      }

      // One pass over the ledger finds every award of a renamed lesson. Their keys are "<kind>:<lesson id>".
      const awards = db.all<{ id: string; user_id: string; amount: number; source_key: string; lesson_id: string }>(
        `SELECT l.id, l.user_id, l.amount, l.source_key, r.lesson_id
           FROM gamification_xp_ledger l
           CROSS JOIN gamification_lesson_renames r ON r.former_id = substr(l.source_key, instr(l.source_key, ':') + 1)
          WHERE l.reason IN ('lesson', 'quiz', 'quiz_perfect') AND r.applied_at IS NULL
          ORDER BY l.id`,
      );
      for (const award of awards) {
        const key = `${award.source_key.slice(0, award.source_key.indexOf(':') + 1)}${award.lesson_id}`;
        const taken = db.get<{ id: string; amount: number }>(
          'SELECT id, amount FROM gamification_xp_ledger WHERE user_id = ? AND source_key = ?',
          award.user_id,
          key,
        );
        if (taken) {
          overpaid.add(award.user_id);
          db.run('DELETE FROM gamification_xp_ledger WHERE id = ?', taken.amount >= award.amount ? award.id : taken.id);
          if (taken.amount >= award.amount) continue;
        }
        db.run('UPDATE gamification_xp_ledger SET source_key = ? WHERE id = ?', key, award.id);
        result.awards += 1;
      }

      const pendingIds = 'SELECT former_id FROM gamification_lesson_renames WHERE applied_at IS NULL';
      result.days = db.run(
        `UPDATE OR IGNORE gamification_lesson_days
            SET lesson_id = (SELECT r.lesson_id FROM gamification_lesson_renames r WHERE r.former_id = gamification_lesson_days.lesson_id)
          WHERE lesson_id IN (${pendingIds})`,
      ).changes;
      // What is left is the same lesson on the same day under its old id.
      db.run(`DELETE FROM gamification_lesson_days WHERE lesson_id IN (${pendingIds})`);

      db.run('UPDATE gamification_lesson_renames SET applied_at = ? WHERE applied_at IS NULL', new Date().toISOString());
    });

    for (const userId of overpaid) syncXp(userId);
    result.corrected = overpaid.size;
    if (overpaid.size > 0) rankings.clear();
    log.info('Renamed lessons kept their XP awards and lesson days', { ...result });
    return result;
  }

  // --- admin counters ---------------------------------------------------------------------------------------

  function stats(now: Date = new Date()): Record<string, number> {
    const today = utcDay(now);
    const one = (sql: string, ...params: string[]): number => db.get<{ n: number }>(sql, ...params)?.n ?? 0;
    return {
      xpAwarded: one('SELECT COALESCE(SUM(amount), 0) AS n FROM gamification_xp_ledger'),
      xpAwardedToday: one('SELECT COALESCE(SUM(amount), 0) AS n FROM gamification_xp_ledger WHERE day = ?', today),
      badgesEarned: one('SELECT COUNT(*) AS n FROM gamification_badges'),
      activeStreaks: one('SELECT COUNT(*) AS n FROM gamification_streaks WHERE current > 0 AND last_active_day >= ?', addUtcDays(today, -1)),
      learnersThisWeek: one('SELECT COUNT(DISTINCT user_id) AS n FROM gamification_lesson_days WHERE day >= ?', utcWeekStart(today)),
    };
  }

  /** Marks a lesson as completed on the day of `at` without any side effect (writing history directly). */
  function recordLessonDay(userId: string, lessonId: string, at: Date): void {
    db.run(
      'INSERT OR IGNORE INTO gamification_lesson_days (user_id, day, lesson_id, created_at) VALUES (?, ?, ?, ?)',
      userId,
      utcDay(at),
      lessonId,
      at.toISOString(),
    );
  }

  /** After ledger rows were written with `record`: forget cached rankings and bring the member's totals up to date. */
  function refreshMember(userId: string, now: Date = new Date()): void {
    rankings.clear();
    syncXp(userId);
    rebuildStreak(userId, utcDay(now));
  }

  return {
    award,
    record,
    recordLesson,
    recordLessonDay,
    evaluateBadges,
    badgeList,
    userBadges,
    summary,
    xpHistory,
    leaderboard,
    runMaintenance,
    followLessonRenames,
    stats,
    refreshMember,
  };
}
