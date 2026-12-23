import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DomainEvents, Me, Page, PublicConfig } from '@guild/shared';
import type {
  AdminMember,
  AdminMemberDetail,
  AdminOverview,
  Announcement,
  AuditEntry,
  ContentHealth,
  ContentReloadResult,
  PlatformSettings,
  Report,
  ReportCounts,
  ReportReceipt,
} from '@guild/shared/admin';
import type { Membership } from '@guild/shared/billing';
import { afterEach, describe, expect, it } from 'vitest';
import { type TestApp, type TestMember, FIXTURE, TEST_PASSWORD, createTestApp } from '../../testing.ts';
import billing from '../billing/index.ts';
import admin from './index.ts';

let t: TestApp;
afterEach(async () => {
  await t.close();
});

const auditOf = async (staff: TestMember, query: Record<string, string> = {}): Promise<AuditEntry[]> =>
  (await staff.get<Page<AuditEntry>>('/api/admin/audit', { query })).data.items;

describe('authorization', () => {
  it('keeps members out of everything, lets moderators into the queue only, and admins everywhere', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin' });
    const mod = await t.signUp({ role: 'moderator' });
    const member = await t.signUp();
    const report = (await member.post<ReportReceipt>('/api/reports', { targetType: 'post', targetId: 'p1', reason: 'Spam' })).data;

    const adminOnly: [string, string, unknown?][] = [
      ['GET', '/api/admin/overview'],
      ['GET', '/api/admin/members'],
      ['GET', `/api/admin/members/${member.id}`],
      ['PATCH', `/api/admin/members/${member.id}/role`, { role: 'moderator' }],
      ['PATCH', `/api/admin/members/${member.id}/tier`, { tier: 'pro' }],
      ['PATCH', `/api/admin/members/${member.id}/credits`, { aiCredits: 5 }],
      ['POST', `/api/admin/members/${member.id}/suspend`, {}],
      ['POST', `/api/admin/members/${member.id}/reinstate`],
      ['POST', `/api/admin/members/${member.id}/revoke-sessions`],
      ['GET', '/api/admin/settings'],
      ['PUT', '/api/admin/settings/registration', { mode: 'closed' }],
      ['GET', '/api/admin/announcements'],
      ['POST', '/api/admin/announcements', { title: 'Hello there', body: 'Body' }],
      ['GET', '/api/admin/content'],
      ['POST', '/api/admin/content/reload'],
      ['GET', '/api/admin/audit'],
    ];
    const staffOnly: [string, string, unknown?][] = [
      ['GET', '/api/admin/reports'],
      ['GET', '/api/admin/reports/counts'],
      ['PATCH', `/api/admin/reports/${report.id}`, { note: 'Looking into it' }],
      ['POST', `/api/admin/reports/${report.id}/dismiss`, {}],
      ['POST', `/api/admin/reports/${report.id}/reopen`],
      ['POST', `/api/admin/reports/${report.id}/resolve`, {}],
    ];

    for (const [method, path, body] of [...adminOnly, ...staffOnly]) {
      expect((await t.anon.request(method, path, { body })).status, `visitor ${method} ${path}`).toBe(401);
      expect((await member.request(method, path, { body })).status, `member ${method} ${path}`).toBe(403);
    }
    for (const [method, path, body] of adminOnly) {
      expect((await mod.request(method, path, { body })).status, `moderator ${method} ${path}`).toBe(403);
    }
    // Nothing a refused request asked for has happened.
    expect(member.fresh()).toMatchObject({ role: 'member', tier: 'free' });
    expect(t.ctx.registration.mode()).toBe('open');

    for (const [method, path, body] of staffOnly) {
      expect((await mod.request(method, path, { body })).status, `moderator ${method} ${path}`).toBe(200);
    }
    for (const [method, path, body] of adminOnly) {
      const res = await boss.request(method, path, { body });
      expect([200, 201], `admin ${method} ${path}`).toContain(res.status);
    }
    expect((await t.anon.post('/api/reports', { targetType: 'post', targetId: 'p1', reason: 'Spam' })).status).toBe(401);
  });
});

