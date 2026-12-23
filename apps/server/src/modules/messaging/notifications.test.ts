import type { Page } from '@guild/shared';
import {
  type Notification,
  type NotificationNewPayload,
  type NotificationPreferences,
  type NotificationReadPayload,
  type UnreadCounts,
  NOTIFICATION_RETENTION_DAYS,
} from '@guild/shared/messaging';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newId } from '../../core/index.ts';
import { type TestApp, type TestMember, FIXTURE, createTestApp } from '../../testing.ts';
import messaging from './index.ts';
import { createNotifier } from './notifications.ts';

let t: TestApp;
beforeEach(() => {
  t = createTestApp({ modules: [messaging] });
});
afterEach(async () => {
  await t.close();
});

const list = async (member: TestMember, query: Record<string, string | number> = {}): Promise<Notification[]> =>
  (await member.get<Page<Notification>>('/api/messaging/notifications', { query })).data.items;

const comment = (author: TestMember, post: { id: string; author: TestMember }, extra: { parent?: TestMember; mentions?: TestMember[]; id?: string } = {}): void => {
  t.ctx.bus.emit('comment.created', {
    userId: author.id,
    commentId: extra.id ?? `c_${Math.random().toString(36).slice(2)}`,
    postId: post.id,
    postAuthorId: post.author.id,
    parentCommentAuthorId: extra.parent?.id ?? null,
    mentionedUserIds: (extra.mentions ?? []).map((member) => member.id),
  });
};

