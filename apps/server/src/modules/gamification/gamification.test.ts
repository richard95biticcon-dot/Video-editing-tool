import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import type { DomainEvents, Page } from '@guild/shared';
import {
  ACTIVITY_WEEKS,
  BADGES,
  BADGE_CATEGORIES,
  MAX_LEVEL,
  XP_RULES,
  leaderboardRange,
  levelForXp,
  levelProgress,
  levelTitle,
  utcWeekStart,
  xpForLevel,
  type BadgeEarnedMessage,
  type BadgeList,
  type GamificationSummary,
  type GoalReachedMessage,
  type Leaderboard,
  type LevelUpMessage,
  type UserBadges,
  type XpAwardedMessage,
  type XpEntry,
} from '@guild/shared/gamification';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type SignUpOptions, type TestApp, type TestMember, FIXTURE, createTestApp } from '../../testing.ts';
import { PERIOD_RANKING_SQL, createEngine } from './engine.ts';
import learning from '../learning/index.ts';
import gamification from './index.ts';

/** A Wednesday, so the week (Monday to Sunday) has room on both sides. Only `Date` is faked: timers stay real. */
const WEDNESDAY = '2027-03-10T10:00:00.000Z';
const DAY_MS = 86_400_000;

let t: TestApp;

const setNow = (iso: string): void => void vi.setSystemTime(new Date(iso));
const advanceDays = (days: number): void => void vi.setSystemTime(new Date(Date.now() + days * DAY_MS));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  setNow(WEDNESDAY);
  t = createTestApp({ modules: [gamification] });
});
afterEach(async () => {
  await t.close();
  vi.useRealTimers();
});

/**
 * A member who has not been through onboarding yet, so they start with no XP at all (a member created as
 * already onboarded is announced with `user.onboarded` and receives the onboarding XP straight away).
 */
const join = (options: SignUpOptions = {}): Promise<TestMember> => t.signUp({ onboarded: false, ...options });

async function completeLesson(member: TestMember, lessonId: string, firstTime = true): Promise<void> {
  t.ctx.bus.emit('lesson.completed', { userId: member.id, lessonId, trackId: lessonId.split('/')[0] ?? '', firstTime });
  await t.settled();
}

async function passQuiz(member: TestMember, lessonId: string, score: number, firstTime = true): Promise<void> {
  t.ctx.bus.emit('quiz.passed', { userId: member.id, lessonId, trackId: lessonId.split('/')[0] ?? '', score, total: 3, firstTime });
  await t.settled();
}

function post(member: TestMember, postId: string): void {
  t.ctx.bus.emit('post.created', { userId: member.id, postId, spaceId: 's1', lessonId: null, mentionedUserIds: [] });
}

function comment(member: TestMember, commentId: string): void {
  t.ctx.bus.emit('comment.created', { userId: member.id, commentId, postId: 'p1', postAuthorId: 'someone', parentCommentAuthorId: null, mentionedUserIds: [] });
}

function react(reactorId: string, author: TestMember, targetId: string): void {
  t.ctx.bus.emit('reaction.added', { userId: reactorId, targetType: 'post', targetId, targetAuthorId: author.id, postId: targetId });
}

describe('the shared level curve and catalog', () => {
  it('maps XP to levels and back at every threshold', () => {
    expect(new Date(WEDNESDAY).getUTCDay()).toBe(3);
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 100, 250, 450, 700]);
    for (let level = 2; level <= MAX_LEVEL; level++) {
      expect(levelForXp(xpForLevel(level))).toBe(level);
      expect(levelForXp(xpForLevel(level) - 1)).toBe(level - 1);
    }
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(-50)).toBe(1);
    expect(levelForXp(Number.NaN)).toBe(1);
    expect(levelForXp(10_000_000)).toBe(MAX_LEVEL);
  });

  it('describes progress inside a level', () => {
    expect(levelProgress(175)).toEqual({
      level: 2,
      title: 'Apprentice',
      xp: 175,
      levelStartXp: 100,
      nextLevelXp: 250,
      xpIntoLevel: 75,
      xpForThisLevel: 150,
      xpToNextLevel: 75,
      ratio: 0.5,
    });
    expect(levelProgress(xpForLevel(MAX_LEVEL) + 500)).toMatchObject({ level: MAX_LEVEL, nextLevelXp: null, xpToNextLevel: 0, ratio: 1 });
    expect(levelTitle(1)).toBe('Apprentice');
    expect(levelTitle(5)).toBe('Practitioner');
    expect(levelTitle(MAX_LEVEL)).toBe('Luminary');
  });

  it('ships a catalog of about 25 badges across six categories with unique ids', () => {
    expect(BADGES.length).toBeGreaterThanOrEqual(24);
    expect(BADGES.length).toBeLessThanOrEqual(28);
    expect(new Set(BADGES.map((badge) => badge.id)).size).toBe(BADGES.length);
    expect(new Set(BADGES.map((badge) => badge.name)).size).toBe(BADGES.length);
    for (const category of BADGE_CATEGORIES) {
      expect(BADGES.filter((badge) => badge.category === category.id).length).toBeGreaterThanOrEqual(3);
    }
    for (const badge of BADGES) {
      expect(badge.threshold).toBeGreaterThan(0);
      expect(badge.criteria.length).toBeGreaterThan(5);
    }
  });

  it('uses UTC weeks that start on Monday and calendar months', () => {
    expect(utcWeekStart('2027-03-14')).toBe('2027-03-08');
    expect(utcWeekStart('2027-03-08')).toBe('2027-03-08');
    expect(leaderboardRange('week', WEDNESDAY)).toEqual({ startsAt: '2027-03-08T00:00:00.000Z', endsAt: '2027-03-15T00:00:00.000Z' });
    expect(leaderboardRange('month', '2027-12-31T23:59:59.000Z')).toEqual({ startsAt: '2027-12-01T00:00:00.000Z', endsAt: '2028-01-01T00:00:00.000Z' });
    expect(leaderboardRange('all', WEDNESDAY)).toEqual({ startsAt: null, endsAt: null });
  });
});