describe('reports and the moderation queue', () => {
  it('takes reports from members, groups them by target and lets moderators close them with notes', async () => {
    t = createTestApp({ modules: [admin] });
    const mod = await t.signUp({ role: 'moderator', name: 'Mo Derator' });
    const ada = await t.signUp({ name: 'Ada' });
    const grace = await t.signUp({ name: 'Grace' });
    const troll = await t.signUp({ name: 'Troll', handle: 'troll' });
    const inbox = await mod.listen();

    const invalid = await ada.post('/api/reports', { targetType: 'page', targetId: '', reason: '  ' });
    expect(invalid.status).toBe(400);
    expect((invalid.error?.details as { path: string[] }[]).map((issue) => issue.path[0]).sort()).toEqual(['reason', 'targetId', 'targetType']);
    expect((await ada.post('/api/reports', { targetType: 'user', targetId: 'nobody', reason: 'x' })).status).toBe(404);
    expect((await ada.post('/api/reports', { targetType: 'user', targetId: ada.id, reason: 'x' })).status).toBe(400);

    const first = await ada.post<ReportReceipt>('/api/reports', { targetType: 'post', targetId: 'post_1', reason: 'This is an advert' });
    expect(first.status).toBe(201);
    expect(first.data).toMatchObject({ status: 'open', created: true });
    expect((await inbox.next<{ id: string }>('admin.report_created')).data.id).toBe(first.data.id);

    // The same member reporting the same thing again does not create a second report.
    const repeat = await ada.post<ReportReceipt>('/api/reports', { targetType: 'post', targetId: 'post_1', reason: 'Still there' });
    expect(repeat.status).toBe(200);
    expect(repeat.data).toEqual({ id: first.data.id, status: 'open', created: false });

    await grace.post('/api/reports', { targetType: 'post', targetId: 'post_1', reason: 'Spam link' });
    await grace.post('/api/reports', { targetType: 'comment', targetId: 'comment_9', reason: 'Insult' });
    // A member can be reported by id or by handle.
    const aboutTroll = await ada.post<ReportReceipt>('/api/reports', { targetType: 'user', targetId: '@troll', reason: 'Harassing people in messages' });
    expect(aboutTroll.status).toBe(201);

    expect((await mod.get<ReportCounts>('/api/admin/reports/counts')).data).toEqual({ open: 4, resolved: 0, dismissed: 0 });
    const queue = (await mod.get<Page<Report>>('/api/admin/reports')).data.items;
    expect(queue.map((report) => `${report.targetType}:${report.targetId}`)).toEqual([`user:${troll.id}`, 'comment:comment_9', 'post:post_1', 'post:post_1']);
    expect(queue[0]).toMatchObject({
      reason: 'Harassing people in messages',
      reporter: { id: ada.id, name: 'Ada' },
      targetUser: { id: troll.id, handle: 'troll', status: 'active', role: 'member' },
      reportsOnTarget: 1,
      note: '',
      closedBy: null,
    });
    expect(queue[2]).toMatchObject({ targetUser: null, reportsOnTarget: 2, openOnTarget: 2 });
    expect((await mod.get<Page<Report>>('/api/admin/reports', { query: { targetType: 'comment' } })).data.items).toHaveLength(1);
    const paged = await mod.get<Page<Report>>('/api/admin/reports', { query: { limit: 3 } });
    expect(paged.data.items).toHaveLength(3);
    expect((await mod.get<Page<Report>>('/api/admin/reports', { query: { limit: 3, cursor: paged.data.nextCursor ?? '' } })).data.items).toHaveLength(1);

    const noted = await mod.patch<Report>(`/api/admin/reports/${first.data.id}`, { note: 'Checking with the author' });
    expect(noted.data).toMatchObject({ status: 'open', note: 'Checking with the author' });

    // Resolving one report about the post closes the other open one about it too.
    const resolved = await mod.post<Report>(`/api/admin/reports/${first.data.id}/resolve`, { note: 'Removed the post', action: 'content_removed' });
    expect(resolved.data).toMatchObject({ status: 'resolved', action: 'content_removed', note: 'Removed the post', closedBy: { id: mod.id }, openOnTarget: 0 });
    expect(resolved.data.closedAt).not.toBeNull();
    expect((await mod.post(`/api/admin/reports/${first.data.id}/resolve`, {})).status).toBe(409);
    expect((await mod.post('/api/admin/reports/missing/resolve', {})).status).toBe(404);

    const dismissed = await mod.post<Report>(`/api/admin/reports/${aboutTroll.data.id}/dismiss`, { note: 'No evidence', action: 'member_suspended' });
    expect(dismissed.data).toMatchObject({ status: 'dismissed', action: null, note: 'No evidence' });
    expect((await mod.get<ReportCounts>('/api/admin/reports/counts')).data).toEqual({ open: 1, resolved: 2, dismissed: 1 });
    expect((await mod.get<Page<Report>>('/api/admin/reports', { query: { status: 'resolved' } })).data.items).toHaveLength(2);
    expect((await mod.get<Page<Report>>('/api/admin/reports', { query: { status: 'all' } })).data.items).toHaveLength(4);

    const reopened = await mod.post<Report>(`/api/admin/reports/${aboutTroll.data.id}/reopen`);
    expect(reopened.data).toMatchObject({ status: 'open', closedBy: null, closedAt: null, note: 'No evidence' });
    expect((await mod.post(`/api/admin/reports/${aboutTroll.data.id}/reopen`)).status).toBe(409);
    // Ada may report the post again now that her first report is closed.
    expect((await ada.post<ReportReceipt>('/api/reports', { targetType: 'post', targetId: 'post_1', reason: 'It is back' })).data.created).toBe(true);

    expect(t.ctx.stats.collect().admin).toMatchObject({ openReports: 3, reportsLast7Days: 5 });
    const boss = await t.signUp({ role: 'admin' });
    const log = await auditOf(boss);
    expect(log.map((entry) => entry.action)).toEqual(['admin.report_reopened', 'admin.report_dismissed', 'admin.report_resolved']);
    expect(log[2]).toMatchObject({ actor: { id: mod.id }, actorName: 'Mo Derator', targetType: 'post', targetId: 'post_1', summary: 'Resolved 2 reports about the post post_1: Removed the post' });
    expect(log[1]?.summary).toBe('Dismissed a report about the member Troll (@troll): No evidence');
  });

  it('closes only the one report when asked to', async () => {
    t = createTestApp({ modules: [admin] });
    const mod = await t.signUp({ role: 'moderator' });
    const ada = await t.signUp();
    const grace = await t.signUp();
    const mine = (await ada.post<ReportReceipt>('/api/reports', { targetType: 'comment', targetId: 'c1', reason: 'Rude' })).data;
    await grace.post('/api/reports', { targetType: 'comment', targetId: 'c1', reason: 'Off topic' });

    const closed = await mod.post<Report>(`/api/admin/reports/${mine.id}/dismiss`, { applyToTarget: false });
    expect(closed.data).toMatchObject({ status: 'dismissed', reportsOnTarget: 2, openOnTarget: 1 });
  });

  it('resolves the open reports about a post or comment as soon as it is deleted, whoever deleted it', async () => {
    t = createTestApp({ modules: [admin] });
    const mod = await t.signUp({ role: 'moderator', name: 'Mo Derator' });
    const author = await t.signUp({ name: 'Author' });
    const ada = await t.signUp({ name: 'Ada' });
    const grace = await t.signUp({ name: 'Grace' });
    const inbox = await mod.listen();

    await ada.post('/api/reports', { targetType: 'post', targetId: 'post_1', reason: 'Advert' });
    await grace.post('/api/reports', { targetType: 'post', targetId: 'post_1', reason: 'Spam link' });
    await ada.post('/api/reports', { targetType: 'comment', targetId: 'comment_9', reason: 'Insult' });
    const untouched = (await ada.post<ReportReceipt>('/api/reports', { targetType: 'post', targetId: 'post_2', reason: 'Off topic' })).data;
    // One of the reports about the post was dismissed earlier; a deletion does not rewrite that decision.
    const [dismissedEarlier] = (await mod.get<Page<Report>>('/api/admin/reports', { query: { targetType: 'post' } })).data.items.filter((report) => report.reason === 'Advert');
    await mod.post(`/api/admin/reports/${dismissedEarlier?.id}/dismiss`, { note: 'Looked fine to me', applyToTarget: false });
    expect((await mod.get<ReportCounts>('/api/admin/reports/counts')).data).toEqual({ open: 3, resolved: 0, dismissed: 1 });

    // The community module announces deletions; here the author deletes their comment and a moderator removes the post.
    t.ctx.bus.emit('comment.deleted', { commentId: 'comment_9', postId: 'post_1', authorId: author.id, deletedBy: author.id });
    t.ctx.bus.emit('post.deleted', { postId: 'post_1', authorId: author.id, deletedBy: mod.id });
    await t.settled();

    const open = (await mod.get<Page<Report>>('/api/admin/reports')).data.items;
    expect(open.map((report) => report.id)).toEqual([untouched.id]);
    expect((await mod.get<ReportCounts>('/api/admin/reports/counts')).data).toEqual({ open: 1, resolved: 2, dismissed: 1 });
    expect((await inbox.next<{ status: string }>('admin.report_updated')).data).toMatchObject({ status: 'dismissed' });
    expect((await inbox.next<{ targetType: string; targetId: string }>('admin.report_updated')).data).toMatchObject({ targetType: 'comment', targetId: 'comment_9', status: 'resolved' });

    const resolved = (await mod.get<Page<Report>>('/api/admin/reports', { query: { status: 'resolved' } })).data.items;
    expect(resolved.map((report) => `${report.targetType}:${report.targetId}`)).toEqual(['comment:comment_9', 'post:post_1']);
    expect(resolved[0]).toMatchObject({ action: 'content_removed', closedBy: null, note: 'Closed automatically: the author deleted the comment.' });
    expect(resolved[1]).toMatchObject({ action: 'content_removed', closedBy: { id: mod.id }, note: 'Closed automatically: Mo Derator removed the post.', reason: 'Spam link' });
    expect(resolved[1]?.closedAt).not.toBeNull();

    const boss = await t.signUp({ role: 'admin' });
    const log = (await auditOf(boss, { action: 'admin.report_resolved' })).map((entry) => `${entry.actorName}: ${entry.summary}`);
    expect(log).toEqual([
      'Mo Derator: Resolved a report about the post post_1: Mo Derator removed the post',
      'System: Resolved a report about the comment comment_9: the author deleted the comment',
    ]);

    // The moderator who removed the post then records the outcome, as the queue does: it is the outcome the
    // report already has, so it succeeds and their note is added. A different decision is still a conflict.
    const postReport = resolved[1]?.id ?? '';
    const confirmed = await mod.post<Report>(`/api/admin/reports/${postReport}/resolve`, { action: 'content_removed', note: 'Removed from the moderation queue.' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.data).toMatchObject({ status: 'resolved', action: 'content_removed', note: 'Closed automatically: Mo Derator removed the post.\nRemoved from the moderation queue.' });
    expect((await mod.post(`/api/admin/reports/${postReport}/resolve`, { action: 'member_warned' })).status).toBe(409);
    expect((await mod.post(`/api/admin/reports/${postReport}/dismiss`, {})).status).toBe(409);

    // A comment also goes when the author of its post deletes the post. That member is not staff: they are
    // not named as the one who closed the report, and nothing is written to the audit log in their name.
    await grace.post('/api/reports', { targetType: 'comment', targetId: 'comment_10', reason: 'Rude' });
    t.ctx.bus.emit('comment.deleted', { commentId: 'comment_10', postId: 'post_3', authorId: ada.id, deletedBy: author.id });
    const [swept] = (await mod.get<Page<Report>>('/api/admin/reports', { query: { status: 'resolved' } })).data.items;
    expect(swept).toMatchObject({ targetId: 'comment_10', closedBy: null, note: 'Closed automatically: the comment was deleted together with its post.' });
    expect((await auditOf(boss, { action: 'admin.report_resolved' }))[0]).toMatchObject({ actor: null, actorName: 'System' });

    // Deleting something nobody reported, or reported and already closed, writes nothing.
    t.ctx.bus.emit('post.deleted', { postId: 'post_1', authorId: author.id, deletedBy: mod.id });
    t.ctx.bus.emit('post.deleted', { postId: 'post_77', authorId: author.id, deletedBy: author.id });
    expect(await auditOf(boss, { action: 'admin.report_resolved' })).toHaveLength(3);
  });

  it('resolves the reports about a member who closes their account', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin' });
    const ada = await t.signUp();
    const leaving = await t.signUp({ name: 'Leaving', handle: 'leaving' });
    await ada.post('/api/reports', { targetType: 'user', targetId: leaving.id, reason: 'Unfinished profile' });

    t.ctx.users.close(leaving.id);
    await t.settled();

    expect((await boss.get<ReportCounts>('/api/admin/reports/counts')).data).toEqual({ open: 0, resolved: 1, dismissed: 0 });
    const [report] = (await boss.get<Page<Report>>('/api/admin/reports', { query: { status: 'resolved' } })).data.items;
    expect(report).toMatchObject({ action: 'none', closedBy: null, note: 'Closed automatically: the member closed their account.', targetUser: { id: leaving.id, status: 'deleted' } });
  });

  it('limits how many reports one member can send', async () => {
    t = createTestApp({ modules: [admin], rateLimits: true });
    const ada = await t.signUp();
    for (let i = 0; i < 20; i++) {
      expect((await ada.post('/api/reports', { targetType: 'post', targetId: `p${i}`, reason: 'Spam' })).status).toBe(201);
    }
    const limited = await ada.post('/api/reports', { targetType: 'post', targetId: 'p20', reason: 'Spam' });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).not.toBeNull();
  });
});