describe('notifications from community activity', () => {
  it('tells the post author and the parent comment author about a comment, once each', async () => {
    const author = await t.signUp({ name: 'Ada Author' });
    const parent = await t.signUp({ name: 'Pat Parent' });
    const commenter = await t.signUp({ name: 'Cory Commenter' });

    comment(commenter, { id: 'post1', author }, { parent });
    await t.settled();

    expect(await list(author)).toEqual([
      expect.objectContaining({
        type: 'comment',
        title: 'Cory Commenter commented on your post',
        link: '/community/post/post1',
        read: false,
        actorCount: 1,
        actor: expect.objectContaining({ id: commenter.id, handle: commenter.handle }),
      }),
    ]);
    expect(await list(parent)).toEqual([expect.objectContaining({ type: 'reply', title: 'Cory Commenter replied to your comment' })]);
    // Nobody is told about their own comment.
    expect(await list(commenter)).toEqual([]);
  });

  it('never notifies people about their own actions', async () => {
    const ada = await t.signUp();
    comment(ada, { id: 'post1', author: ada }, { parent: ada, mentions: [ada] });
    t.ctx.bus.emit('reaction.added', { userId: ada.id, targetType: 'post', targetId: 'post1', targetAuthorId: ada.id, postId: 'post1' });
    t.ctx.bus.emit('user.followed', { followerId: ada.id, followeeId: ada.id });
    t.ctx.bus.emit('post.created', { userId: ada.id, postId: 'post2', spaceId: 's1', lessonId: null, mentionedUserIds: [ada.id] });
    await t.settled();
    expect(await list(ada)).toEqual([]);
  });

  it('sends one notification per person when someone is the author, the parent and mentioned at once', async () => {
    const author = await t.signUp();
    const commenter = await t.signUp({ name: 'Cory' });
    const bystander = await t.signUp();

    comment(commenter, { id: 'post1', author }, { parent: author, mentions: [author, bystander] });
    await t.settled();

    expect((await list(author)).map((n) => n.title)).toEqual(['Cory replied to your comment']);
    expect((await list(bystander)).map((n) => n.title)).toEqual(['Cory mentioned you in a comment']);
  });

  it('collapses several comments on the same post into one unread notification', async () => {
    const author = await t.signUp();
    const cory = await t.signUp({ name: 'Cory' });
    const dana = await t.signUp({ name: 'Dana' });
    const eli = await t.signUp({ name: 'Eli' });
    const post = { id: 'post1', author };

    comment(cory, post);
    comment(dana, post);
    comment(cory, post);
    comment(eli, post);
    await t.settled();

    const items = await list(author);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'Eli and 2 others commented on your post', actorCount: 3, actor: { id: eli.id } });
    expect((await author.get<UnreadCounts>('/api/messaging/unread')).data.notifications).toBe(1);

    // Once it has been read, the next comment is news again.
    await author.post(`/api/messaging/notifications/${items[0]?.id}/read`);
    comment(dana, post);
    await t.settled();
    expect((await list(author)).map((n) => [n.title, n.read])).toEqual([
      ['Dana commented on your post', false],
      ['Eli and 2 others commented on your post', true],
    ]);
  });

  it('collapses reactions and ignores a repeat by the same member', async () => {
    const author = await t.signUp();
    const cory = await t.signUp({ name: 'Cory' });
    const dana = await t.signUp({ name: 'Dana' });
    const react = (member: TestMember, targetType: 'post' | 'comment' = 'post', targetId = 'post1'): void =>
      t.ctx.bus.emit('reaction.added', { userId: member.id, targetType, targetId, targetAuthorId: author.id, postId: 'post1' });

    react(cory);
    react(cory); // like, unlike, like again
    react(dana);
    react(cory, 'comment', 'comment9');
    await t.settled();

    const titles = (await list(author)).map((n) => n.title);
    expect(titles).toEqual(['Cory reacted to your comment', 'Dana and 1 other reacted to your post']);

    // Even after the notification was read, the same member reacting again the same day is not news.
    await author.post('/api/messaging/notifications/read-all');
    react(cory);
    await t.settled();
    expect(await list(author, { filter: 'unread' })).toEqual([]);
  });

  it('notifies about new followers and links to their profile', async () => {
    const ada = await t.signUp();
    const fan = await t.signUp({ name: 'Fran Fan', handle: 'fran' });
    const other = await t.signUp({ name: 'Otto' });

    t.ctx.bus.emit('user.followed', { followerId: fan.id, followeeId: ada.id });
    t.ctx.bus.emit('user.followed', { followerId: fan.id, followeeId: ada.id });
    await t.settled();
    expect(await list(ada)).toEqual([expect.objectContaining({ type: 'follow', title: 'Fran Fan started following you', link: '/u/fran' })]);

    t.ctx.bus.emit('user.followed', { followerId: other.id, followeeId: ada.id });
    await t.settled();
    expect((await list(ada)).map((n) => n.title)).toEqual(['Otto and 1 other started following you']);
  });

  it('notifies members who are mentioned in a post', async () => {
    const poster = await t.signUp({ name: 'Paula' });
    const ada = await t.signUp();
    t.ctx.bus.emit('post.created', { userId: poster.id, postId: 'post7', spaceId: 's1', lessonId: null, mentionedUserIds: [ada.id, ada.id, poster.id] });
    t.ctx.bus.emit('post.created', { userId: poster.id, postId: 'post7', spaceId: 's1', lessonId: null, mentionedUserIds: [ada.id] });
    await t.settled();
    expect(await list(ada)).toEqual([expect.objectContaining({ type: 'mention', title: 'Paula mentioned you in a post', link: '/community/post/post7' })]);
    expect(await list(poster)).toEqual([]);
  });

  it('keeps blocked members out of the notifications of whoever blocked them', async () => {
    const ada = await t.signUp({ handle: 'ada' });
    const troll = await t.signUp({ handle: 'troll' });
    await ada.post('/api/messaging/blocks', { handle: 'troll' });

    comment(troll, { id: 'post1', author: ada }, { mentions: [ada] });
    t.ctx.bus.emit('user.followed', { followerId: troll.id, followeeId: ada.id });
    await t.settled();
    expect(await list(ada)).toEqual([]);
  });
});