describe('XP', () => {
  it('awards a lesson once, keeps the member in sync and announces it', async () => {
    const ada = await join();
    const awarded: DomainEvents['xp.awarded'][] = [];
    t.ctx.bus.on('xp.awarded', (event) => void awarded.push(event));

    await completeLesson(ada, FIXTURE.lessons[0]);
    expect(ada.fresh()).toMatchObject({ xp: 50, level: 1, streak: 1 });
    expect(awarded).toEqual([{ userId: ada.id, amount: 50, reason: 'lesson', newXp: 50, newLevel: 1, leveledUp: false }]);

    // A replay of the same event, and a revisit of the same lesson, pay nothing.
    await completeLesson(ada, FIXTURE.lessons[0]);
    await completeLesson(ada, FIXTURE.lessons[0], false);
    expect(ada.fresh().xp).toBe(50);
    expect(awarded).toHaveLength(1);

    // A lesson that was already completed before (firstTime false) earns no XP either.
    await completeLesson(ada, FIXTURE.lessons[1], false);
    expect(ada.fresh().xp).toBe(50);

    await completeLesson(ada, FIXTURE.lessons[2]);
    expect(ada.fresh()).toMatchObject({ xp: 100, level: 2 });
    expect(awarded[1]).toEqual({ userId: ada.id, amount: 50, reason: 'lesson', newXp: 100, newLevel: 2, leveledUp: true });
  });

  it('pays a quiz on the first pass only, with a bonus for full marks', async () => {
    const ada = await join();
    await passQuiz(ada, FIXTURE.lessons[0], 3);
    expect(ada.fresh().xp).toBe(XP_RULES.quiz.amount + XP_RULES.quiz_perfect.amount);

    await passQuiz(ada, FIXTURE.lessons[1], 2);
    expect(ada.fresh().xp).toBe(50);

    // Retakes: no XP, even with full marks — but the perfect score still counts towards the mastery badges.
    await passQuiz(ada, FIXTURE.lessons[1], 3, false);
    await passQuiz(ada, FIXTURE.lessons[0], 3, false);
    await passQuiz(ada, FIXTURE.lessons[0], 3);
    expect(ada.fresh().xp).toBe(50);

    const badges = (await ada.get<BadgeList>('/api/gamification/badges')).data.badges;
    expect(badges.find((badge) => badge.id === 'perfect-5')?.progress).toMatchObject({ current: 2, target: 5 });
    expect(badges.find((badge) => badge.id === 'quiz-1')).toMatchObject({ earned: true });
  });

  it('pays a finished track and a completed onboarding exactly once', async () => {
    const ada = await join();
    expect(ada.fresh().xp).toBe(0);

    ada.update({ onboarded: true }); // the core emits user.onboarded
    await t.settled();
    expect(ada.fresh().xp).toBe(XP_RULES.onboarding.amount);
    t.ctx.bus.emit('user.onboarded', { userId: ada.id });

    // A member who registers already onboarded (an invited or imported account) is paid the same way.
    const grace = await t.signUp({ onboarded: true });
    expect(grace.fresh().xp).toBe(XP_RULES.onboarding.amount);

    t.ctx.bus.emit('track.completed', { userId: ada.id, trackId: 'offers' });
    t.ctx.bus.emit('track.completed', { userId: ada.id, trackId: 'offers' });
    await t.settled();
    expect(ada.fresh()).toMatchObject({ xp: 250, level: 3 });
  });

  it('caps community XP per day so it cannot be farmed, and never pays twice for one thing', async () => {
    const ada = await join();
    const grace = await join();

    for (let n = 0; n < 5; n++) post(ada, `post-${n}`);
    post(ada, 'post-0');
    expect(ada.fresh().xp).toBe(XP_RULES.post.amount * 3);

    for (let n = 0; n < 9; n++) comment(ada, `comment-${n}`);
    expect(ada.fresh().xp).toBe(30 + XP_RULES.comment.amount * 6);

    // Reactions pay the author: not for reacting to their own post, and once per member and target.
    react(ada.id, ada, 'post-0');
    react(grace.id, ada, 'post-0');
    react(grace.id, ada, 'post-0');
    expect(ada.fresh().xp).toBe(60 + XP_RULES.reaction.amount);
    expect(grace.fresh().xp).toBe(0);
    for (let n = 0; n < 30; n++) react(`reactor-${n}`, ada, 'post-1');
    expect(ada.fresh().xp).toBe(60 + XP_RULES.reaction.amount * 15);

    // Past the cap the activity still counts towards badges.
    const badges = (await ada.get<BadgeList>('/api/gamification/badges')).data.badges;
    expect(badges.find((badge) => badge.id === 'posts-10')?.progress.current).toBe(5);
    expect(badges.find((badge) => badge.id === 'reactions-10')).toMatchObject({ earned: true });

    // The caps are per UTC day.
    advanceDays(1);
    post(ada, 'post-tomorrow');
    comment(ada, 'comment-tomorrow');
    expect(ada.fresh().xp).toBe(90 + 10 + 5);
  });

  it('ignores events about members who do not exist or are suspended', async () => {
    const ada = await join();
    ada.update({ status: 'suspended' });
    t.ctx.bus.emit('lesson.completed', { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true });
    t.ctx.bus.emit('lesson.completed', { userId: 'nobody', lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true });
    t.ctx.bus.emit('post.created', { userId: 'nobody', postId: 'p', spaceId: 's', lessonId: null, mentionedUserIds: [] });
    await t.settled();
    expect(ada.fresh().xp).toBe(0);
    expect(t.ctx.stats.collect().gamification).toMatchObject({ xpAwarded: 0, badgesEarned: 0 });
  });
});

