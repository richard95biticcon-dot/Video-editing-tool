import { z } from 'zod';

/**
 * Gamification contract: XP, levels, streaks, badges, leaderboards.
 *
 *   GET /api/gamification/me            -> GamificationSummary      (member)
 *   GET /api/gamification/badges        -> BadgeList                (member; own progress on every badge)
 *   GET /api/gamification/xp            -> Page<XpEntry>            (member; own XP history, newest first)
 *   GET /api/gamification/leaderboard   -> Leaderboard              (member; LeaderboardQuerySchema)
 *   GET /api/users/:userId/badges       -> UserBadges               (member; the badges another member earned)
 *
 * Realtime messages pushed to the member: "xp.awarded" (XpAwardedMessage), "level.up" (LevelUpMessage),
 * "badge.earned" (BadgeEarnedMessage) and "gamification.goal.reached" (GoalReachedMessage).
 *
 * Every day boundary in this file is a UTC day: streaks, daily caps, the weekly goal (Monday to Sunday),
 * the activity calendar and the leaderboard periods all roll over at 00:00 UTC, for every member alike.
 */

// ---------------------------------------------------------------------------
// Level curve — pure, used by the server (to store users.level) and by clients (to draw progress)
// ---------------------------------------------------------------------------

export const MAX_LEVEL = 100;

/**
 * Total XP needed to reach `level`. Level 1 starts at 0 XP; each level costs 50 XP more than the one before
 * (100 XP for level 2, 150 more for level 3, 200 more for level 4...), which gives 25 * (level - 1) * (level + 2).
 */
export function xpForLevel(level: number): number {
  const clamped = Math.min(MAX_LEVEL, Math.max(1, Math.trunc(level)));
  return 25 * (clamped - 1) * (clamped + 2);
}

/** The level a member with `xp` total XP is on (1 to MAX_LEVEL). The inverse of `xpForLevel`. */
export function levelForXp(xp: number): number {
  const total = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let level = Math.floor((Math.sqrt(9 + (4 * total) / 25) - 1) / 2);
  level = Math.min(MAX_LEVEL, Math.max(1, level));
  // Guard against floating point rounding at the exact thresholds.
  while (level < MAX_LEVEL && xpForLevel(level + 1) <= total) level += 1;
  while (level > 1 && xpForLevel(level) > total) level -= 1;
  return level;
}

export interface LevelProgress {
  level: number;
  /** the rank name of this level, e.g. "Practitioner" */
  title: string;
  /** total XP */
  xp: number;
  /** total XP at which this level started */
  levelStartXp: number;
  /** total XP at which the next level starts; null on the last level */
  nextLevelXp: number | null;
  /** XP earned inside this level */
  xpIntoLevel: number;
  /** XP this level takes from start to finish; 0 on the last level */
  xpForThisLevel: number;
  /** XP still needed for the next level; 0 on the last level */
  xpToNextLevel: number;
  /** 0 to 1 */
  ratio: number;
}

const LEVEL_TITLES: ReadonlyArray<readonly [fromLevel: number, title: string]> = [
  [75, 'Luminary'],
  [50, 'Grandmaster'],
  [35, 'Master'],
  [20, 'Strategist'],
  [10, 'Artisan'],
  [5, 'Practitioner'],
  [1, 'Apprentice'],
];

/** The rank a level belongs to. Ranks are cosmetic: they group levels into a handful of names. */
export function levelTitle(level: number): string {
  for (const [fromLevel, title] of LEVEL_TITLES) if (level >= fromLevel) return title;
  return 'Apprentice';
}

export function levelProgress(xp: number): LevelProgress {
  const total = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  const level = levelForXp(total);
  const levelStartXp = xpForLevel(level);
  if (level >= MAX_LEVEL) {
    return { level, title: levelTitle(level), xp: total, levelStartXp, nextLevelXp: null, xpIntoLevel: total - levelStartXp, xpForThisLevel: 0, xpToNextLevel: 0, ratio: 1 };
  }
  const nextLevelXp = xpForLevel(level + 1);
  const xpForThisLevel = nextLevelXp - levelStartXp;
  const xpIntoLevel = total - levelStartXp;
  return {
    level,
    title: levelTitle(level),
    xp: total,
    levelStartXp,
    nextLevelXp,
    xpIntoLevel,
    xpForThisLevel,
    xpToNextLevel: nextLevelXp - total,
    ratio: xpForThisLevel > 0 ? xpIntoLevel / xpForThisLevel : 1,
  };
}