describe('notifications from progress, plans and announcements', () => {
  it('announces badges, level ups, completed tracks and plan changes', async () => {
    const ada = await t.signUp();

    t.ctx.bus.emit('badge.earned', { userId: ada.id, badgeId: 'first-lesson', badgeName: 'First Lesson' });
    t.ctx.bus.emit('badge.earned', { userId: ada.id, badgeId: 'first-lesson', badgeName: 'First Lesson' });
    t.ctx.bus.emit('xp.awarded', { userId: ada.id, amount: 10, reason: 'lesson', newXp: 90, newLevel: 1, leveledUp: false });
    t.ctx.bus.emit('xp.awarded', { userId: ada.id, amount: 50, reason: 'quiz', newXp: 140, newLevel: 2, leveledUp: true });
    t.ctx.bus.emit('track.completed', { userId: ada.id, trackId: FIXTURE.tracks[0] });
    ada.update({ tier: 'pro' }); // the core emits tier.changed
    await t.settled();

    const items = await list(ada);
    const trackTitle = t.ctx.content.getTrack(FIXTURE.tracks[0])?.title;
    expect(items.map((n) => [n.type, n.title, n.link])).toEqual([
      ['tier', 'Welcome to Pro', '/settings/billing'],
      ['track', `You completed ${trackTitle}`, `/learn/${FIXTURE.tracks[0]}`],
      ['level', 'You reached level 2', '/achievements'],
      ['badge', 'You earned the First Lesson badge', '/achievements'],
    ]);
    expect(items.every((n) => n.actor === null && n.actorCount === 0)).toBe(true);

    ada.update({ tier: 'free' });
    await t.settled();
    expect((await list(ada))[0]).toMatchObject({ type: 'tier', title: 'Your membership is now Explorer' });
  });

  it('delivers an announcement to every member at or above the tier, once', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const elite = await t.signUp({ tier: 'elite' });
    const suspended = await t.signUp({ tier: 'elite' });
    suspended.update({ status: 'suspended' });
    const proStream = await pro.listen();

    const announcement = { title: 'New track: Pricing', body: 'Twelve lessons on pricing are live.', link: '/learn', minTier: 'pro' as const };
    t.ctx.bus.emit('announcement.created', announcement);
    t.ctx.bus.emit('announcement.created', announcement); // a double submit
    await t.settled();

    expect(await list(free)).toEqual([]);
    for (const member of [pro, elite]) {
      expect(await list(member)).toEqual([
        expect.objectContaining({ type: 'announcement', title: 'New track: Pricing', body: 'Twelve lessons on pricing are live.', link: '/learn', actor: null }),
      ]);
    }
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM messaging_notifications WHERE user_id = ?', suspended.id)?.n).toBe(0);

    const pushed = await proStream.next<NotificationNewPayload>('notification.new');
    expect(pushed.data).toMatchObject({ unreadCount: 1, notification: { title: 'New track: Pricing' } });

    t.ctx.bus.emit('announcement.created', { title: 'For everyone', body: '', link: null, minTier: 'free' });
    await t.settled();
    expect((await list(free)).map((n) => n.title)).toEqual(['For everyone']);
  });
});