describe('streaks', () => {
  it('grow by one per UTC day with a lesson, end after a missed day and remember the longest', async () => {
    const ada = await join();
    const streaks: number[] = [];
    t.ctx.bus.on('streak.updated', (event) => {
      if (event.userId === ada.id) streaks.push(event.streak);
    });

    await completeLesson(ada, FIXTURE.lessons[0]);
    await completeLesson(ada, FIXTURE.lessons[1]);
    expect(ada.fresh().streak).toBe(1);

    advanceDays(1);
    await completeLesson(ada, FIXTURE.lessons[2]);
    advanceDays(1);
    // A revisit keeps the streak going, even though it earns no XP.
    await completeLesson(ada, FIXTURE.lessons[0], false);
    expect(ada.fresh().streak).toBe(3);
    expect(streaks).toEqual([1, 2, 3]);

    let summary = (await ada.get<GamificationSummary>('/api/gamification/me')).data;
    expect(summary.streak).toEqual({ current: 3, longest: 3, lastActiveDay: '2027-03-12', activeToday: true });

    // The next day without a lesson the streak is still alive...
    advanceDays(1);
    summary = (await ada.get<GamificationSummary>('/api/gamification/me')).data;
    expect(summary.streak).toMatchObject({ current: 3, activeToday: false });
    expect(await createEngine(t.ctx).runMaintenance()).toEqual({ streaksEnded: 0, badgesGranted: 0 });

    // ...and after a whole missed day it has ended, for the member's own view at once and for everyone after maintenance.
    advanceDays(1);
    summary = (await ada.get<GamificationSummary>('/api/gamification/me')).data;
    expect(summary.streak).toMatchObject({ current: 0, longest: 3 });
    expect(await createEngine(t.ctx).runMaintenance()).toMatchObject({ streaksEnded: 1 });
    expect(ada.fresh().streak).toBe(0);
    expect(streaks).toEqual([1, 2, 3, 0]);
    expect(await createEngine(t.ctx).runMaintenance()).toMatchObject({ streaksEnded: 0 });

    await completeLesson(ada, FIXTURE.lessons[3]);
    expect(ada.fresh().streak).toBe(1);
    summary = (await ada.get<GamificationSummary>('/api/gamification/me')).data;
    expect(summary.streak).toMatchObject({ current: 1, longest: 3, activeToday: true });
    expect(streaks).toEqual([1, 2, 3, 0, 1]);
  });

  it('are all set back by one maintenance run, however many ended', async () => {
    // One more than a slice of the run handles, so the run has to come back for the rest.
    const members: TestMember[] = [];
    for (let n = 0; n < 501; n++) members.push(await join());
    for (const member of members) t.ctx.bus.emit('lesson.completed', { userId: member.id, lessonId: FIXTURE.lessons[0], trackId: 'offers', firstTime: true });
    advanceDays(1);
    const still = await join();
    await completeLesson(still, FIXTURE.lessons[0]);
    advanceDays(1);
    expect(members.filter((member) => member.fresh().streak === 1)).toHaveLength(501);

    expect(await createEngine(t.ctx).runMaintenance()).toEqual({ streaksEnded: 501, badgesGranted: 0 });
    expect(members.filter((member) => member.fresh().streak !== 0)).toEqual([]);
    expect(still.fresh().streak).toBe(1);
  });

  it('are set back in slices that let waiting requests through, and stop when the server closes', async () => {
    const members = [await join(), await join(), await join(), await join(), await join()];
    for (const member of members) await completeLesson(member, FIXTURE.lessons[0]);
    advanceDays(2);

    const engine = createEngine(t.ctx, { maintenanceBatch: 2 });
    let between = 0;
    const run = engine.runMaintenance(new Date(), () => {
      between += 1;
      return between < 2;
    });
    // The first slice ran synchronously; the rest waits for the event loop.
    expect(members.filter((member) => member.fresh().streak === 0)).toHaveLength(2);
    expect(await run).toEqual({ streaksEnded: 4, badgesGranted: 0 });
    expect(await engine.runMaintenance()).toEqual({ streaksEnded: 1, badgesGranted: 0 });
  });

  it('restart at one when a lesson arrives after a gap that maintenance has not swept yet', async () => {
    const ada = await join();
    await completeLesson(ada, FIXTURE.lessons[0]);
    advanceDays(1);
    await completeLesson(ada, FIXTURE.lessons[1]);
    advanceDays(3);
    await completeLesson(ada, FIXTURE.lessons[2]);
    expect(ada.fresh().streak).toBe(1);
  });
});