// ---------------------------------------------------------------------------
// XP rules
// ---------------------------------------------------------------------------

export const XP_REASONS = ['lesson', 'quiz', 'quiz_perfect', 'track', 'onboarding', 'post', 'comment', 'reaction'] as const;
export type XpReason = (typeof XP_REASONS)[number];

export interface XpRule {
  /** XP for one award */
  amount: number;
  /** how many awards of this kind earn XP per UTC day; null for no cap. Past the cap the activity still counts towards badges. */
  dailyCap: number | null;
  /** how the award reads in the XP history and in toasts */
  label: string;
}

/**
 * What earns XP. Learning is the main road: a lesson with a perfect first quiz is worth 80 XP, while a whole
 * day of community activity is capped at 90 XP, so XP cannot be farmed by posting.
 */
export const XP_RULES: Readonly<Record<XpReason, XpRule>> = {
  lesson: { amount: 50, dailyCap: null, label: 'Lesson completed' },
  quiz: { amount: 20, dailyCap: null, label: 'Quiz passed' },
  quiz_perfect: { amount: 10, dailyCap: null, label: 'Perfect quiz score' },
  track: { amount: 200, dailyCap: null, label: 'Track completed' },
  onboarding: { amount: 50, dailyCap: null, label: 'Profile set up' },
  post: { amount: 10, dailyCap: 3, label: 'Post shared' },
  comment: { amount: 5, dailyCap: 6, label: 'Comment added' },
  reaction: { amount: 2, dailyCap: 15, label: 'Reaction received' },
};

export const isXpReason = (value: string): value is XpReason => (XP_REASONS as readonly string[]).includes(value);

/** The member-facing label of an XP reason; unknown reasons read as plain "XP earned". */
export const xpReasonLabel = (reason: string): string => (isXpReason(reason) ? XP_RULES[reason].label : 'XP earned');

// ---------------------------------------------------------------------------
// UTC days ("YYYY-MM-DD")
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** The UTC calendar day of a moment, as "YYYY-MM-DD". */
export function utcDay(at: Date | string | number = new Date()): string {
  return new Date(at).toISOString().slice(0, 10);
}

const dayToMs = (day: string): number => Date.parse(`${day}T00:00:00.000Z`);