describe('members', () => {
  it('lists members with search, filters, sorting and cursors', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin', name: 'Boss', email: 'boss@example.com' });
    const ada = await t.signUp({ name: 'Ada Lovelace', handle: 'ada', email: 'ada@lovelace.dev', tier: 'pro' });
    const grace = await t.signUp({ name: 'Grace Hopper', handle: 'grace', email: 'grace@navy.example', tier: 'elite', role: 'moderator' });
    const linus = await t.signUp({ name: 'Linus', handle: 'linus', email: 'linus@example.com' });
    linus.update({ status: 'suspended' });
    const list = async (query: Record<string, string | number>) => (await boss.get<Page<AdminMember>>('/api/admin/members', { query })).data;

    const everyone = await list({});
    expect(everyone.items.map((member) => member.handle)).toEqual(['linus', 'grace', 'ada', boss.handle]);
    expect(everyone.items[2]).toEqual({
      id: ada.id,
      email: 'ada@lovelace.dev',
      handle: 'ada',
      name: 'Ada Lovelace',
      avatarUrl: null,
      role: 'member',
      tier: 'pro',
      status: 'active',
      xp: 0,
      level: 1,
      aiCredits: 600,
      onboarded: true,
      createdAt: ada.me.joinedAt,
      lastSeenAt: null,
    });
    expect(JSON.stringify(everyone)).not.toMatch(/password|hash/i);

    expect((await list({ sort: 'oldest' })).items.map((member) => member.handle)).toEqual([boss.handle, 'ada', 'grace', 'linus']);
    expect((await list({ q: 'LOVELACE' })).items.map((member) => member.handle)).toEqual(['ada']);
    expect((await list({ q: 'navy.example' })).items.map((member) => member.handle)).toEqual(['grace']);
    expect((await list({ q: 'lin' })).items.map((member) => member.handle)).toEqual(['linus']);
    expect((await list({ tier: 'elite' })).items.map((member) => member.handle)).toEqual(['grace']);
    expect((await list({ role: 'admin' })).items.map((member) => member.id)).toEqual([boss.id]);
    expect((await list({ status: 'suspended' })).items.map((member) => member.handle)).toEqual(['linus']);
    expect((await list({ tier: 'free', status: 'active' })).items.map((member) => member.id)).toEqual([boss.id]);
    expect((await list({ q: 'nobody-by-this-name' })).items).toEqual([]);

    const firstPage = await list({ limit: 3 });
    expect(firstPage.items).toHaveLength(3);
    const secondPage = await list({ limit: 3, cursor: firstPage.nextCursor ?? '' });
    expect(secondPage.items.map((member) => member.id)).toEqual([boss.id]);
    expect(secondPage.nextCursor).toBeNull();

    // "Recently active" puts members who were seen first, the most recent at the top.
    // (The admin making these requests has been seen too, a moment ago: later than both of them.)
    t.ctx.db.run('UPDATE users SET last_seen_at = ? WHERE id = ?', '2020-03-01T10:00:00.000Z', ada.id);
    t.ctx.db.run('UPDATE users SET last_seen_at = ? WHERE id = ?', '2020-03-02T10:00:00.000Z', grace.id);
    const active = await list({ sort: 'recently_active', limit: 2 });
    expect(active.items.map((member) => member.handle)).toEqual([boss.handle, 'grace']);
    const activeRest = await list({ sort: 'recently_active', limit: 2, cursor: active.nextCursor ?? '' });
    expect(activeRest.items.map((member) => member.handle)).toEqual(['ada', 'linus']);
    expect(activeRest.nextCursor).toBeNull();
    expect((await boss.get('/api/admin/members', { query: { cursor: 'not-a-cursor' } })).status).toBe(400);
    expect((await boss.get('/api/admin/members', { query: { tier: 'platinum' } })).status).toBe(400);
  });

  it('shows one member in detail and changes role, plan and credits with an audit trail', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin', name: 'Boss' });
    const ada = await t.signUp({ name: 'Ada', handle: 'ada', aiCredits: 7 });
    const tierChanges: DomainEvents['tier.changed'][] = [];
    t.ctx.bus.on('tier.changed', (change) => void tierChanges.push(change));
    await ada.post('/api/reports', { targetType: 'user', targetId: boss.id, reason: 'Testing' });
    const other = await t.signUp();
    await other.post('/api/reports', { targetType: 'user', targetId: ada.id, reason: 'Testing' });

    const promoted = await boss.patch<AdminMember>(`/api/admin/members/${ada.id}/role`, { role: 'moderator' });
    expect(promoted.data.role).toBe('moderator');
    expect((await boss.patch(`/api/admin/members/${ada.id}/role`, { role: 'owner' })).status).toBe(400);
    const self = await boss.patch(`/api/admin/members/${boss.id}/role`, { role: 'member' });
    expect(self.status).toBe(409);
    expect(boss.fresh().role).toBe('admin');
    expect((await boss.patch('/api/admin/members/missing/role', { role: 'member' })).status).toBe(404);

    const upgraded = await boss.patch<AdminMember>(`/api/admin/members/${ada.id}/tier`, { tier: 'elite' });
    // The plan moves here; what it adds to the AI credits is the AI module's decision (it hears `tier.changed`).
    expect(upgraded.data).toMatchObject({ tier: 'elite', aiCredits: 7 });
    expect(tierChanges).toEqual([{ userId: ada.id, from: 'free', to: 'elite', source: 'admin' }]);
    // Asking for the plan the member already has changes nothing and is not logged again.
    await boss.patch(`/api/admin/members/${ada.id}/tier`, { tier: 'elite' });
    const downgraded = await boss.patch<AdminMember>(`/api/admin/members/${ada.id}/tier`, { tier: 'pro' });
    expect(downgraded.data).toMatchObject({ tier: 'pro', aiCredits: 7 });
    expect(tierChanges).toHaveLength(2);

    expect((await boss.patch<AdminMember>(`/api/admin/members/${ada.id}/credits`, { aiCredits: 42 })).data.aiCredits).toBe(42);
    expect((await boss.patch(`/api/admin/members/${ada.id}/credits`, { aiCredits: -1 })).status).toBe(400);
    expect((await boss.patch(`/api/admin/members/${ada.id}/credits`, { aiCredits: 1.5 })).status).toBe(400);

    const detail = (await boss.get<AdminMemberDetail>(`/api/admin/members/${ada.id}`)).data;
    expect(detail).toMatchObject({ id: ada.id, role: 'moderator', tier: 'pro', aiCredits: 42, reports: { against: 1, openAgainst: 1, filed: 1 } });
    expect(detail.sessions).toMatchObject([{ userAgent: 'vitest', current: false }]);
    expect(detail.history.map((entry) => entry.action)).toEqual([
      'admin.member_credits_set',
      'admin.member_tier_changed',
      'admin.member_tier_changed',
      'admin.member_role_changed',
    ]);
    expect(detail.history[3]).toMatchObject({ actor: { id: boss.id }, summary: 'Changed the role of Ada (@ada) from member to moderator' });
    expect(detail.history[2]?.summary).toBe('Changed the plan of Ada (@ada) from Explorer to Elite');
    expect((await boss.get('/api/admin/members/missing')).status).toBe(404);
    const own = (await boss.get<AdminMemberDetail>(`/api/admin/members/${boss.id}`)).data;
    expect(own.sessions).toMatchObject([{ current: true }]);
  });

  it('suspends, reinstates and signs members out', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ name: 'Ada', handle: 'ada' });
    const second = t.ctx.auth.createSession(ada.id, { userAgent: 'phone' });
    const phone = t.client({ Authorization: `Bearer ${second.token}` });

    expect((await boss.post(`/api/admin/members/${boss.id}/suspend`, {})).status).toBe(409);

    const revoked = await boss.post<{ revoked: number }>(`/api/admin/members/${ada.id}/revoke-sessions`);
    expect(revoked.data).toEqual({ revoked: 2 });
    expect((await ada.get('/api/auth/me')).status).toBe(401);
    expect((await phone.get('/api/auth/me')).status).toBe(401);
    // Revoking your own sessions keeps the one you are using.
    t.ctx.auth.createSession(boss.id);
    expect((await boss.post<{ revoked: number }>(`/api/admin/members/${boss.id}/revoke-sessions`)).data).toEqual({ revoked: 1 });
    expect((await boss.get('/api/auth/me')).status).toBe(200);

    const suspended = await boss.post<AdminMember>(`/api/admin/members/${ada.id}/suspend`, { reason: 'Repeated spam' });
    expect(suspended.data.status).toBe('suspended');
    const login = await t.anon.post('/api/auth/login', { email: ada.email, password: TEST_PASSWORD });
    expect(login.status).toBe(403);

    const reinstated = await boss.post<AdminMember>(`/api/admin/members/${ada.id}/reinstate`);
    expect(reinstated.data.status).toBe('active');
    expect((await t.anon.post<{ user: Me }>('/api/auth/login', { email: ada.email, password: TEST_PASSWORD })).data.user.id).toBe(ada.id);

    const log = await auditOf(boss, { targetId: ada.id });
    expect(log.map((entry) => entry.summary)).toEqual([
      'Reinstated Ada (@ada)',
      'Suspended Ada (@ada): Repeated spam',
      'Signed Ada (@ada) out of 2 sessions',
    ]);
  });
});