describe('badges', () => {
  it('are earned when their criteria are met, announced once, and listed with progress', async () => {
    const ada = await join();
    const earned: DomainEvents['badge.earned'][] = [];
    t.ctx.bus.on('badge.earned', (event) => void earned.push(event));

    await completeLesson(ada, FIXTURE.lessons[0]);
    await completeLesson(ada, FIXTURE.lessons[0]);
    expect(earned).toEqual([{ userId: ada.id, badgeId: 'first-lesson', badgeName: 'First Step' }]);

    const list = (await ada.get<BadgeList>('/api/gamification/badges')).data;
    expect(list).toMatchObject({ earned: 1, total: BADGES.length });
    expect(list.badges.map((badge) => badge.id)).toEqual(BADGES.map((badge) => badge.id));
    expect(list.badges.find((badge) => badge.id === 'first-lesson')).toMatchObject({
      earned: true,
      earnedAt: WEDNESDAY,
      progress: { current: 1, target: 1, ratio: 1 },
    });
    expect(list.badges.find((badge) => badge.id === 'lessons-10')).toMatchObject({
      earned: false,
      earnedAt: null,
      progress: { current: 1, target: 10, ratio: 0.1 },
    });

    // Three days in a row earn the first streak badge.
    advanceDays(1);
    await completeLesson(ada, FIXTURE.lessons[1]);
    advanceDays(1);
    await completeLesson(ada, FIXTURE.lessons[2]);
    expect(earned.map((event) => event.badgeId)).toEqual(['first-lesson', 'streak-3']);
  });

  it('lets signed-in members read what another member earned, and nobody else', async () => {
    const ada = await join();
    const grace = await join();
    await completeLesson(ada, FIXTURE.lessons[0]);

    const seen = await grace.get<UserBadges>(`/api/users/${ada.id}/badges`);
    expect(seen.status).toBe(200);
    expect(seen.data).toMatchObject({ userId: ada.id, total: BADGES.length });
    expect(seen.data.earned).toEqual([expect.objectContaining({ id: 'first-lesson', name: 'First Step', earnedAt: WEDNESDAY })]);
    // Progress towards locked badges is private.
    expect(seen.data.earned[0]).not.toHaveProperty('progress');
    expect((await ada.get<UserBadges>(`/api/users/${grace.id}/badges`)).data.earned).toEqual([]);

    const visitor = await t.anon.get(`/api/users/${ada.id}/badges`);
    expect(visitor.status).toBe(401);
    expect(visitor.error?.code).toBe('unauthorized');
    expect((await grace.get('/api/users/01nobodyhere/badges')).status).toBe(404);

    ada.update({ status: 'suspended' });
    expect((await grace.get(`/api/users/${ada.id}/badges`)).error?.code).toBe('not_found');
  });

  it('grants membership badges when their anniversary arrives', async () => {
    const ada = await join();
    const grace = await join();
    const inbox = await ada.listen();
    const longAgo = new Date(Date.now() - 200 * DAY_MS).toISOString();
    t.ctx.db.run('UPDATE users SET created_at = ? WHERE id = ?', longAgo, ada.id);

    const engine = createEngine(t.ctx);
    expect(await engine.runMaintenance()).toEqual({ streaksEnded: 0, badgesGranted: 2 });
    expect((await inbox.next<BadgeEarnedMessage>('badge.earned')).data.badge.category).toBe('tenure');
    expect(await engine.runMaintenance()).toEqual({ streaksEnded: 0, badgesGranted: 0 });

    const mine = (await ada.get<UserBadges>(`/api/users/${ada.id}/badges`)).data.earned.map((badge) => badge.id).sort();
    expect(mine).toEqual(['tenure-180', 'tenure-30']);
    expect((await grace.get<BadgeList>('/api/gamification/badges')).data.earned).toBe(0);
    const year = (await ada.get<BadgeList>('/api/gamification/badges')).data.badges.find((badge) => badge.id === 'tenure-365');
    expect(year?.progress).toMatchObject({ current: 200, target: 365 });
  });
});

