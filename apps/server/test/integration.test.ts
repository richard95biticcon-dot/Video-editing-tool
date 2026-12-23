/**
 * The seams between modules, exercised with the whole registry loaded (learning, community, messaging,
 * gamification, ai, billing, admin) against the fixture library. Each module's own tests simulate the others by
 * emitting their events; these tests prove the real emitters and the real subscribers agree with each other
 * and with the cross-feature HTTP contracts the web app relies on.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Me, Page, SearchHit } from '@guild/shared';
import type { CreditLedgerEntry } from '@guild/shared/ai';
import type { Comment, Post } from '@guild/shared/community';
import type { GamificationSummary, UserBadges } from '@guild/shared/gamification';
import type { MyLearningStats } from '@guild/shared/learning';
import type { Notification } from '@guild/shared/messaging';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { seed } from '../src/seed.ts';
import { type TestApp, type TestMember, FIXTURE, FIXTURE_CONTENT_DIR, createTestApp } from '../src/testing.ts';

let t: TestApp;
beforeEach(() => {
  t = createTestApp();
});
afterEach(async () => {
  await t.close();
});

const [freeTrack, freeSlug] = FIXTURE.freeLesson.split('/') as [string, string];
const [proTrack, proSlug] = FIXTURE.proLesson.split('/') as [string, string];
const lessonPath = (track: string, slug: string): string => `/api/learning/lessons/${track}/${slug}`;

async function notificationsOf(member: TestMember): Promise<Notification[]> {
  await t.settled();
  return (await member.get<Page<Notification>>('/api/messaging/notifications')).data.items;
}

describe('the modules working together', () => {
  it('registers every module without a clash and reports one stats group each', () => {
    expect(Object.keys(t.ctx.stats.collect()).sort()).toEqual(['admin', 'ai', 'billing', 'community', 'gamification', 'learning', 'library', 'members', 'messaging']);
    const tables = t.ctx.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((row) => row.name);
    // Every module's tables carry its prefix, so two modules can never claim the same name.
    const foreign = tables.filter(
      (name) => !/^(learning|community|messaging|gamification|ai|billing|admin)_/.test(name) && !['users', 'sessions', 'settings', 'password_resets', '_migrations'].includes(name) && !name.startsWith('sqlite_'),
    );
    expect(foreign).toEqual([]);
  });

  it('turns a finished lesson into XP, a streak, a badge and a notification', async () => {
    const ada = await t.signUp();
    const lesson = lessonPath(freeTrack, freeSlug);

    const quiz = await ada.post<{ passed: boolean; firstPass: boolean }>(`${lesson}/quiz`, { answers: FIXTURE.quizAnswers });
    expect(quiz.data).toMatchObject({ passed: true, firstPass: true });
    const done = await ada.post<{ firstTime: boolean }>(`${lesson}/complete`);
    expect(done.data.firstTime).toBe(true);
    // A second completion is still announced, but pays nothing.
    expect((await ada.post<{ firstTime: boolean }>(`${lesson}/complete`)).data.firstTime).toBe(false);
    await t.settled();

    const summary = (await ada.get<GamificationSummary>('/api/gamification/me')).data;
    // 50 onboarding + 20 quiz + 10 perfect score + 50 lesson, each paid once.
    expect(summary.xp).toBe(130);
    expect(summary.streak.current).toBe(1);
    expect(summary.weeklyGoal.completed).toBe(1);

    // The member record, the learning stats and the profile contracts all tell the same story.
    const me = (await ada.get<Me>('/api/auth/me')).data;
    expect(me).toMatchObject({ xp: 130, level: summary.level.level, streak: 1 });
    expect((await ada.get<MyLearningStats>('/api/learning/stats')).data).toMatchObject({ lessonsCompleted: 1, quizzesPassed: 1, week: { completed: 1 } });
    expect((await ada.get(`/api/users/${ada.id}/learning-stats`)).data).toMatchObject({ userId: ada.id, lessonsCompleted: 1 });
    const badges = (await ada.get<UserBadges>(`/api/users/${ada.id}/badges`)).data;
    expect(badges.earned.map((badge) => badge.id)).toEqual(expect.arrayContaining(['first-lesson', 'quiz-1']));

    const notifications = await notificationsOf(ada);
    expect(notifications.filter((item) => item.type === 'badge').length).toBeGreaterThanOrEqual(2);
    expect(notifications.every((item) => item.link === null || item.link.startsWith('/'))).toBe(true);
  });

  it('carries a lesson discussion through community, gamification, messaging and search', async () => {
    const ada = await t.signUp({ name: 'Ada Lovelace', handle: 'ada_l' });
    const grace = await t.signUp({ name: 'Grace Hopper', handle: 'grace_h' });
    const free = await t.signUp();

    const post = (
      await ada.post<Post>('/api/posts', { title: 'Where does proof go in the statement?', body: 'I keep putting it last. cc @grace_h', lessonId: FIXTURE.freeLesson })
    ).data;
    expect(post.lesson?.id).toBe(FIXTURE.freeLesson);
    expect(post.excerpt).toContain('@grace_h');

    // The lesson page lists it; a lesson above the reader's plan keeps its discussion locked too.
    const discussion = (await grace.get<Page<Post>>('/api/posts', { query: { lessonId: FIXTURE.freeLesson } })).data.items;
    expect(discussion.map((item) => item.id)).toEqual([post.id]);
    expect((await free.get('/api/posts', { query: { lessonId: FIXTURE.proLesson } })).status).toBe(402);

    const comment = (await grace.post<Comment>(`/api/posts/${post.id}/comments`, { body: 'Right after the outcome.' })).data;
    await grace.put(`/api/posts/${post.id}/reactions/like`);
    await grace.put(`/api/members/${ada.handle}/follow`);
    // Removing and repeating a reaction or a follow announces nothing new.
    await grace.delete(`/api/posts/${post.id}/reactions/like`);
    await grace.put(`/api/posts/${post.id}/reactions/like`);
    await grace.delete(`/api/members/${ada.handle}/follow`);
    await grace.put(`/api/members/${ada.handle}/follow`);

    const forAda = await notificationsOf(ada);
    expect(forAda.map((item) => item.type).sort()).toEqual(expect.arrayContaining(['comment', 'follow', 'reaction']));
    expect(forAda.filter((item) => item.type === 'follow')).toHaveLength(1);
    expect(forAda.filter((item) => item.type === 'reaction')).toHaveLength(1);
    expect(forAda.find((item) => item.type === 'comment')?.link).toBe(`/community/post/${post.id}`);
    const forGrace = await notificationsOf(grace);
    expect(forGrace.find((item) => item.type === 'mention')?.link).toBe(`/community/post/${post.id}`);

    // 50 onboarding + 10 post + 2 for the one reaction received; Grace earns 50 + 5 for her comment.
    expect((await ada.get<GamificationSummary>('/api/gamification/me')).data.xp).toBe(62);
    expect((await grace.get<GamificationSummary>('/api/gamification/me')).data.xp).toBe(55);

    // Both search endpoints answer with plain SearchHit[] the search page can merge.
    const lessons = (await ada.get<SearchHit[]>('/api/search/lessons', { query: { q: 'offer' } })).data;
    const community = (await ada.get<SearchHit[]>('/api/search/community', { query: { q: 'proof statement' } })).data;
    expect(lessons.length).toBeGreaterThan(0);
    expect(community.find((hit) => hit.kind === 'post')).toMatchObject({ id: post.id, url: `/community/post/${post.id}` });
    for (const hit of [...lessons, ...community]) {
      expect(hit).toMatchObject({ kind: expect.any(String), id: expect.any(String), title: expect.any(String), subtitle: expect.any(String), url: expect.stringMatching(/^\//) });
    }

    // A report reaches the moderators, who can read the comment, remove it and close the report.
    const moderator = await t.signUp({ role: 'moderator' });
    const report = await free.post<{ id: string; created: boolean }>('/api/reports', { targetType: 'comment', targetId: comment.id, reason: 'Off topic' });
    expect(report.status).toBe(201);
    const queue = (await moderator.get<Page<{ id: string; targetType: string; targetId: string }>>('/api/admin/reports')).data.items;
    expect(queue).toMatchObject([{ id: report.data.id, targetType: 'comment', targetId: comment.id }]);
    expect((await moderator.get<Comment>(`/api/comments/${comment.id}`)).data.body).toBe('Right after the outcome.');
    expect((await moderator.delete(`/api/comments/${comment.id}`)).status).toBe(200);
    expect((await moderator.post(`/api/admin/reports/${report.data.id}/resolve`, { action: 'content_removed', note: '', applyToTarget: true })).status).toBe(200);
    expect((await moderator.get(`/api/comments/${comment.id}`)).status).toBe(404);
    expect((await moderator.delete(`/api/posts/${post.id}`)).status).toBe(200);
    expect((await ada.get(`/api/posts/${post.id}`)).status).toBe(404);
  });

  it('unlocks the library, tops up AI credits with a ledger line and tells the member when a plan changes', async () => {
    const admin = await t.signUp({ role: 'admin', tier: 'elite' });
    const ada = await t.signUp();
    const locked = lessonPath(proTrack, proSlug);

    const before = (await ada.get<{ body: string | null; quiz: unknown }>(locked)).data;
    expect(before).toMatchObject({ body: null, quiz: null });
    expect((await ada.post(`${locked}/complete`)).status).toBe(402);

    const code = (await admin.post<{ code: string }>('/api/billing/codes', { tier: 'pro', durationDays: 30, maxUses: 5 })).data.code;
    expect((await ada.post('/api/billing/redeem', { code })).status).toBe(200);
    await t.settled();

    expect(ada.fresh()).toMatchObject({ tier: 'pro', aiCredits: 600 });
    const after = (await ada.get<{ body: string | null; quiz: unknown[] | null }>(locked)).data;
    expect(after.body?.length).toBeGreaterThan(100);
    expect(after.quiz).toHaveLength(FIXTURE.quizAnswers.length);
    expect((await ada.post(`${locked}/complete`)).status).toBe(200);

    // The balance moved with the plan, and the member's ledger explains why.
    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([{ kind: 'plan_change', delta: 575, balanceAfter: 600 }]);
    expect((await notificationsOf(ada)).find((item) => item.type === 'tier')).toMatchObject({ link: '/settings/billing' });

    // An admin moving the plan and correcting the balance is recorded the same way, and billing keeps the plan.
    const moved = await admin.patch<{ tier: string; aiCredits: number }>(`/api/admin/members/${ada.id}/tier`, { tier: 'elite' });
    // The answer carries the balance the AI module settled on, not one the admin module guessed.
    expect(moved.data).toMatchObject({ tier: 'elite', aiCredits: 3000 });
    expect((await admin.patch(`/api/admin/members/${ada.id}/credits`, { aiCredits: 100 })).status).toBe(200);
    await t.settled();
    expect(ada.fresh()).toMatchObject({ tier: 'elite', aiCredits: 100 });
    expect((await ada.get<{ tier: string; source: string }>('/api/billing/membership')).data).toMatchObject({ tier: 'elite', source: 'grant' });

    // A plan adds the part of its allowance the month has not given yet, whoever changes it: a member who
    // spent most of the free credits and is moved to Pro is told the true balance in the same answer.
    const cy = await t.signUp({ aiCredits: 3 });
    const cyMoved = await admin.patch<{ tier: string; aiCredits: number }>(`/api/admin/members/${cy.id}/tier`, { tier: 'pro' });
    expect(cyMoved.data).toMatchObject({ tier: 'pro', aiCredits: 578 });
    expect(cy.fresh().aiCredits).toBe(578);
    // Down and up again adds nothing.
    await admin.patch(`/api/admin/members/${cy.id}/tier`, { tier: 'free' });
    await admin.patch(`/api/admin/members/${cy.id}/tier`, { tier: 'pro' });
    expect(cy.fresh().aiCredits).toBe(578);

    // Signing up with a Pro code: the very first answer shows the plan and the credits that came with it.
    const proCode = (await admin.post<{ code: string }>('/api/billing/codes', { tier: 'pro', maxUses: 1 })).data.code;
    const joined = await t.anon.post<{ user: { tier: string; aiCredits: number } }>('/api/auth/register', {
      email: 'dee@example.com',
      password: 'correct-horse-battery-staple',
      name: 'Dee Code',
      inviteCode: proCode,
    });
    expect(joined.data.user).toMatchObject({ tier: 'pro', aiCredits: 600 });
    const later = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(later.map((entry) => [entry.kind, entry.delta, entry.balanceAfter])).toEqual([
      ['admin_grant', -2900, 100],
      ['plan_change', 2400, 3000],
      ['plan_change', 575, 600],
    ]);

    // Staff actions from both modules land in one audit log.
    const audit = (await admin.get<Page<{ action: string }>>('/api/admin/audit')).data.items.map((entry) => entry.action);
    expect(audit).toEqual(expect.arrayContaining(['billing.code_created', 'admin.member_tier_changed', 'admin.member_credits_set']));
  });

  it('delivers an announcement to every member through the notification bell', async () => {
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const inbox = await ada.listen();
    const sent = await admin.post('/api/admin/announcements', { title: 'New track is live', body: 'Forty lessons on pricing.', link: '/learn', minTier: 'free' });
    expect(sent.status).toBe(201);
    expect((await inbox.next('notification.new')).type).toBe('notification.new');
    expect((await notificationsOf(ada)).find((item) => item.type === 'announcement')).toMatchObject({ title: 'New track is live', link: '/learn' });
  });
});

describe('the demo seed with every module', () => {
  it('gives each demo member one consistent history across learning and progress, and is safe to run twice', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'guild-integration-seed-'));
    const options = {
      env: 'development' as const,
      processEnv: {},
      dataDir,
      contentDir: FIXTURE_CONTENT_DIR,
      appSecret: 'seed-secret-seed-secret-seed-secret-seed',
      logLevel: 'silent' as const,
      scryptCost: 1024,
    };
    try {
      const first = await seed(options);
      expect(first.modules.filter((entry) => !entry.ok)).toEqual([]);
      const second = await seed(options);
      expect(second.created).toEqual([]);
      expect(second.modules.filter((entry) => !entry.ok)).toEqual([]);

      const running = createApp(options);
      try {
        const { db, users } = running.ctx;
        const learners = db.all<{ user_id: string; lessons: number }>(
          'SELECT user_id, COUNT(*) AS lessons FROM learning_progress WHERE completed_at IS NOT NULL GROUP BY user_id',
        );
        expect(learners.length).toBeGreaterThan(0);
        for (const learner of learners) {
          // The lessons XP was paid for are exactly the lessons the member has finished.
          const paid = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM gamification_xp_ledger WHERE user_id = ? AND reason = 'lesson'", learner.user_id)?.n;
          expect(paid).toBe(learner.lessons);
          expect(users.getById(learner.user_id)?.xp).toBeGreaterThan(0);
        }
      } finally {
        await running.close();
      }
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