describe('accounts their owners closed', () => {
  it('lists them apart, counts them apart and refuses to change or reopen them', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin' });
    await t.signUp({ tier: 'pro' });
    const gone = await t.signUp({ name: 'Gone Soon', tier: 'pro' });
    t.ctx.users.close(gone.id);

    const closed = (await boss.get<Page<AdminMember>>('/api/admin/members', { query: { status: 'deleted' } })).data.items;
    expect(closed).toMatchObject([{ id: gone.id, status: 'deleted', name: 'Deleted member' }]);
    expect((await boss.get<Page<AdminMember>>('/api/admin/members', { query: { status: 'active' } })).data.items).toHaveLength(2);
    expect((await boss.get<AdminMemberDetail>(`/api/admin/members/${gone.id}`)).data).toMatchObject({ status: 'deleted', sessions: [] });

    const attempts = [
      await boss.patch(`/api/admin/members/${gone.id}/role`, { role: 'moderator' }),
      await boss.patch(`/api/admin/members/${gone.id}/tier`, { tier: 'elite' }),
      await boss.patch(`/api/admin/members/${gone.id}/credits`, { aiCredits: 5 }),
      await boss.post(`/api/admin/members/${gone.id}/suspend`, {}),
      await boss.post(`/api/admin/members/${gone.id}/reinstate`),
    ];
    for (const res of attempts) {
      expect(res.status).toBe(409);
      expect(res.error?.message).toBe('This account was closed by its owner. It cannot be changed or reopened.');
    }
    expect(t.ctx.users.getById(gone.id)).toMatchObject({ status: 'deleted', role: 'member', tier: 'pro' });
    expect(await auditOf(boss, { targetId: gone.id })).toEqual([]);

    const overview = (await boss.get<AdminOverview>('/api/admin/overview')).data;
    expect(overview.members).toMatchObject({ total: 2, closed: 1, suspended: 0, byTier: { free: 1, pro: 1, elite: 0 }, byRole: { member: 1, admin: 1 } });
  });
});