describe('leaderboards', () => {
  it('rank members by the XP they earned in the period and always include the member asking', async () => {
    const ada = await join({ name: 'Ada' });
    const grace = await join({ name: 'Grace' });
    const linus = await join({ name: 'Linus' });
    const idle = await join({ name: 'Idle' });
    const gone = await join({ name: 'Gone' });

    // Last month: Linus earned a lot.
    setNow('2027-02-20T12:00:00.000Z');
    t.ctx.bus.emit('track.completed', { userId: linus.id, trackId: 'offers' });
    t.ctx.bus.emit('track.completed', { userId: linus.id, trackId: 'email-marketing' });
    // Earlier this month, before this week: Grace.
    setNow('2027-03-02T12:00:00.000Z');
    await completeLesson(grace, FIXTURE.lessons[0]);
    await completeLesson(grace, FIXTURE.lessons[1]);
    await completeLesson(grace, FIXTURE.lessons[2]);
    // This week: Ada 100, Grace 50, Linus 20, and a member who is then suspended.
    setNow(WEDNESDAY);
    await completeLesson(ada, FIXTURE.lessons[0]);
    await completeLesson(ada, FIXTURE.lessons[1]);
    await completeLesson(grace, FIXTURE.lessons[3]);
    await passQuiz(linus, FIXTURE.lessons[0], 2);
    await completeLesson(gone, FIXTURE.lessons[0]);
    await completeLesson(gone, FIXTURE.lessons[1]);
    await completeLesson(gone, FIXTURE.lessons[2]);
    gone.update({ status: 'suspended' });

    const week = (await linus.get<Leaderboard>('/api/gamification/leaderboard')).data;
    expect(week).toMatchObject({ period: 'week', startsAt: '2027-03-08T00:00:00.000Z', endsAt: '2027-03-15T00:00:00.000Z', participants: 3 });
    expect(week.entries.map((entry) => [entry.rank, entry.member.name, entry.xp, entry.isMe])).toEqual([
      [1, 'Ada', 100, false],
      [2, 'Grace', 50, false],
      [3, 'Linus', 20, true],
    ]);
    expect(week.me).toMatchObject({ rank: 3, xp: 20, xpToNextRank: 31, member: { id: linus.id, handle: linus.handle } });
    expect(week.entries[0]?.member).toEqual({ id: ada.id, handle: ada.handle, name: 'Ada', headline: '', avatarUrl: null, level: 2 });

    const month = (await ada.get<Leaderboard>('/api/gamification/leaderboard', { query: { period: 'month' } })).data;
    expect(month.entries.map((entry) => [entry.member.name, entry.xp])).toEqual([
      ['Grace', 200],
      ['Ada', 100],
      ['Linus', 20],
    ]);
    expect(month.me).toMatchObject({ rank: 2, xpToNextRank: 101 });

    const all = (await grace.get<Leaderboard>('/api/gamification/leaderboard', { query: { period: 'all', limit: 1 } })).data;
    expect(all).toMatchObject({ period: 'all', startsAt: null, endsAt: null, participants: 3 });
    expect(all.entries.map((entry) => [entry.rank, entry.member.name, entry.xp])).toEqual([[1, 'Linus', 420]]);
    expect(all.me).toMatchObject({ rank: 2, xp: 200, xpToNextRank: 221 });

    // First place has nobody to catch, and a member without XP in the period has no rank yet.
    expect((await ada.get<Leaderboard>('/api/gamification/leaderboard')).data.me).toMatchObject({ rank: 1, xpToNextRank: null });
    expect((await idle.get<Leaderboard>('/api/gamification/leaderboard')).data.me).toEqual({
      rank: null,
      xp: 0,
      xpToNextRank: null,
      member: expect.objectContaining({ id: idle.id }),
    });
  });

  it('breaks ties in favour of whoever got there first and follows new XP immediately', async () => {
    const ada = await join({ name: 'Ada' });
    const grace = await join({ name: 'Grace' });
    await completeLesson(grace, FIXTURE.lessons[0]);
    await completeLesson(ada, FIXTURE.lessons[0]);
    const names = async (): Promise<string[]> =>
      (await ada.get<Leaderboard>('/api/gamification/leaderboard')).data.entries.map((entry) => entry.member.name);
    expect(await names()).toEqual(['Grace', 'Ada']);
    await passQuiz(ada, FIXTURE.lessons[0], 2);
    expect(await names()).toEqual(['Ada', 'Grace']);
  });

  it('read only the XP of the period, whatever the size of the ledger', async () => {
    const ada = await join();
    await completeLesson(ada, FIXTURE.lessons[0]);
    const plan = t.ctx.db
      .all<{ detail: string }>(`EXPLAIN QUERY PLAN ${PERIOD_RANKING_SQL}`, '2027-03-08')
      .map((step) => step.detail)
      .join('\n');
    expect(plan).toContain('SEARCH l USING COVERING INDEX gamification_xp_by_day (day>?)');
    expect(plan).not.toMatch(/SCAN l\b/);
  });

  it('are computed once per half minute however much XP others earn, and at once for a member who just earned some', async () => {
    const ada = await join({ name: 'Ada' });
    const grace = await join({ name: 'Grace' });
    await completeLesson(grace, FIXTURE.lessons[0]);
    await completeLesson(grace, FIXTURE.lessons[1]);
    await completeLesson(ada, FIXTURE.lessons[0]);

    const queries = vi.spyOn(t.ctx.db, 'all');
    const computed = (): number => queries.mock.calls.filter(([sql]) => sql.includes('ROW_NUMBER()')).length;
    const board = async (member: TestMember, period: 'week' | 'month' | 'all'): Promise<[string, number][]> =>
      (await member.get<Leaderboard>('/api/gamification/leaderboard', { query: { period } })).data.entries.map((entry) => [entry.member.name, entry.xp]);

    const periods = ['week', 'month', 'all'] as const;
    for (const period of periods) expect(await board(grace, period)).toEqual([['Grace', 100], ['Ada', 50]]);
    expect(computed()).toBe(3);

    // Somebody else's XP does not throw the boards away...
    await passQuiz(ada, FIXTURE.lessons[0], 2);
    for (const period of periods) expect(await board(grace, period)).toEqual([['Grace', 100], ['Ada', 50]]);
    expect(computed()).toBe(3);
    // ...but the member who earned it sees it on their next look, and from then on so does everyone.
    for (const period of periods) {
      expect(await board(ada, period)).toEqual([['Grace', 100], ['Ada', 70]]);
      expect(await board(grace, period)).toEqual([['Grace', 100], ['Ada', 70]]);
      expect(await board(ada, period)).toEqual([['Grace', 100], ['Ada', 70]]);
    }
    expect(computed()).toBe(6);

    // Without a look from the member who earned it, a board is at most half a minute behind.
    await completeLesson(grace, FIXTURE.lessons[2]);
    queries.mockClear();
    expect(await board(ada, 'week')).toEqual([['Grace', 100], ['Ada', 70]]);
    expect(computed()).toBe(0);
    vi.setSystemTime(new Date(Date.now() + 30_000));
    expect(await board(ada, 'week')).toEqual([['Grace', 150], ['Ada', 70]]);
    expect(computed()).toBe(1);
  });

  it('rejects visitors and invalid queries', async () => {
    const ada = await join();
    for (const path of ['/api/gamification/leaderboard', '/api/gamification/me', '/api/gamification/badges', '/api/gamification/xp']) {
      const res = await t.anon.get(path);
      expect(res.status).toBe(401);
      expect(res.error?.code).toBe('unauthorized');
    }
    const badPeriod = await ada.get('/api/gamification/leaderboard', { query: { period: 'decade' } });
    expect(badPeriod.status).toBe(400);
    expect(badPeriod.error?.details).toEqual([expect.objectContaining({ path: ['period'] })]);
    expect((await ada.get('/api/gamification/leaderboard', { query: { limit: 500 } })).error?.code).toBe('bad_request');
    expect((await ada.get('/api/gamification/xp', { query: { cursor: 'not-a-cursor' } })).error?.code).toBe('bad_request');
  });
});

