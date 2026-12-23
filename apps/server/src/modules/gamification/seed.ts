import { canAccessLesson } from '@guild/shared';
import type { Ctx, LoadedLesson, User } from '../../core/index.ts';
import type { Engine } from './engine.ts';

/**
 * Demo progress for the demo members that `npm run seed` creates, so a fresh development install shows levels,
 * streaks, badges, a filled activity calendar and a populated leaderboard. It only ever touches accounts on the
 * demo email domain, writes history directly (no events, so nobody is notified) and seeds each member once.
 */

const DEMO_EMAIL_DOMAIN = '@demo.example.com';
const SEEDED_SETTING = 'gamification.demoSeeded';
const DAY_MS = 86_400_000;
/** History stays inside the activity calendar (12 weeks). */
const MAX_DAYS_BACK = 76;

interface DemoProfile {
  lessons: number;
  /** days in a row up to today; 0 means the last lesson was a few days ago */
  streak: number;
  /** every n-th day of the streak has a second lesson; 0 for one lesson a day */
  doubleEvery: number;
  posts: number;
  comments: number;
  reactions: number;
}

/** Applied to the onboarded demo members in the order they were created. */
const PROFILES: DemoProfile[] = [
  { lessons: 18, streak: 4, doubleEvery: 0, posts: 4, comments: 9, reactions: 22 },
  { lessons: 46, streak: 12, doubleEvery: 2, posts: 11, comments: 27, reactions: 48 },
  { lessons: 27, streak: 6, doubleEvery: 3, posts: 3, comments: 12, reactions: 17 },
  { lessons: 33, streak: 0, doubleEvery: 0, posts: 5, comments: 26, reactions: 35 },
  { lessons: 6, streak: 2, doubleEvery: 0, posts: 1, comments: 3, reactions: 4 },
];

/** Gaps, in days, between the study days before the current streak: an irregular but believable rhythm. */
const RHYTHM = [1, 2, 1, 3, 1, 2, 4, 1, 1, 2];

/** The lessons a demo member would have reached: their interests first, then the rest of the library, by access. */
function lessonsFor(ctx: Ctx, user: User, count: number): LoadedLesson[] {
  const interests = new Set(user.settings.interests);
  const tracks = [...ctx.content.tracks].sort((a, b) => Number(interests.has(b.id)) - Number(interests.has(a.id)));
  const chosen: LoadedLesson[] = [];
  for (const track of tracks) {
    for (const lesson of track.lessons) {
      if (chosen.length >= count) return chosen;
      if (canAccessLesson(user.tier, lesson)) chosen.push(lesson);
    }
  }
  return chosen;
}

/** How many days ago each lesson was completed, oldest first. */
function scheduleFor(count: number, streak: number, doubleEvery: number): number[] {
  const offsets: number[] = [];
  const recent = Math.min(streak, count);
  for (let day = 0; day < recent; day++) offsets.push(day);
  if (doubleEvery > 0) {
    for (let day = 0; day < recent && offsets.length < count; day += doubleEvery) offsets.push(day);
  }
  // One missed day before the current streak, or a few days of silence when there is no streak.
  let offset = recent > 0 ? recent + 1 : 3;
  let step = 0;
  while (offsets.length < count) {
    offsets.push(Math.min(offset, MAX_DAYS_BACK));
    // Every third study day covers two lessons.
    if (step % 3 === 2 && offsets.length < count) offsets.push(Math.min(offset, MAX_DAYS_BACK));
    offset += RHYTHM[step % RHYTHM.length] ?? 1;
    step += 1;
  }
  return offsets.sort((a, b) => b - a);
}

interface DemoCompletion {
  lesson: LoadedLesson;
  at: Date;
  quizPassed: boolean;
  quizPerfect: boolean;
}

/**
 * The lessons the demo member has already finished according to the learning history in this database, oldest
 * first; null when there is none. `npm run seed` runs the learning seed before this one, and a dashboard that
 * says "2 lessons this week" in one card and "4 lessons this week" in the next reads as broken, so when that
 * history exists the demo XP, streak and weekly goal are built from the same completions. The table belongs to
 * another module: it is only read, only here in the demo seed, and its absence (this module seeded alone) is fine.
 */
function recordedCompletions(ctx: Ctx, user: User): DemoCompletion[] | null {
  let rows: { lesson_id: string; completed_at: string; quiz_best_score: number | null; quiz_total: number | null; quiz_passed_at: string | null }[];
  try {
    rows = ctx.db.all(
      `SELECT lesson_id, completed_at, quiz_best_score, quiz_total, quiz_passed_at FROM learning_progress
        WHERE user_id = ? AND completed_at IS NOT NULL ORDER BY completed_at`,
      user.id,
    );
  } catch {
    return null;
  }
  const completions: DemoCompletion[] = [];
  for (const row of rows) {
    const lesson = ctx.content.getLesson(row.lesson_id);
    const at = new Date(row.completed_at);
    if (!lesson || Number.isNaN(at.getTime())) continue;
    const total = row.quiz_total ?? 0;
    completions.push({ lesson, at, quizPassed: row.quiz_passed_at !== null, quizPerfect: total > 0 && row.quiz_best_score === total });
  }
  return completions.length > 0 ? completions : null;
}