describe('overview', () => {
  it('reports members by plan, sign-ups per day and every module counter', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin' });
    await t.signUp({ tier: 'pro' });
    await t.signUp({ tier: 'pro', role: 'moderator' });
    const old = await t.signUp({ tier: 'elite' });
    const older = await t.signUp();
    older.update({ status: 'suspended' });
    const daysAgo = (days: number): string => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    t.ctx.db.run('UPDATE users SET created_at = ? WHERE id = ?', daysAgo(3), old.id);
    t.ctx.db.run('UPDATE users SET created_at = ? WHERE id = ?', daysAgo(10), older.id);
    await boss.post('/api/reports', { targetType: 'post', targetId: 'p1', reason: 'Spam' });

    const week = (await boss.get<AdminOverview>('/api/admin/overview', { query: { days: 7 } })).data;
    expect(week.members).toMatchObject({
      total: 5,
      byTier: { free: 2, pro: 2, elite: 1 },
      byRole: { member: 3, moderator: 1, admin: 1 },
      suspended: 1,
      onboarded: 5,
      online: 0,
    });
    expect(week.signups).toHaveLength(7);
    expect(week.signups.at(-1)).toEqual({ date: new Date().toISOString().slice(0, 10), count: 3 });
    expect(week.signups.find((day) => day.date === daysAgo(3).slice(0, 10))?.count).toBe(1);
    expect(week.signupTotals).toEqual({ current: 4, previous: 1 });
    expect(week.reports).toEqual({ open: 1, resolved: 0, dismissed: 0 });
    expect(week.stats.members).toMatchObject({ total: 5, pro: 2, elite: 1 });
    expect(week.stats.library).toMatchObject({ tracks: 2, lessons: 6, problems: 1 });
    expect(week.stats.admin).toMatchObject({ openReports: 1 });
    expect(week.platform).toMatchObject({ registration: 'open', features: { ai: false, billing: false }, contentProblems: 1 });

    const month = (await boss.get<AdminOverview>('/api/admin/overview')).data;
    expect(month.signups).toHaveLength(30);
    expect(month.signupTotals).toEqual({ current: 5, previous: 0 });
    expect((await boss.get('/api/admin/overview', { query: { days: 12 } })).status).toBe(400);
  });
});