describe('the notification endpoints', () => {
  it('lists with cursor pagination and filters unread', async () => {
    const ada = await t.signUp();
    for (const badge of ['one', 'two', 'three']) t.ctx.bus.emit('badge.earned', { userId: ada.id, badgeId: badge, badgeName: badge });
    await t.settled();

    const first = await ada.get<Page<Notification>>('/api/messaging/notifications', { query: { limit: 2 } });
    expect(first.data.items.map((n) => n.title)).toEqual(['You earned the three badge', 'You earned the two badge']);
    expect(first.data.nextCursor).not.toBeNull();
    const second = await ada.get<Page<Notification>>('/api/messaging/notifications', { query: { limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((n) => n.title)).toEqual(['You earned the one badge']);
    expect(second.data.nextCursor).toBeNull();

    await ada.post(`/api/messaging/notifications/${first.data.items[0]?.id}/read`);
    expect((await list(ada, { filter: 'unread' })).map((n) => n.title)).toEqual(['You earned the two badge', 'You earned the one badge']);
    expect((await ada.get('/api/messaging/notifications', { query: { filter: 'nonsense' } })).status).toBe(400);
  });

  it('marks one and all as read, and tells the other tabs', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    for (const badge of ['one', 'two', 'three']) t.ctx.bus.emit('badge.earned', { userId: ada.id, badgeId: badge, badgeName: badge });
    t.ctx.bus.emit('badge.earned', { userId: grace.id, badgeId: 'one', badgeName: 'one' });
    await t.settled();
    const [latest] = await list(ada);
    const stream = await ada.listen();

    const read = await ada.post<Notification>(`/api/messaging/notifications/${latest?.id}/read`);
    expect(read.data).toMatchObject({ id: latest?.id, read: true });
    expect((await stream.next<NotificationReadPayload>('notification.read')).data).toEqual({ unreadCount: 2 });
    expect((await ada.get<UnreadCounts>('/api/messaging/unread')).data.notifications).toBe(2);

    // Another member's notification is "not found".
    expect((await grace.post(`/api/messaging/notifications/${latest?.id}/read`)).status).toBe(404);

    const all = await ada.post<{ updated: number; unreadCount: number }>('/api/messaging/notifications/read-all');
    expect(all.data).toEqual({ updated: 2, unreadCount: 0 });
    expect((await list(ada)).every((n) => n.read)).toBe(true);
    // Marking everything read only touches the caller's notifications.
    expect((await grace.get<UnreadCounts>('/api/messaging/unread')).data.notifications).toBe(1);
  });

  it('pushes notification.new with the unread count', async () => {
    const ada = await t.signUp();
    const fan = await t.signUp({ name: 'Fran' });
    const stream = await ada.listen();

    t.ctx.bus.emit('user.followed', { followerId: fan.id, followeeId: ada.id });
    const pushed = await stream.next<NotificationNewPayload>('notification.new');
    expect(pushed.data).toMatchObject({ unreadCount: 1, notification: { type: 'follow', title: 'Fran started following you', read: false } });
  });

  it('mutes notification types per member, except the ones that are always on', async () => {
    const ada = await t.signUp();
    const fan = await t.signUp();

    expect((await ada.get<NotificationPreferences>('/api/messaging/notifications/preferences')).data).toEqual({ muted: [] });
    const saved = await ada.put<NotificationPreferences>('/api/messaging/notifications/preferences', { muted: ['follow', 'comment', 'follow'] });
    expect(saved.data).toEqual({ muted: ['comment', 'follow'] });

    const refused = await ada.put('/api/messaging/notifications/preferences', { muted: ['announcement'] });
    expect(refused.status).toBe(400);
    expect((await ada.put('/api/messaging/notifications/preferences', { muted: ['nonsense'] })).status).toBe(400);

    t.ctx.bus.emit('user.followed', { followerId: fan.id, followeeId: ada.id });
    t.ctx.bus.emit('user.followed', { followerId: ada.id, followeeId: fan.id });
    // "comment" is muted but "mention" is not: the mention still arrives.
    comment(fan, { id: 'post1', author: ada }, { mentions: [ada] });
    t.ctx.bus.emit('announcement.created', { title: 'Maintenance tonight', body: '', link: null, minTier: 'free' });
    await t.settled();

    expect((await list(ada)).map((n) => n.type)).toEqual(['announcement', 'mention']);
    // The preference is per member.
    expect((await list(fan)).map((n) => n.type)).toEqual(['announcement', 'follow']);

    await ada.put('/api/messaging/notifications/preferences', { muted: [] });
    t.ctx.bus.emit('user.followed', { followerId: fan.id, followeeId: ada.id });
    await t.settled();
    expect((await list(ada))[0]?.type).toBe('follow');
  });

  it('rejects visitors', async () => {
    for (const [method, path] of [
      ['GET', '/api/messaging/notifications'],
      ['GET', '/api/messaging/notifications/preferences'],
      ['PUT', '/api/messaging/notifications/preferences'],
      ['POST', '/api/messaging/notifications/read-all'],
      ['POST', '/api/messaging/notifications/abc/read'],
    ] as const) {
      const res = await t.anon.request(method, path, method === 'GET' ? undefined : { body: {} });
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it('counts unread notifications for the admin overview', async () => {
    const ada = await t.signUp();
    for (const badge of ['one', 'two', 'three']) t.ctx.bus.emit('badge.earned', { userId: ada.id, badgeId: badge, badgeName: badge });
    await t.settled();
    const items = await list(ada);
    await ada.post(`/api/messaging/notifications/${items[0]?.id}/read`);
    await ada.post(`/api/messaging/notifications/${items[1]?.id}/read`);
    expect(t.ctx.stats.collect().messaging?.unreadNotifications).toBe(1);
  });
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** A stored notification created `ageDays` ago (an id carries its creation time). */
const stored = (member: TestMember, ageDays: number, read: boolean): string => {
  const at = Date.now() - ageDays * DAY_MS;
  const id = newId(at);
  const createdAt = new Date(at).toISOString();
  t.ctx.db.run(
    `INSERT INTO messaging_notifications (id, user_id, type, kind, data, link, read_at, created_at)
     VALUES (?, ?, 'badge', 'badge', '{"badgeName":"Old"}', '/achievements', ?, ?)`,
    id,
    member.id,
    read ? createdAt : null,
    createdAt,
  );
  return id;
};

const exists = (id: string): boolean => t.ctx.db.get('SELECT 1 AS hit FROM messaging_notifications WHERE id = ?', id) !== undefined;

/** The query plan of every statement that touched the notifications table while `action` ran. */
const plansOf = (action: () => void): string[] => {
  const run = vi.spyOn(t.ctx.db, 'run');
  const all = vi.spyOn(t.ctx.db, 'all');
  try {
    action();
    return [...run.mock.calls, ...all.mock.calls]
      .filter(([sql]) => /messaging_notifications/.test(sql))
      .flatMap(([sql, ...params]) => t.ctx.db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, ...params).map((step) => step.detail));
  } finally {
    run.mockRestore();
    all.mockRestore();
  }
};

describe('retention', () => {
  it('clears read notifications after 90 days and unread ones after 180, and tells the member their new count', async () => {
    expect(NOTIFICATION_RETENTION_DAYS).toEqual({ read: 90, unread: 180 });
    const ada = await t.signUp();
    const keptRead = stored(ada, 89, true);
    const keptUnread = stored(ada, 179, false);
    stored(ada, 91, true);
    stored(ada, 181, false);
    stored(ada, 400, true);
    expect((await ada.get<UnreadCounts>('/api/messaging/unread')).data.notifications).toBe(2);

    const inbox = await ada.listen();
    expect(createNotifier(t.ctx).prune()).toBe(3);
    expect((await list(ada)).map((n) => n.id)).toEqual([keptRead, keptUnread]);
    // The badge of a member who has the app open follows the cleanup.
    expect((await inbox.next<NotificationReadPayload>('notification.read')).data).toEqual({ unreadCount: 1 });

    expect(createNotifier(t.ctx).prune()).toBe(0);
  });

  it('prunes through the primary key instead of reading the whole table', async () => {
    const ada = await t.signUp();
    stored(ada, 400, true);
    stored(ada, 400, false);
    stored(ada, 1, false);

    const plans = plansOf(() => expect(createNotifier(t.ctx).prune()).toBe(2));
    expect(plans.length).toBeGreaterThan(0);
    for (const step of plans) expect(step).toMatch(/^SEARCH messaging_notifications USING (?:COVERING )?INDEX \S+ \(id<\?\)$/);
  });

  it('prunes soon after start-up and then once an hour, not on every reminder sweep', async () => {
    await t.close();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      t = createTestApp({ modules: [messaging] });
      const ada = await t.signUp();

      const first = stored(ada, 400, true);
      vi.advanceTimersByTime(60_000);
      expect(exists(first)).toBe(false);

      const second = stored(ada, 400, true);
      vi.advanceTimersByTime(30 * 60_000);
      expect(exists(second)).toBe(true);
      vi.advanceTimersByTime(31 * 60_000);
      expect(exists(second)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a member who closed their account', () => {
  it('is taken out of what other members were told, and their own notifications go', async () => {
    const author = await t.signUp({ name: 'Ada Author' });
    const cory = await t.signUp({ name: 'Cory' });
    const quinn = await t.signUp({ name: 'Quinn' });
    const post = { id: 'post1', author };

    t.ctx.bus.emit('user.followed', { followerId: quinn.id, followeeId: author.id });
    t.ctx.bus.emit('user.followed', { followerId: cory.id, followeeId: quinn.id });
    comment(quinn, post, { id: 'c1' });
    comment(cory, post, { id: 'c2' });
    comment(quinn, { id: 'post2', author }, { id: 'c3' });
    t.ctx.bus.emit('announcement.created', { title: 'Office hours', body: 'Thursday.', link: null, minTier: 'free' });
    await t.settled();
    expect((await list(author)).map((n) => n.title)).toEqual(['Office hours', 'Quinn commented on your post', 'Cory and 1 other commented on your post', 'Quinn started following you']);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM messaging_notifications WHERE user_id = ?', quinn.id)?.n).toBe(2);

    const inbox = await author.listen();
    t.ctx.users.close(quinn.id);
    await t.settled();

    // What was about Quinn alone is gone; the comment notification they shared with Cory is now Cory's.
    const left = await list(author);
    expect(left.map((n) => n.title)).toEqual(['Office hours', 'Cory commented on your post']);
    expect(left[1]).toMatchObject({ actorCount: 1, actor: { id: cory.id } });
    expect(JSON.stringify(left)).not.toContain(quinn.id);
    expect((await inbox.next<NotificationReadPayload>('notification.read')).data).toEqual({ unreadCount: 2 });
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM messaging_notifications WHERE user_id = ?', quinn.id)?.n).toBe(0);
  });
});

describe('deleted posts and comments', () => {
  const postLink = '/community/post/post1';
  const deletePost = (author: TestMember, by: TestMember = author): void =>
    t.ctx.bus.emit('post.deleted', { postId: 'post1', authorId: author.id, deletedBy: by.id });
  const deleteComment = (id: string, author: TestMember): void =>
    t.ctx.bus.emit('comment.deleted', { commentId: id, postId: 'post1', authorId: author.id, deletedBy: author.id });

  it('withdraws every notification that points at a deleted post, and nothing else', async () => {
    const author = await t.signUp({ name: 'Ada Author' });
    const cory = await t.signUp({ name: 'Cory' });
    const dana = await t.signUp({ name: 'Dana' });
    const post = { id: 'post1', author };

    comment(cory, post, { id: 'c1', mentions: [dana] });
    comment(author, post, { id: 'c2', parent: cory });
    t.ctx.bus.emit('reaction.added', { userId: cory.id, targetType: 'post', targetId: 'post1', targetAuthorId: author.id, postId: 'post1' });
    t.ctx.bus.emit('reaction.added', { userId: dana.id, targetType: 'comment', targetId: 'c1', targetAuthorId: cory.id, postId: 'post1' });
    t.ctx.bus.emit('post.created', { userId: author.id, postId: 'post1', spaceId: 's1', lessonId: null, mentionedUserIds: [dana.id] });
    // Things that must survive: another post, a follow, and an announcement that happens to link to the post.
    comment(cory, { id: 'post2', author }, { id: 'c9' });
    t.ctx.bus.emit('user.followed', { followerId: cory.id, followeeId: author.id });
    t.ctx.bus.emit('announcement.created', { title: 'Read this thread', body: 'Worth your time.', link: postLink, minTier: 'free' });
    await t.settled();

    expect((await list(author)).filter((n) => n.link === postLink)).toHaveLength(3);
    expect((await list(cory)).filter((n) => n.link === postLink)).toHaveLength(3);
    expect((await list(dana)).filter((n) => n.link === postLink)).toHaveLength(3);

    const inbox = await author.listen();
    deletePost(author);
    await t.settled();

    expect((await list(author)).map((n) => n.title)).toEqual(['Read this thread', 'Cory started following you', 'Cory commented on your post']);
    expect((await list(author)).find((n) => n.type === 'comment')?.link).toBe('/community/post/post2');
    expect((await list(cory)).map((n) => n.title)).toEqual(['Read this thread']);
    expect((await list(dana)).map((n) => n.title)).toEqual(['Read this thread']);
    // The bell follows: two unread notifications left the author's list.
    expect((await inbox.next<NotificationReadPayload>('notification.read')).data).toEqual({ unreadCount: 3 });
    expect((await author.get<UnreadCounts>('/api/messaging/unread')).data.notifications).toBe(3);
  });

  it('withdraws what was about a deleted comment and keeps what other members did', async () => {
    const author = await t.signUp({ name: 'Ada Author' });
    const cory = await t.signUp({ name: 'Cory' });
    const dana = await t.signUp({ name: 'Dana' });
    const eli = await t.signUp({ name: 'Eli' });
    const post = { id: 'post1', author };

    comment(cory, post, { id: 'c1', mentions: [eli] });
    comment(dana, post, { id: 'c2' });
    t.ctx.bus.emit('reaction.added', { userId: dana.id, targetType: 'comment', targetId: 'c1', targetAuthorId: cory.id, postId: 'post1' });
    t.ctx.bus.emit('reaction.added', { userId: eli.id, targetType: 'comment', targetId: 'c2', targetAuthorId: dana.id, postId: 'post1' });
    await t.settled();
    expect((await list(author)).map((n) => n.title)).toEqual(['Dana and 1 other commented on your post']);

    deleteComment('c1', cory);
    await t.settled();

    // Cory's comment is gone from the collapsed notification, the mention in it and the reaction to it are withdrawn.
    expect(await list(author)).toEqual([expect.objectContaining({ title: 'Dana commented on your post', actorCount: 1, actor: expect.objectContaining({ id: dana.id }) })]);
    expect(await list(eli)).toEqual([]);
    expect(await list(cory)).toEqual([]);
    // The reaction to Dana's comment is about a comment that still exists.
    expect((await list(dana)).map((n) => n.title)).toEqual(['Eli reacted to your comment']);

    // When the last comment behind a notification goes, so does the notification.
    deleteComment('c2', dana);
    await t.settled();
    expect(await list(author)).toEqual([]);
    expect(await list(dana)).toEqual([]);
    expect((await author.get<UnreadCounts>('/api/messaging/unread')).data.notifications).toBe(0);
  });

  it('keeps a member in a collapsed notification while another comment of theirs remains', async () => {
    const author = await t.signUp();
    const cory = await t.signUp({ name: 'Cory' });
    const parent = await t.signUp({ name: 'Pat' });
    const post = { id: 'post1', author };

    comment(cory, post, { id: 'c1', parent });
    comment(cory, post, { id: 'c2', parent });
    await t.settled();

    deleteComment('c2', cory);
    await t.settled();
    expect((await list(author)).map((n) => n.title)).toEqual(['Cory commented on your post']);
    expect((await list(parent)).map((n) => n.title)).toEqual(['Cory replied to your comment']);

    deleteComment('c1', cory);
    await t.settled();
    expect(await list(author)).toEqual([]);
    expect(await list(parent)).toEqual([]);
  });

  it('finds the notifications of a post through an index', async () => {
    const author = await t.signUp();
    const cory = await t.signUp();
    comment(cory, { id: 'post1', author }, { id: 'c1' });
    await t.settled();

    const plans = [...plansOf(() => deleteComment('c1', cory)), ...plansOf(() => deletePost(author))];
    expect(plans.length).toBeGreaterThan(0);
    for (const step of plans) expect(step).not.toMatch(/^SCAN/);
  });
});
