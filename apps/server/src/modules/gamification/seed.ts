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

function seedMember(ctx: Ctx, engine: Engine, user: User, profile: DemoProfile, now: Date): void {
  const lessons = lessonsFor(ctx, user, profile.lessons);
  const offsets = scheduleFor(lessons.length, profile.streak, profile.doubleEvery);
  const startOfToday = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  /** A moment during the working day `daysAgo` days back, never in the future. */
  const moment = (daysAgo: number, slot: number): Date =>
    new Date(Math.min(startOfToday - daysAgo * DAY_MS + (8 + ((slot * 5) % 12)) * 3_600_000 + slot * 1000, now.getTime() - (slot + 1) * 1000));

  engine.record({ userId: user.id, reason: 'onboarding', sourceKey: 'onboarding', at: moment(offsets[0] ?? 0, 0) });

  const done = new Map<string, Date>();
  lessons.forEach((lesson, index) => {
    const at = moment(offsets[index] ?? 0, index);
    engine.recordLessonDay(user.id, lesson.id, at);
    engine.record({ userId: user.id, reason: 'lesson', sourceKey: `lesson:${lesson.id}`, at });
    if (lesson.quiz.length > 0) {
      engine.record({ userId: user.id, reason: 'quiz', sourceKey: `quiz:${lesson.id}`, at });
      if (index % 3 !== 2) engine.record({ userId: user.id, reason: 'quiz_perfect', sourceKey: `quiz-perfect:${lesson.id}`, at });
    }
    done.set(lesson.id, at);
  });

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