/** An invented history for a demo member, used when no learning history is recorded. */
function inventedCompletions(ctx: Ctx, user: User, profile: DemoProfile, moment: (daysAgo: number, slot: number) => Date): DemoCompletion[] {
  const lessons = lessonsFor(ctx, user, profile.lessons);
  const offsets = scheduleFor(lessons.length, profile.streak, profile.doubleEvery);
  return lessons.map((lesson, index) => ({
    lesson,
    at: moment(offsets[index] ?? 0, index),
    quizPassed: lesson.quiz.length > 0,
    quizPerfect: lesson.quiz.length > 0 && index % 3 !== 2,
  }));
}

function seedMember(ctx: Ctx, engine: Engine, user: User, profile: DemoProfile, now: Date): void {
  const startOfToday = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  /** A moment during the working day `daysAgo` days back, never in the future. */
  const moment = (daysAgo: number, slot: number): Date =>
    new Date(Math.min(startOfToday - daysAgo * DAY_MS + (8 + ((slot * 5) % 12)) * 3_600_000 + slot * 1000, now.getTime() - (slot + 1) * 1000));

  const completions = recordedCompletions(ctx, user) ?? inventedCompletions(ctx, user, profile, moment);
  const firstDay = completions[0]?.at ?? moment(0, 0);
  engine.record({ userId: user.id, reason: 'onboarding', sourceKey: 'onboarding', at: new Date(firstDay.getTime() - 3_600_000) });

  const done = new Map<string, Date>();
  for (const { lesson, at, quizPassed, quizPerfect } of completions) {
    engine.recordLessonDay(user.id, lesson.id, at);
    engine.record({ userId: user.id, reason: 'lesson', sourceKey: `lesson:${lesson.id}`, at });
    if (quizPassed) engine.record({ userId: user.id, reason: 'quiz', sourceKey: `quiz:${lesson.id}`, at });
    if (quizPerfect) engine.record({ userId: user.id, reason: 'quiz_perfect', sourceKey: `quiz-perfect:${lesson.id}`, at });
    done.set(lesson.id, at);
  }

  for (const track of ctx.content.tracks) {
    if (track.lessons.length === 0 || !track.lessons.every((lesson) => done.has(lesson.id))) continue;
    const finishedAt = track.lessons.reduce((latest, lesson) => Math.max(latest, done.get(lesson.id)?.getTime() ?? 0), 0);
    engine.record({ userId: user.id, reason: 'track', sourceKey: `track:${track.id}`, at: new Date(finishedAt) });
  }

  // Community activity is spread out so the daily caps are respected, exactly as they would be for a real member.
  for (let n = 0; n < profile.posts; n++) {
    engine.record({ userId: user.id, reason: 'post', sourceKey: `demo:post:${n}`, at: moment(1 + n * 5, n) });
  }
  for (let n = 0; n < profile.comments; n++) {
    engine.record({ userId: user.id, reason: 'comment', sourceKey: `demo:comment:${n}`, at: moment(Math.floor(n / 2) * 3, n) });
  }
  for (let n = 0; n < profile.reactions; n++) {
    engine.record({ userId: user.id, reason: 'reaction', sourceKey: `demo:reaction:${n}`, at: moment(1 + Math.floor(n / 3) * 2, n) });
  }

  engine.refreshMember(user.id, now);
  engine.evaluateBadges(user.id, now, { silent: true });
}

export function seedDemoProgress(ctx: Ctx, engine: Engine, now: Date = new Date()): void {
  const seeded = new Set(ctx.settings.get<string[]>(SEEDED_SETTING, []));
  const demoIds = ctx.db.all<{ id: string }>("SELECT id FROM users WHERE email LIKE ? AND status = 'active' ORDER BY id", `%${DEMO_EMAIL_DOMAIN}`);

  let slot = 0;
  for (const { id } of demoIds) {
    const user = ctx.users.getById(id);
    // A demo member who has not finished onboarding is left exactly as a brand-new member looks.
    if (!user || !user.onboarded) continue;
    const profile = PROFILES[slot % PROFILES.length];
    slot += 1;
    if (!profile || seeded.has(user.id)) continue;
    seedMember(ctx, engine, user, profile, now);
    seeded.add(user.id);
  }
  ctx.settings.set(SEEDED_SETTING, [...seeded]);
}