describe('platform settings and announcements', () => {
  it('changes who can join, immediately and for the public configuration', async () => {
    t = createTestApp({ modules: [admin], adminEmail: 'owner@example.com' });
    const boss = await t.signUp({ role: 'admin' });

    const before = (await boss.get<PlatformSettings>('/api/admin/settings')).data;
    expect(before.registration).toEqual({ mode: 'open', configured: 'open', overridden: false });
    expect(before.server).toMatchObject({ environment: 'test', publicUrl: 'http://localhost', standalone: false, adminEmail: 'owner@example.com' });
    expect(JSON.stringify(before)).not.toContain('test-secret');

    const closed = await boss.put<PlatformSettings>('/api/admin/settings/registration', { mode: 'closed' });
    expect(closed.data.registration).toEqual({ mode: 'closed', configured: 'open', overridden: true });
    expect((await t.anon.get<PublicConfig>('/api/config')).data.registrationOpen).toBe(false);
    const refused = await t.anon.post('/api/auth/register', { email: 'new@example.com', password: TEST_PASSWORD, name: 'New' });
    expect(refused.status).toBe(403);

    await boss.put('/api/admin/settings/registration', { mode: 'invite' });
    expect((await t.anon.get<PublicConfig>('/api/config')).data).toMatchObject({ registrationOpen: true, inviteOnly: true });
    expect((await boss.put('/api/admin/settings/registration', { mode: 'sometimes' })).status).toBe(400);

    const reset = await boss.put<PlatformSettings>('/api/admin/settings/registration', { mode: null });
    expect(reset.data.registration).toEqual({ mode: 'open', configured: 'open', overridden: false });
    expect((await t.anon.post('/api/auth/register', { email: 'new@example.com', password: TEST_PASSWORD, name: 'New' })).status).toBe(201);

    const log = await auditOf(boss, { action: 'admin.registration_changed' });
    expect(log.map((entry) => entry.summary)).toEqual([
      'Changed registration from invite only to open to everyone',
      'Changed registration from closed to invite only',
      'Changed registration from open to everyone to closed',
    ]);
  });

  it('broadcasts an announcement as a domain event and keeps a history', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin', name: 'Boss' });
    await t.signUp({ tier: 'pro' });
    await t.signUp({ tier: 'elite' });
    const gone = await t.signUp({ tier: 'elite' });
    gone.update({ status: 'suspended' });
    const sent: DomainEvents['announcement.created'][] = [];
    t.ctx.bus.on('announcement.created', (announcement) => void sent.push(announcement));

    const invalid = await boss.post('/api/admin/announcements', { title: 'Hi', body: '', link: 'javascript:alert(1)', minTier: 'gold' });
    expect(invalid.status).toBe(400);
    expect((invalid.error?.details as { path: string[] }[]).map((issue) => issue.path[0]).sort()).toEqual(['body', 'link', 'minTier', 'title']);
    expect((await boss.post('/api/admin/announcements', { title: 'Protocol relative', body: 'x', link: '//evil.example' })).status).toBe(400);
    expect(sent).toEqual([]);

    const everyone = await boss.post<Announcement>('/api/admin/announcements', { title: 'New track is live', body: 'Positioning is out today.', link: '/learn' });
    expect(everyone.status).toBe(201);
    expect(everyone.data).toMatchObject({ title: 'New track is live', link: '/learn', minTier: 'free', audience: 3, createdBy: { id: boss.id } });
    const paid = await boss.post<Announcement>('/api/admin/announcements', { title: 'Elite roundtable', body: 'Thursday.', minTier: 'elite', link: '' });
    expect(paid.data).toMatchObject({ minTier: 'elite', audience: 1, link: null });
    expect(sent).toEqual([
      { title: 'New track is live', body: 'Positioning is out today.', link: '/learn', minTier: 'free' },
      { title: 'Elite roundtable', body: 'Thursday.', link: null, minTier: 'elite' },
    ]);

    const history = (await boss.get<Page<Announcement>>('/api/admin/announcements')).data;
    expect(history.items.map((announcement) => announcement.title)).toEqual(['Elite roundtable', 'New track is live']);
    expect(t.ctx.stats.collect().admin).toMatchObject({ announcements: 2 });
    const log = await auditOf(boss, { action: 'admin.announcement_sent' });
    expect(log.map((entry) => entry.summary)).toEqual([
      'Sent the announcement "Elite roundtable" to Elite members and above',
      'Sent the announcement "New track is live" to every member',
    ]);
  });
});