describe('a renamed lesson', () => {
  const OLD = FIXTURE.freeLesson;
  const NEW = 'offers/write-your-offer-statement';
  const xpRows = (member: TestMember): [string, number][] =>
    t.ctx.db
      .all<{ source_key: string; amount: number }>('SELECT source_key, amount FROM gamification_xp_ledger WHERE user_id = ? ORDER BY source_key', member.id)
      .map((row) => [row.source_key, row.amount]);

  it('is never paid twice: its XP awards and lesson days follow it to the new id', async () => {
    await t.close();
    t = createTestApp({ modules: [learning, gamification], writableContent: true });
    const ada = await join();
    await ada.post(`/api/learning/lessons/${OLD}/complete`);
    await ada.post(`/api/learning/lessons/${OLD}/quiz`, { answers: FIXTURE.quizAnswers });
    expect(ada.fresh().xp).toBe(80);

    // An editor gives the lesson a new slug and says what it used to be called.
    const contentDir = t.ctx.config.contentDir;
    const curriculumFile = joinPath(contentDir, 'curriculum', 'offers.json');
    const curriculum = JSON.parse(readFileSync(curriculumFile, 'utf8')) as { modules: { lessons: { slug: string; formerSlugs?: string[] }[] }[] };
    const entry = curriculum.modules.flatMap((module) => module.lessons).find((lesson) => `offers/${lesson.slug}` === OLD);
    if (!entry) throw new Error('The fixture curriculum no longer plans this lesson');
    entry.formerSlugs = [entry.slug];
    entry.slug = NEW.split('/')[1] ?? '';
    writeFileSync(curriculumFile, JSON.stringify(curriculum));
    writeFileSync(joinPath(contentDir, 'lessons', `${NEW}.md`), readFileSync(joinPath(contentDir, 'lessons', `${OLD}.md`), 'utf8').replace(`id: "${OLD}"`, `id: "${NEW}"`));
    rmSync(joinPath(contentDir, 'lessons', `${OLD}.md`));
    expect(t.ctx.content.reload().ok).toBe(true);

    expect(xpRows(ada)).toEqual([
      [`lesson:${NEW}`, 50],
      [`quiz-perfect:${NEW}`, 10],
      [`quiz:${NEW}`, 20],
    ]);
    expect(t.ctx.db.all('SELECT lesson_id FROM gamification_lesson_days WHERE user_id = ?', ada.id)).toEqual([{ lesson_id: NEW }]);

    // Doing the renamed lesson again earns nothing and counts as the same lesson.
    const awards: DomainEvents['xp.awarded'][] = [];
    t.ctx.bus.on('xp.awarded', (event) => void awards.push(event));
    await ada.post(`/api/learning/lessons/${NEW}/complete`);
    await ada.post(`/api/learning/lessons/${NEW}/quiz`, { answers: FIXTURE.quizAnswers });
    // Even an announcement that claims a first time (a replay, a module that lost its own record) is not paid.
    await completeLesson(ada, NEW);
    await passQuiz(ada, NEW, 3);
    expect(awards).toEqual([]);
    expect(ada.fresh().xp).toBe(80);
    expect(xpRows(ada)).toHaveLength(3);
    const badges = (await ada.get<BadgeList>('/api/gamification/badges')).data.badges;
    expect(badges.find((badge) => badge.id === 'lessons-10')?.progress.current).toBe(1);
    expect((await ada.get<GamificationSummary>('/api/gamification/me')).data.weeklyGoal.completed).toBe(1);
  });

  it('takes back the second payment when a rename is declared after members redid the lesson', async () => {
    const ada = await join();
    const grace = await join();
    await completeLesson(ada, OLD);
    await passQuiz(ada, OLD, 2);
    await completeLesson(grace, FIXTURE.lessons[1]);
    advanceDays(1);
    // The rename was not declared, so the lesson looked new and was paid again, this time with full marks.
    await completeLesson(ada, NEW);
    await passQuiz(ada, NEW, 3);
    expect(ada.fresh()).toMatchObject({ xp: 150, level: 2 });

    const engine = createEngine(t.ctx);
    const rename = { formerId: OLD, lessonId: NEW, trackId: 'offers' };
    expect(engine.followLessonRenames([rename])).toEqual({ renames: 1, awards: 0, days: 1, corrected: 1 });
    expect(xpRows(ada)).toEqual([
      [`lesson:${NEW}`, 50],
      [`quiz-perfect:${NEW}`, 10],
      [`quiz:${NEW}`, 20],
    ]);
    expect(ada.fresh()).toMatchObject({ xp: 80, level: 1 });
    expect(t.ctx.db.all('SELECT day, lesson_id FROM gamification_lesson_days WHERE user_id = ? ORDER BY day', ada.id)).toEqual([
      { day: '2027-03-10', lesson_id: NEW },
      { day: '2027-03-11', lesson_id: NEW },
    ]);
    expect(grace.fresh().xp).toBe(50);
    expect((await ada.get<Leaderboard>('/api/gamification/leaderboard')).data.me).toMatchObject({ xp: 80 });

    // A rename is applied once.
    expect(engine.followLessonRenames([rename])).toEqual({ renames: 0, awards: 0, days: 0, corrected: 0 });
    expect(createEngine(t.ctx).followLessonRenames([rename])).toEqual({ renames: 0, awards: 0, days: 0, corrected: 0 });
  });
});