/** `day` shifted by a number of days (negative for the past). */
export function addUtcDays(day: string, days: number): string {
  return utcDay(dayToMs(day) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function utcDaysBetween(from: string, to: string): number {
  return Math.round((dayToMs(to) - dayToMs(from)) / DAY_MS);
}

/** The Monday of the week `day` falls in. Weeks run Monday to Sunday. */
export function utcWeekStart(day: string): string {
  const weekday = new Date(dayToMs(day)).getUTCDay(); // 0 = Sunday
  return addUtcDays(day, -((weekday + 6) % 7));
}

/** The first day of the month `day` falls in. */
export const utcMonthStart = (day: string): string => `${day.slice(0, 7)}-01`;

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export const BADGE_CATEGORIES = [
  { id: 'learning', title: 'Learning', description: 'Lessons you have completed.' },
  { id: 'streaks', title: 'Streaks', description: 'Days in a row with a completed lesson.' },
  { id: 'tracks', title: 'Tracks', description: 'Tracks you have finished from first lesson to last.' },
  { id: 'quizzes', title: 'Quiz mastery', description: 'Quizzes passed, and passed without a mistake.' },
  { id: 'community', title: 'Community', description: 'What you have shared, and how members responded.' },
  { id: 'tenure', title: 'Membership', description: 'Time spent as a member.' },
] as const;
export type BadgeCategory = (typeof BADGE_CATEGORIES)[number]['id'];

export const BADGE_TIERS = ['bronze', 'silver', 'gold'] as const;
export type BadgeTier = (typeof BADGE_TIERS)[number];

export const BADGE_METRICS = [
  'lessons',
  'longestStreak',
  'tracks',
  'quizzes',
  'perfectQuizzes',
  'posts',
  'comments',
  'reactionsReceived',
  'tenureDays',
] as const;
export type BadgeMetric = (typeof BADGE_METRICS)[number];
export type BadgeMetrics = Record<BadgeMetric, number>;

/** Icon names the clients map to their icon set. */
export const BADGE_ICONS = [
  'footprints',
  'book-open',
  'library',
  'graduation-cap',
  'flame',
  'route',
  'map',
  'compass',
  'check',
  'target',
  'crosshair',
  'pen',
  'megaphone',
  'messages',
  'heart',
  'sparkles',
  'calendar',
  'medal',
  'crown',
] as const;
export type BadgeIcon = (typeof BADGE_ICONS)[number];

export interface BadgeDefinition {
  id: string;
  name: string;
  /** one sentence in the past tense, shown once the badge is earned */
  description: string;
  /** how to earn it, shown while it is still locked */
  criteria: string;
  category: BadgeCategory;
  tier: BadgeTier;
  icon: BadgeIcon;
  /** the number the badge watches... */
  metric: BadgeMetric;
  /** ...and the value at which it is earned */
  threshold: number;
}

/** The badge catalog. Ids are stored in the database: never rename or reuse one. */
export const BADGES: ReadonlyArray<BadgeDefinition> = [
  // Learning volume
  { id: 'first-lesson', name: 'First Step', description: 'Completed a first lesson.', criteria: 'Complete your first lesson.', category: 'learning', tier: 'bronze', icon: 'footprints', metric: 'lessons', threshold: 1 },
  { id: 'lessons-10', name: 'Finding Your Feet', description: 'Completed 10 lessons.', criteria: 'Complete 10 lessons.', category: 'learning', tier: 'bronze', icon: 'book-open', metric: 'lessons', threshold: 10 },
  { id: 'lessons-25', name: 'Steady Student', description: 'Completed 25 lessons.', criteria: 'Complete 25 lessons.', category: 'learning', tier: 'silver', icon: 'book-open', metric: 'lessons', threshold: 25 },
  { id: 'lessons-50', name: 'Well Read', description: 'Completed 50 lessons.', criteria: 'Complete 50 lessons.', category: 'learning', tier: 'silver', icon: 'library', metric: 'lessons', threshold: 50 },
  { id: 'lessons-100', name: 'Centurion', description: 'Completed 100 lessons.', criteria: 'Complete 100 lessons.', category: 'learning', tier: 'gold', icon: 'library', metric: 'lessons', threshold: 100 },
  { id: 'lessons-250', name: 'Walking Library', description: 'Completed 250 lessons.', criteria: 'Complete 250 lessons.', category: 'learning', tier: 'gold', icon: 'graduation-cap', metric: 'lessons', threshold: 250 },

  // Streaks
  { id: 'streak-3', name: 'Warming Up', description: 'Learned three days in a row.', criteria: 'Complete a lesson three days in a row.', category: 'streaks', tier: 'bronze', icon: 'flame', metric: 'longestStreak', threshold: 3 },
  { id: 'streak-7', name: 'Full Week', description: 'Learned seven days in a row.', criteria: 'Complete a lesson seven days in a row.', category: 'streaks', tier: 'silver', icon: 'flame', metric: 'longestStreak', threshold: 7 },
  { id: 'streak-30', name: 'Habit Formed', description: 'Learned 30 days in a row.', criteria: 'Complete a lesson 30 days in a row.', category: 'streaks', tier: 'gold', icon: 'flame', metric: 'longestStreak', threshold: 30 },
  { id: 'streak-100', name: 'Unshakeable', description: 'Learned 100 days in a row.', criteria: 'Complete a lesson 100 days in a row.', category: 'streaks', tier: 'gold', icon: 'crown', metric: 'longestStreak', threshold: 100 },

  // Tracks finished
  { id: 'track-1', name: 'Finisher', description: 'Finished a first track.', criteria: 'Complete every lesson of one track.', category: 'tracks', tier: 'bronze', icon: 'route', metric: 'tracks', threshold: 1 },
  { id: 'tracks-3', name: 'Triple Threat', description: 'Finished three tracks.', criteria: 'Complete three tracks.', category: 'tracks', tier: 'silver', icon: 'map', metric: 'tracks', threshold: 3 },
  { id: 'tracks-10', name: 'Generalist', description: 'Finished 10 tracks.', criteria: 'Complete 10 tracks.', category: 'tracks', tier: 'gold', icon: 'compass', metric: 'tracks', threshold: 10 },
  { id: 'tracks-25', name: 'Full-Stack Marketer', description: 'Finished 25 tracks.', criteria: 'Complete 25 tracks.', category: 'tracks', tier: 'gold', icon: 'crown', metric: 'tracks', threshold: 25 },

  // Quiz mastery
  { id: 'quiz-1', name: 'Checked', description: 'Passed a first quiz.', criteria: 'Pass your first quiz.', category: 'quizzes', tier: 'bronze', icon: 'check', metric: 'quizzes', threshold: 1 },
  { id: 'quizzes-25', name: 'Quiz Regular', description: 'Passed 25 quizzes.', criteria: 'Pass 25 quizzes.', category: 'quizzes', tier: 'silver', icon: 'check', metric: 'quizzes', threshold: 25 },
  { id: 'perfect-5', name: 'Sharp', description: 'Scored full marks on five quizzes.', criteria: 'Answer every question correctly on five quizzes.', category: 'quizzes', tier: 'silver', icon: 'target', metric: 'perfectQuizzes', threshold: 5 },
  { id: 'perfect-25', name: 'Flawless', description: 'Scored full marks on 25 quizzes.', criteria: 'Answer every question correctly on 25 quizzes.', category: 'quizzes', tier: 'gold', icon: 'crosshair', metric: 'perfectQuizzes', threshold: 25 },

  // Community contribution
  { id: 'post-1', name: 'Said Hello', description: 'Shared a first post.', criteria: 'Share your first post.', category: 'community', tier: 'bronze', icon: 'pen', metric: 'posts', threshold: 1 },
  { id: 'posts-10', name: 'Regular Voice', description: 'Shared 10 posts.', criteria: 'Share 10 posts.', category: 'community', tier: 'silver', icon: 'megaphone', metric: 'posts', threshold: 10 },
  { id: 'comments-25', name: 'Good Company', description: 'Added 25 comments to other discussions.', criteria: 'Add 25 comments.', category: 'community', tier: 'silver', icon: 'messages', metric: 'comments', threshold: 25 },
  { id: 'reactions-10', name: 'Struck a Chord', description: 'Received 10 reactions from other members.', criteria: 'Receive 10 reactions on your posts and comments.', category: 'community', tier: 'bronze', icon: 'heart', metric: 'reactionsReceived', threshold: 10 },
  { id: 'reactions-100', name: 'Crowd Favourite', description: 'Received 100 reactions from other members.', criteria: 'Receive 100 reactions on your posts and comments.', category: 'community', tier: 'gold', icon: 'sparkles', metric: 'reactionsReceived', threshold: 100 },

  // Tenure
  { id: 'tenure-30', name: 'One Month In', description: 'Has been a member for 30 days.', criteria: 'Be a member for 30 days.', category: 'tenure', tier: 'bronze', icon: 'calendar', metric: 'tenureDays', threshold: 30 },
  { id: 'tenure-180', name: 'Half a Year', description: 'Has been a member for 180 days.', criteria: 'Be a member for 180 days.', category: 'tenure', tier: 'silver', icon: 'medal', metric: 'tenureDays', threshold: 180 },
  { id: 'tenure-365', name: 'Full Circle', description: 'Has been a member for a full year.', criteria: 'Be a member for one year.', category: 'tenure', tier: 'gold', icon: 'medal', metric: 'tenureDays', threshold: 365 },
];

export const getBadge = (id: string): BadgeDefinition | undefined => BADGES.find((badge) => badge.id === id);

/** A badge as one member sees it: earned or not, and how far along they are. */
export interface BadgeStatus extends BadgeDefinition {
  earned: boolean;
  earnedAt: string | null;
  progress: {
    /** the member's value of the badge's metric, never above `target` */
    current: number;
    target: number;
    /** 0 to 1 */
    ratio: number;
  };
}

export interface EarnedBadge extends BadgeDefinition {
  earnedAt: string;
}

/** GET /api/gamification/badges */
export interface BadgeList {
  badges: BadgeStatus[];
  earned: number;
  total: number;
}

/** GET /api/users/:userId/badges — what another member has earned, newest first. Progress is private. */
export interface UserBadges {
  userId: string;
  earned: EarnedBadge[];
  /** how many badges exist */
  total: number;
}

export const UserIdParamSchema = z.object({ userId: z.string().min(1).max(64) });

// ---------------------------------------------------------------------------
// The member's own progress
// ---------------------------------------------------------------------------

export interface StreakInfo {
  /** consecutive UTC days with a completed lesson, counting today or yesterday as the latest; 0 once a day was missed */
  current: number;
  longest: number;
  /** the latest UTC day with a completed lesson */
  lastActiveDay: string | null;
  activeToday: boolean;
}

export interface WeeklyGoal {
  /** lessons per week the member chose (settings.weeklyGoal) */
  goal: number;
  /** distinct lessons completed this week */
  completed: number;
  reached: boolean;
  /** Monday and Sunday of the current UTC week */
  weekStart: string;
  weekEnd: string;
}

export interface ActivityDay {
  /** UTC day, "YYYY-MM-DD" */
  date: string;
  lessons: number;
  xp: number;
}

/** How many weeks the activity calendar covers, the current week included. */
export const ACTIVITY_WEEKS = 12;

export interface ActivityCalendar {
  /** the Monday the calendar starts on */
  start: string;
  /** today (UTC), the last day in `days` */
  end: string;
  /** every day from `start` to `end`, in order, including days without activity */
  days: ActivityDay[];
}

export interface XpEntry {
  id: string;
  amount: number;
  reason: string;
  label: string;
  createdAt: string;
}

/** GET /api/gamification/me */
export interface GamificationSummary {
  xp: number;
  level: LevelProgress;
  streak: StreakInfo;
  weeklyGoal: WeeklyGoal;
  today: { date: string; lessons: number; xp: number };
  calendar: ActivityCalendar;
  badges: { earned: number; total: number; latest: EarnedBadge[] };
  recentXp: XpEntry[];
}

// ---------------------------------------------------------------------------
// Leaderboards
// ---------------------------------------------------------------------------

export const LEADERBOARD_PERIODS = ['week', 'month', 'all'] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

export const LeaderboardQuerySchema = z.object({
  period: z.enum(LEADERBOARD_PERIODS, 'Choose week, month or all').default('week'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type LeaderboardQuery = z.infer<typeof LeaderboardQuerySchema>;

/** When a period started and when it ends (ISO timestamps); both null for "all". */
export function leaderboardRange(period: LeaderboardPeriod, now: Date | string | number = new Date()): { startsAt: string | null; endsAt: string | null } {
  if (period === 'all') return { startsAt: null, endsAt: null };
  const today = utcDay(now);
  if (period === 'week') {
    const start = utcWeekStart(today);
    return { startsAt: `${start}T00:00:00.000Z`, endsAt: `${addUtcDays(start, 7)}T00:00:00.000Z` };
  }
  const start = utcMonthStart(today);
  const next = new Date(dayToMs(start));
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { startsAt: `${start}T00:00:00.000Z`, endsAt: next.toISOString() };
}

export interface LeaderboardMember {
  id: string;
  handle: string;
  name: string;
  headline: string;
  avatarUrl: string | null;
  level: number;
}

export interface LeaderboardEntry {
  /** 1 is first place */
  rank: number;
  /** XP earned in the period */
  xp: number;
  member: LeaderboardMember;
  isMe: boolean;
}

/** GET /api/gamification/leaderboard */
export interface Leaderboard {
  period: LeaderboardPeriod;
  startsAt: string | null;
  endsAt: string | null;
  /** the top of the board, best first */
  entries: LeaderboardEntry[];
  /** the member asking, whether or not they are in `entries` */
  me: {
    /** null until the member has earned XP in the period */
    rank: number | null;
    xp: number;
    /** XP needed to move up one place; null in first place or without a rank */
    xpToNextRank: number | null;
    member: LeaderboardMember;
  };
  /** members with XP in the period */
  participants: number;
}

// ---------------------------------------------------------------------------
// Realtime messages
// ---------------------------------------------------------------------------

export const GAMIFICATION_REALTIME = {
  xpAwarded: 'xp.awarded',
  levelUp: 'level.up',
  badgeEarned: 'badge.earned',
  goalReached: 'gamification.goal.reached',
} as const;

export interface XpAwardedMessage {
  amount: number;
  reason: string;
  label: string;
  newXp: number;
  newLevel: number;
  leveledUp: boolean;
}

export interface LevelUpMessage {
  level: number;
  title: string;
  xp: number;
}

export interface BadgeEarnedMessage {
  badge: EarnedBadge;
}

export interface GoalReachedMessage {
  goal: number;
  completed: number;
}