describe('content health', () => {
  it('reports lesson counts per track and the files that failed validation, and reloads on request', async () => {
    t = createTestApp({ modules: [admin], writableContent: true });
    const boss = await t.signUp({ role: 'admin' });

    const health = (await boss.get<ContentHealth>('/api/admin/content')).data;
    expect(health.totals).toMatchObject({ tracks: 2, lessons: 6 });
    expect(health.tracks.map((track) => track.id)).toEqual([...FIXTURE.tracks]);
    const offers = health.tracks.find((track) => track.id === 'offers');
    expect(offers).toMatchObject({ hasCurriculum: true, published: 4 });
    expect(offers?.planned).toBeGreaterThan(4);
    expect(offers?.missing).toBe((offers?.planned ?? 0) - 4);
    expect(offers?.freeLessons).toBeGreaterThan(0);
    expect(health.totals.planned).toBe(health.tracks.reduce((sum, track) => sum + track.planned, 0));
    expect(health.problemCount).toBe(1);
    // Paths are relative to the content directory: no server paths leak into the page.
    expect(health.problems).toMatchObject([{ file: FIXTURE.invalidFile }]);
    expect(health.problems[0]?.errors.length).toBeGreaterThan(0);

    const dir = t.ctx.config.contentDir;
    writeFileSync(join(dir, 'lessons', 'offers', 'another-broken-draft.md'), '# Not a lesson\n\nNo front matter here.\n');
    expect((await boss.get<ContentHealth>('/api/admin/content')).data.problemCount).toBe(1);

    const reloaded = await boss.post<ContentReloadResult>('/api/admin/content/reload');
    expect(reloaded.data).toMatchObject({ ok: true, tracks: 2, lessons: 6, problems: 2, error: null });
    const after = (await boss.get<ContentHealth>('/api/admin/content')).data;
    expect(after.revision).toBe(health.revision + 1);
    expect(after.problems.map((problem) => problem.file).sort()).toEqual([FIXTURE.invalidFile, 'lessons/offers/another-broken-draft.md'].sort());

    const log = await auditOf(boss, { action: 'admin.content_reloaded' });
    expect(log[0]?.summary).toBe('Reloaded the library: 6 lessons in 2 tracks, 2 files with problems');
  });
});