describe('the member summary', () => {
  it('reports level, weekly goal, today, the activity calendar and recent XP', async () => {
    const ada = await join();
    ada.update({ settings: { weeklyGoal: 3 } });

    setNow('2027-03-07T23:30:00.000Z'); // Sunday of the week before
    await completeLesson(ada, FIXTURE.lessons[0]);
    setNow(WEDNESDAY);
    await completeLesson(ada, FIXTURE.lessons[1]);
    await completeLesson(ada, FIXTURE.lessons[2]);
    await completeLesson(ada, FIXTURE.lessons[2], false);
    await passQuiz(ada, FIXTURE.lessons[2], 3);

    const summary = (await ada.browser.get<GamificationSummary>('/api/gamification/me')).data;
    expect(summary.xp).toBe(180);
    expect(summary.level).toEqual(levelProgress(180));
    expect(summary.weeklyGoal).toEqual({ goal: 3, completed: 2, reached: false, weekStart: '2027-03-08', weekEnd: '2027-03-14' });
    expect(summary.today).toEqual({ date: '2027-03-10', lessons: 2, xp: 130 });

    expect(summary.calendar.start).toBe('2026-12-21');
    expect(summary.calendar.end).toBe('2027-03-10');
    expect(summary.calendar.days).toHaveLength((ACTIVITY_WEEKS - 1) * 7 + 3);
    expect(new Date(`${summary.calendar.start}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(summary.calendar.days.filter((day) => day.lessons > 0)).toEqual([
      { date: '2027-03-07', lessons: 1, xp: 50 },
      { date: '2027-03-10', lessons: 2, xp: 130 },
    ]);

    expect(summary.badges).toMatchObject({ earned: 2, total: BADGES.length });
    expect(summary.badges.latest.map((badge) => badge.id).sort()).toEqual(['first-lesson', 'quiz-1']);
    expect(summary.recentXp.map((entry) => [entry.amount, entry.reason, entry.label])).toEqual([
      [10, 'quiz_perfect', 'Perfect quiz score'],
      [20, 'quiz', 'Quiz passed'],
      [50, 'lesson', 'Lesson completed'],
      [50, 'lesson', 'Lesson completed'],
      [50, 'lesson', 'Lesson completed'],
    ]);
  });

  it('pages through the XP history of the member asking, and only theirs', async () => {
    const ada = await join();
    const grace = await join();
    for (const lessonId of FIXTURE.lessons.slice(0, 3)) await completeLesson(ada, lessonId);
    for (let n = 0; n < 5; n++) post(ada, `post-${n}`); // two of them are past the daily cap and earn nothing
    await completeLesson(grace, FIXTURE.lessons[0]);

    const first = (await ada.get<Page<XpEntry>>('/api/gamification/xp', { query: { limit: 4 } })).data;
    expect(first.items.map((entry) => entry.reason)).toEqual(['post', 'post', 'post', 'lesson']);
    expect(first.nextCursor).not.toBeNull();
    const second = (await ada.get<Page<XpEntry>>('/api/gamification/xp', { query: { limit: 4, cursor: first.nextCursor ?? undefined } })).data;
    expect(second.items.map((entry) => entry.reason)).toEqual(['lesson', 'lesson']);
    expect(second.nextCursor).toBeNull();
    expect((await grace.get<Page<XpEntry>>('/api/gamification/xp')).data.items).toHaveLength(1);
  });
});

describe('realtime', () => {
  it('pushes XP, level-ups, badges and a reached weekly goal to the member', async () => {
    const ada = await join();
    ada.update({ settings: { weeklyGoal: 2 } });
    const inbox = await ada.listen();

    await completeLesson(ada, FIXTURE.lessons[0]);
    expect((await inbox.next<XpAwardedMessage>('xp.awarded')).data).toEqual({
      amount: 50,
      reason: 'lesson',
      label: 'Lesson completed',
      newXp: 50,
      newLevel: 1,
      leveledUp: false,
    });
    expect((await inbox.next<BadgeEarnedMessage>('badge.earned')).data.badge).toMatchObject({ id: 'first-lesson', tier: 'bronze', earnedAt: WEDNESDAY });

    await completeLesson(ada, FIXTURE.lessons[1]);
    expect((await inbox.next<GoalReachedMessage>('gamification.goal.reached')).data).toEqual({ goal: 2, completed: 2 });
    expect((await inbox.next<XpAwardedMessage>('xp.awarded')).data).toMatchObject({ newXp: 100, newLevel: 2, leveledUp: true });
    expect((await inbox.next<LevelUpMessage>('level.up')).data).toEqual({ level: 2, title: 'Apprentice', xp: 100 });

    // Revisiting a lesson the next day keeps the count at the goal: it is not announced a second time.
    advanceDays(1);
    await completeLesson(ada, FIXTURE.lessons[0], false);
    await completeLesson(ada, FIXTURE.lessons[2]);
    const types: string[] = [];
    for (let message = await inbox.next(); ; message = await inbox.next()) {
      types.push(message.type);
      if (message.type === 'xp.awarded') break;
    }
    expect(types).not.toContain('gamification.goal.reached');
    await inbox.close();
  });
});

describe('operations', () => {
  it('reports admin counters', async () => {
    const ada = await join();
    const grace = await join();
    setNow('2027-03-01T08:00:00.000Z');
    await completeLesson(grace, FIXTURE.lessons[0]);
    setNow(WEDNESDAY);
    await completeLesson(ada, FIXTURE.lessons[0]);
    await passQuiz(ada, FIXTURE.lessons[0], 3);
    expect(t.ctx.stats.collect().gamification).toEqual({ xpAwarded: 130, xpAwardedToday: 80, badgesEarned: 3, activeStreaks: 1, learnersThisWeek: 1 });
  });

  it('rate limits the read endpoints', async () => {
    await t.close();
    t = createTestApp({ modules: [gamification], rateLimits: true });
    const ada = await join();
    let last = await ada.get('/api/gamification/me');
    for (let n = 0; n < 240; n++) last = await ada.get('/api/gamification/badges');
    expect(last.status).toBe(429);
    expect(last.error?.code).toBe('rate_limited');
  });

  it('seeds demo progress for demo members only, once', async () => {
    const real = await join();
    const demo = async (name: string, onboarded = true) =>
      t.ctx.auth.createUser({ email: `${name}@demo.example.com`, password: 'guild-demo-password', name, tier: 'pro', onboarded });
    const first = await demo('one');
    const second = await demo('two');
    const fresh = await demo('three', false);
    const events: string[] = [];
    t.ctx.bus.on('xp.awarded', () => void events.push('xp'));
    t.ctx.bus.on('badge.earned', () => void events.push('badge'));

    await gamification.seed?.(t.ctx);
    const snapshot = () => ({
      ledger: t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM gamification_xp_ledger')?.n,
      days: t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM gamification_lesson_days')?.n,
      badges: t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM gamification_badges')?.n,
      xp: [first, second].map((user) => t.ctx.users.getById(user.id)?.xp),
    });
    const before = snapshot();
    advanceDays(2);
    await gamification.seed?.(t.ctx);
    expect(snapshot()).toEqual(before);
    // History is written quietly: nobody is notified about demo data.
    expect(events).toEqual([]);

    const one = t.ctx.users.getById(first.id);
    expect(one?.xp).toBeGreaterThan(300);
    expect(one?.level).toBe(levelForXp(one?.xp ?? 0));
    // The fixture library has six lessons, all open to a pro member: every one of them is in the history.
    expect(t.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM gamification_xp_ledger WHERE user_id = ? AND reason = 'lesson'", first.id)?.n).toBe(6);
    expect(t.ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM gamification_xp_ledger WHERE user_id = ? AND reason = 'track'", first.id)?.n).toBe(2);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM gamification_badges WHERE user_id = ?', first.id)?.n).toBeGreaterThanOrEqual(3);
    expect(t.ctx.users.getById(second.id)?.xp).toBeGreaterThan(300);
    expect(t.ctx.users.getById(fresh.id)).toMatchObject({ xp: 0, level: 1, streak: 0 });
    expect(real.fresh()).toMatchObject({ xp: 0, level: 1, streak: 0 });

    const board = (await real.get<Leaderboard>('/api/gamification/leaderboard', { query: { period: 'all' } })).data;
    expect(board.participants).toBe(2);
  });
});