describe('audit log', () => {
  it('records what other modules announce, and filters by module, actor, target and text', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin', name: 'Boss' });
    const ada = await t.signUp({ name: 'Ada', handle: 'ada' });

    t.ctx.bus.emit('admin.action', { actorId: boss.id, action: 'billing.code_created', targetType: 'code', targetId: 'c1', summary: 'Created the code LAUNCH' });
    t.ctx.bus.emit('admin.action', { actorId: null, action: 'billing.grant_expired', targetType: 'user', targetId: ada.id, summary: 'A grant ended' });
    t.ctx.bus.emit('admin.action', { actorId: 'someone-who-left', action: 'ai.connection_set', targetType: null, targetId: null, summary: 'Replaced the platform key' });
    await boss.post(`/api/admin/members/${ada.id}/suspend`, { reason: 'Spam' });

    const all = await auditOf(boss);
    expect(all.map((entry) => entry.action)).toEqual(['admin.member_suspended', 'ai.connection_set', 'billing.grant_expired', 'billing.code_created']);
    expect(all[1]).toMatchObject({ actor: null, actorName: 'System', targetType: null });
    expect(all[2]).toMatchObject({ actor: null, actorName: 'System' });
    expect(all[3]).toMatchObject({ actor: { id: boss.id, name: 'Boss' }, actorName: 'Boss' });

    expect((await auditOf(boss, { action: 'billing.' })).map((entry) => entry.action)).toEqual(['billing.grant_expired', 'billing.code_created']);
    expect((await auditOf(boss, { action: 'billing.code_created' })).map((entry) => entry.targetId)).toEqual(['c1']);
    expect(await auditOf(boss, { actor: boss.id })).toHaveLength(2);
    expect((await auditOf(boss, { targetType: 'user', targetId: ada.id })).map((entry) => entry.action)).toEqual(['admin.member_suspended', 'billing.grant_expired']);
    expect((await auditOf(boss, { q: 'LAUNCH' })).map((entry) => entry.action)).toEqual(['billing.code_created']);

    const page = await boss.get<Page<AuditEntry>>('/api/admin/audit', { query: { limit: 3 } });
    expect(page.data.items).toHaveLength(3);
    const rest = await boss.get<Page<AuditEntry>>('/api/admin/audit', { query: { limit: 3, cursor: page.data.nextCursor ?? '' } });
    expect(rest.data.items.map((entry) => entry.action)).toEqual(['billing.code_created']);
    expect(t.ctx.stats.collect().admin).toMatchObject({ actionsLast7Days: 4 });
  });
});

describe('seed', () => {
  it('adds a demo announcement and demo reports once, however often it runs', async () => {
    t = createTestApp({ modules: [admin] });
    const boss = await t.signUp({ role: 'admin', email: 'admin@demo.example.com' });
    const jo = await t.signUp({ email: 'jo@demo.example.com' });
    await t.signUp({ email: 'sam@demo.example.com' });
    await t.signUp({ email: 'priya@demo.example.com' });
    const sent: DomainEvents['announcement.created'][] = [];
    t.ctx.bus.on('announcement.created', (announcement) => void sent.push(announcement));

    await admin.seed?.(t.ctx);
    await admin.seed?.(t.ctx);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.title).toMatch(/^Demo announcement/);
    const queue = (await boss.get<Page<Report>>('/api/admin/reports')).data.items;
    expect(queue).toHaveLength(2);
    expect(queue.every((report) => report.targetUser?.id === jo.id && report.reason.startsWith('Demo report from the seed command'))).toBe(true);
    expect((await boss.get<Page<Announcement>>('/api/admin/announcements')).data.items).toHaveLength(1);
  });
});

describe('together with the billing module', () => {
  it('logs billing actions in the audit log, and billing follows a plan set in the console', async () => {
    t = createTestApp({ modules: [billing, admin] });
    const boss = await t.signUp({ role: 'admin', name: 'Boss' });
    const ada = await t.signUp({ name: 'Ada', handle: 'ada' });

    await boss.post('/api/billing/codes', { code: 'LAUNCH-PRO', tier: 'pro', durationDays: 30 });
    await boss.post('/api/billing/grants', { userId: ada.id, tier: 'pro', endsAt: new Date(Date.now() + 86_400_000).toISOString() });
    await boss.patch(`/api/admin/members/${ada.id}/tier`, { tier: 'elite' });

    const log = await auditOf(boss);
    expect(log.map((entry) => entry.action)).toEqual(['admin.member_tier_changed', 'billing.grant_created', 'billing.code_created']);
    expect(log[2]?.summary).toBe('Created the code LAUNCH-PRO (Pro for 30 days)');
    expect(log[1]).toMatchObject({ actor: { id: boss.id }, targetType: 'user', targetId: ada.id });

    // The console's decision replaces the time-limited grant: Ada stays Elite after it would have ended.
    const membership = (await ada.get<Membership>('/api/billing/membership')).data;
    expect(membership).toMatchObject({ tier: 'elite', source: 'grant', endsAt: null });
    const overview = (await boss.get<AdminOverview>('/api/admin/overview')).data;
    expect(overview.stats.billing).toMatchObject({ activeGrants: 1, activeCodes: 1 });
  });
});
