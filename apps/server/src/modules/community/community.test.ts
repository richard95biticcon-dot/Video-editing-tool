import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DomainEvents, Page, SearchHit } from '@guild/shared';
import type { Comment, FollowState, MemberProfile, MemberSummary, Post, PostSummary, ReactionSummary, Space } from '@guild/shared/community';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TestApp, type TestMember, FIXTURE, createTestApp } from '../../testing.ts';
import community from './index.ts';
import { DEFAULT_SPACES } from './migrations.ts';

let t: TestApp;
beforeEach(() => {
  t = createTestApp({ modules: [community] });
});
afterEach(async () => {
  await t.close();
});

/** Records every emission of one domain event. */
function record<K extends keyof DomainEvents>(event: K): DomainEvents[K][] {
  const seen: DomainEvents[K][] = [];
  t.ctx.bus.on(event, (payload) => void seen.push(payload));
  return seen;
}

async function post(member: TestMember, overrides: Record<string, unknown> = {}): Promise<Post> {
  const res = await member.post<Post>('/api/posts', { space: 'questions', title: 'How do I price a workshop?', body: 'Looking for a starting point.', ...overrides });
  expect(res.status).toBe(201);
  return res.data;
}

async function comment(member: TestMember, postId: string, body: string, parentId?: string): Promise<Comment> {
  const res = await member.post<Comment>(`/api/posts/${postId}/comments`, { body, parentId });
  expect(res.status).toBe(201);
  return res.data;
}

/** Starts recording the SQL the app reads with; call the result to stop and get the statements. */
function watchReads(): () => string[] {
  const get = vi.spyOn(t.ctx.db, 'get');
  const all = vi.spyOn(t.ctx.db, 'all');
  return () => {
    const seen = [...get.mock.calls, ...all.mock.calls].map((call) => call[0]);
    get.mockRestore();
    all.mockRestore();
    return seen;
  };
}

/** What the admin console does when it suspends or reinstates a member: the status change, then its audit entry. */
function setStatus(member: TestMember, status: 'active' | 'suspended'): void {
  member.update({ status });
  t.ctx.bus.emit('admin.action', { actorId: null, action: `admin.member_${status}`, targetType: 'user', targetId: member.id, summary: 'Changed a member' });
}

describe('spaces', () => {
  it('starts with the default spaces and marks the ones a plan does not include', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });

    const spaces = (await free.get<Space[]>('/api/spaces')).data;
    expect(spaces.map((space) => space.slug)).toEqual(DEFAULT_SPACES.map((space) => space.slug));
    expect(spaces.map((space) => space.name)).toEqual([
      'Introductions',
      'Wins',
      'Questions',
      'Feedback and Teardowns',
      'Offers and Pricing',
      'Lead Generation',
      'Copy and Creative',
      'Paid Ads',
      'Content and Social',
      'Sales',
      'Careers and Freelancing',
      'Pro Lounge',
      'Elite Roundtable',
    ]);
    expect(spaces.filter((space) => space.locked).map((space) => space.slug)).toEqual(['pro-lounge', 'elite-roundtable']);

    const forPro = (await pro.get<Space[]>('/api/spaces')).data;
    expect(forPro.filter((space) => space.locked).map((space) => space.slug)).toEqual(['elite-roundtable']);
    expect(forPro.find((space) => space.slug === 'pro-lounge')).toMatchObject({ minTier: 'pro', locked: false, postCount: 0 });
  });

  it('opens one space, and refuses a locked one with the tier it needs', async () => {
    const free = await t.signUp();
    const elite = await t.signUp({ tier: 'elite' });

    expect((await free.get<Space>('/api/spaces/wins')).data).toMatchObject({ slug: 'wins', name: 'Wins', locked: false });
    const locked = await free.get('/api/spaces/elite-roundtable');
    expect(locked.status).toBe(402);
    expect(locked.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'elite' } });
    expect((await elite.get<Space>('/api/spaces/elite-roundtable')).data.locked).toBe(false);
    expect((await free.get('/api/spaces/no-such-space')).status).toBe(404);
    expect((await t.anon.get('/api/spaces')).status).toBe(401);
  });

  it('lets only admins create and change spaces', async () => {
    const member = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const admin = await t.signUp({ role: 'admin' });

    expect((await member.post('/api/spaces', { name: 'Local Business' })).status).toBe(403);
    expect((await moderator.post('/api/spaces', { name: 'Local Business' })).status).toBe(403);
    expect((await t.anon.post('/api/spaces', { name: 'Local Business' })).status).toBe(401);

    const created = await admin.post<Space>('/api/spaces', { name: 'Local Business & Events', description: 'Shops, studios and services.', icon: 'target' });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ slug: 'local-business-and-events', icon: 'target', minTier: 'free', postCount: 0 });
    expect((await admin.post('/api/spaces', { name: 'Local Business & Events' })).error).toMatchObject({ code: 'conflict', details: { field: 'name' } });
    expect((await admin.post('/api/spaces', { name: 'x' })).status).toBe(400);

    expect((await member.patch('/api/spaces/local-business-and-events', { minTier: 'pro' })).status).toBe(403);
    const updated = await admin.patch<Space>('/api/spaces/local-business-and-events', { minTier: 'pro', name: 'Local Business' });
    expect(updated.data).toMatchObject({ slug: 'local-business-and-events', name: 'Local Business', minTier: 'pro', description: 'Shops, studios and services.' });
    expect((await member.get('/api/spaces/local-business-and-events')).status).toBe(402);

    const all = (await member.get<Space[]>('/api/spaces')).data;
    expect(all.at(-1)?.slug).toBe('local-business-and-events');
  });
});

describe('posts', () => {
  it('creates a post, returns it and announces it', async () => {
    const created = record('post.created');
    const ada = await t.signUp({ name: 'Ada Lovelace' });

    const made = await post(ada, { space: 'wins', kind: 'win', title: '  First paying customer  ', body: '# It happened\n\nA **real** invoice, paid in full.' });
    expect(made).toMatchObject({
      title: 'First paying customer',
      body: '# It happened\n\nA **real** invoice, paid in full.',
      excerpt: 'It happened A real invoice, paid in full.',
      kind: 'win',
      space: { slug: 'wins', name: 'Wins', minTier: 'free' },
      author: { id: ada.id, name: 'Ada Lovelace' },
      lesson: null,
      pinned: false,
      locked: false,
      edited: false,
      commentCount: 0,
      reactions: { total: 0, mine: [] },
      mentions: [],
      viewer: { canEdit: true, canDelete: true, canModerate: false, canComment: true },
    });
    expect(made.author).not.toHaveProperty('email');

    expect((await ada.get<Post>(`/api/posts/${made.id}`)).data).toEqual(made);
    expect(created).toEqual([{ userId: ada.id, postId: made.id, spaceId: made.space.id, lessonId: null, mentionedUserIds: [] }]);
    expect((await ada.get<Space>('/api/spaces/wins')).data.postCount).toBe(1);
  });

  it('validates input and requires a session', async () => {
    const ada = await t.signUp();

    expect((await t.anon.post('/api/posts', { space: 'wins', title: 'Hello there', body: 'Hi' })).status).toBe(401);
    expect((await t.anon.get('/api/posts')).status).toBe(401);
    expect((await t.anon.get('/api/posts/anything')).status).toBe(401);

    const invalid = await ada.post('/api/posts', { space: 'wins', title: 'Hi', body: '   ', kind: 'rant' });
    expect(invalid.status).toBe(400);
    expect(invalid.error?.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['title'], message: 'Give your post a title of at least 3 characters' }),
        expect.objectContaining({ path: ['body'], message: 'Write something before you post' }),
        expect.objectContaining({ path: ['kind'] }),
      ]),
    );
    expect((await ada.post('/api/posts', { space: 'wins', title: 'x'.repeat(141), body: 'ok' })).status).toBe(400);
    expect((await ada.post('/api/posts', { space: 'wins', title: 'Long body', body: 'x'.repeat(10_001) })).status).toBe(400);

    const noSpace = await ada.post('/api/posts', { title: 'Where does this go?', body: 'Nowhere yet.' });
    expect(noSpace.status).toBe(400);
    expect(noSpace.error?.details).toEqual([expect.objectContaining({ path: ['space'] })]);
    expect((await ada.post('/api/posts', { space: 'no-such-space', title: 'Hello there', body: 'Hi' })).status).toBe(404);
    expect((await ada.get('/api/posts/no-such-post')).status).toBe(404);
    expect((await ada.get('/api/posts', { query: { cursor: 'not-a-cursor' } })).status).toBe(400);
    expect((await ada.get('/api/posts', { query: { sort: 'random' } })).status).toBe(400);
  });

  it('lists the feed newest first with cursor pagination', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const titles = ['First post', 'Second post', 'Third post', 'Fourth post', 'Fifth post'];
    for (const [index, title] of titles.entries()) await post(index % 2 === 0 ? ada : grace, { title, space: index < 3 ? 'wins' : 'sales' });

    const first = await grace.get<Page<PostSummary>>('/api/posts', { query: { limit: 2 } });
    expect(first.data.items.map((item) => item.title)).toEqual(['Fifth post', 'Fourth post']);
    expect(first.data.items[0]).not.toHaveProperty('body');
    expect(first.data.nextCursor).not.toBeNull();
    const second = await grace.get<Page<PostSummary>>('/api/posts', { query: { limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((item) => item.title)).toEqual(['Third post', 'Second post']);
    const third = await grace.get<Page<PostSummary>>('/api/posts', { query: { limit: 2, cursor: second.data.nextCursor ?? undefined } });
    expect(third.data.items.map((item) => item.title)).toEqual(['First post']);
    expect(third.data.nextCursor).toBeNull();

    const inSpace = await grace.get<Page<PostSummary>>('/api/posts', { query: { space: 'sales' } });
    expect(inSpace.data.items.map((item) => item.title)).toEqual(['Fifth post', 'Fourth post']);
    const byAuthor = await grace.get<Page<PostSummary>>('/api/posts', { query: { author: ada.handle } });
    expect(byAuthor.data.items.map((item) => item.title)).toEqual(['Fifth post', 'Third post', 'First post']);
    expect((await grace.get('/api/posts', { query: { author: 'nobody_here' } })).status).toBe(404);

    await post(ada, { title: 'A question', kind: 'question' });
    const questions = await grace.get<Page<PostSummary>>('/api/posts', { query: { kind: 'question' } });
    expect(questions.data.items.map((item) => item.title)).toEqual(['A question']);
  });

  it('shows pinned posts first in their space, across pages', async () => {
    const ada = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const ids: string[] = [];
    for (const title of ['Oldest', 'Middle', 'Newer', 'Newest']) ids.push((await post(ada, { title, space: 'wins' })).id);

    const pinned = await moderator.put<Post>(`/api/posts/${ids[0]}/moderation`, { pinned: true });
    expect(pinned.data.pinned).toBe(true);

    const first = await ada.get<Page<PostSummary>>('/api/posts', { query: { space: 'wins', limit: 2 } });
    expect(first.data.items.map((item) => item.title)).toEqual(['Oldest', 'Newest']);
    const second = await ada.get<Page<PostSummary>>('/api/posts', { query: { space: 'wins', limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((item) => item.title)).toEqual(['Newer', 'Middle']);
    expect(second.data.nextCursor).toBeNull();

    // The feed of every space stays strictly chronological.
    const everywhere = await ada.get<Page<PostSummary>>('/api/posts');
    expect(everywhere.data.items.map((item) => item.title)).toEqual(['Newest', 'Newer', 'Middle', 'Oldest']);
  });

  it('sorts by engagement for "top", inside the chosen period', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const quiet = await post(ada, { title: 'Quiet post' });
    const liked = await post(ada, { title: 'Liked post' });
    const discussed = await post(ada, { title: 'Discussed post' });
    const old = await post(ada, { title: 'Old favourite' });

    await grace.put(`/api/posts/${liked.id}/reactions/like`);
    await comment(grace, discussed.id, 'One');
    await comment(grace, discussed.id, 'Two');
    for (const reaction of ['like', 'love', 'celebrate', 'insightful']) await grace.put(`/api/posts/${old.id}/reactions/${reaction}`);
    await comment(grace, old.id, 'Still great');
    t.ctx.db.run('UPDATE community_posts SET created_at = ? WHERE id = ?', new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(), old.id);

    const month = await ada.get<Page<PostSummary>>('/api/posts', { query: { sort: 'top', limit: 3 } });
    expect(month.data.items.map((item) => item.title)).toEqual(['Old favourite', 'Discussed post', 'Liked post']);
    const rest = await ada.get<Page<PostSummary>>('/api/posts', { query: { sort: 'top', limit: 3, cursor: month.data.nextCursor ?? undefined } });
    expect(rest.data.items.map((item) => item.id)).toEqual([quiet.id]);

    const week = await ada.get<Page<PostSummary>>('/api/posts', { query: { sort: 'top', period: 'week' } });
    expect(week.data.items.map((item) => item.title)).toEqual(['Discussed post', 'Liked post', 'Quiet post']);
  });

  it('lets the author edit, and nobody else', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const made = await post(ada);

    const edited = await ada.patch<Post>(`/api/posts/${made.id}`, { title: 'How do I price a half-day workshop?', kind: 'question' });
    expect(edited.data).toMatchObject({ title: 'How do I price a half-day workshop?', kind: 'question', body: made.body, edited: true });
    expect(edited.data.editedAt).not.toBeNull();

    // Changing only the kind is not an edit of the text.
    const other = await post(ada, { title: 'Another one' });
    expect((await ada.patch<Post>(`/api/posts/${other.id}`, { kind: 'win' })).data).toMatchObject({ kind: 'win', edited: false });

    expect((await grace.patch(`/api/posts/${made.id}`, { title: 'Hijacked title' })).status).toBe(403);
    expect((await moderator.patch(`/api/posts/${made.id}`, { title: 'Moderator rewrite' })).status).toBe(403);
    expect((await t.anon.patch(`/api/posts/${made.id}`, { title: 'Visitor rewrite' })).status).toBe(401);
    expect((await ada.patch(`/api/posts/${made.id}`, {})).status).toBe(400);
    expect((await ada.patch(`/api/posts/${made.id}`, { title: 'no' })).status).toBe(400);
    expect((await ada.patch('/api/posts/missing', { title: 'Nothing here' })).status).toBe(404);
  });

  it('lets the author or a moderator delete, and removes everything under the post', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const mine = await post(ada, { title: 'Delete me' });
    const reported = await post(ada, { title: 'Moderate me' });
    const top = await comment(grace, mine.id, 'A comment');
    await comment(ada, mine.id, 'A reply', top.id);
    await grace.put(`/api/posts/${mine.id}/reactions/like`);
    await grace.put(`/api/comments/${top.id}/reactions/love`);

    expect((await grace.delete(`/api/posts/${mine.id}`)).status).toBe(403);
    expect((await t.anon.delete(`/api/posts/${mine.id}`)).status).toBe(401);
    expect((await ada.delete(`/api/posts/${mine.id}`)).status).toBe(200);
    expect((await ada.get(`/api/posts/${mine.id}`)).status).toBe(404);
    expect((await ada.delete(`/api/posts/${mine.id}`)).status).toBe(404);
    expect((await grace.delete(`/api/comments/${top.id}`)).status).toBe(404);
    for (const table of ['community_comments', 'community_reactions', 'community_posts_fts']) {
      expect(t.ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n, table).toBe(table === 'community_posts_fts' ? 1 : 0);
    }

    expect((await moderator.delete(`/api/posts/${reported.id}`)).status).toBe(200);
    expect((await ada.get<Page<PostSummary>>('/api/posts')).data.items).toEqual([]);
  });

  it('lets moderators pin and lock; a locked post takes no new comments or edits', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const admin = await t.signUp({ role: 'admin' });
    const made = await post(ada);
    const existing = await comment(grace, made.id, 'Before the lock');

    expect((await ada.put(`/api/posts/${made.id}/moderation`, { locked: true })).status).toBe(403);
    expect((await t.anon.put(`/api/posts/${made.id}/moderation`, { locked: true })).status).toBe(401);
    expect((await moderator.put(`/api/posts/${made.id}/moderation`, {})).status).toBe(400);
    expect((await moderator.put('/api/posts/missing/moderation', { locked: true })).status).toBe(404);

    const locked = await moderator.put<Post>(`/api/posts/${made.id}/moderation`, { locked: true });
    expect(locked.data).toMatchObject({ locked: true, pinned: false, viewer: { canModerate: true, canComment: true, canDelete: true, canEdit: false } });
    expect((await ada.get<Post>(`/api/posts/${made.id}`)).data.viewer).toEqual({ canEdit: false, canDelete: true, canModerate: false, canComment: false });

    const refused = await grace.post(`/api/posts/${made.id}/comments`, { body: 'Too late?' });
    expect(refused.status).toBe(403);
    expect(refused.error?.message).toMatch(/locked/);
    expect((await ada.patch(`/api/posts/${made.id}`, { title: 'Edited after the lock' })).status).toBe(403);
    expect((await grace.patch(`/api/comments/${existing.id}`, { body: 'Rewritten' })).status).toBe(403);
    // Staff can still leave a closing note, and reactions stay open.
    expect((await moderator.post(`/api/posts/${made.id}/comments`, { body: 'Closing this one.' })).status).toBe(201);
    expect((await grace.put(`/api/posts/${made.id}/reactions/like`)).status).toBe(200);

    const unlocked = await admin.put<Post>(`/api/posts/${made.id}/moderation`, { locked: false, pinned: true });
    expect(unlocked.data).toMatchObject({ locked: false, pinned: true });
    expect((await grace.post(`/api/posts/${made.id}/comments`, { body: 'Back open' })).status).toBe(201);
  });

  it('hides the posts of suspended members from everyone but staff', async () => {
    const ada = await t.signUp();
    const spammer = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const spam = await post(spammer, { title: 'Buy followers now' });
    const thread = await post(ada, { title: 'A real thread' });
    const top = await comment(spammer, thread.id, 'Spam comment with replies');
    await comment(ada, thread.id, 'Please stop', top.id);
    await comment(spammer, thread.id, 'Spam comment without replies');

    spammer.update({ status: 'suspended' });

    expect((await ada.get<Page<PostSummary>>('/api/posts')).data.items.map((item) => item.title)).toEqual(['A real thread']);
    expect((await ada.get(`/api/posts/${spam.id}`)).status).toBe(404);
    expect((await moderator.get<Post>(`/api/posts/${spam.id}`)).data.title).toBe('Buy followers now');
    expect((await moderator.delete(`/api/posts/${spam.id}`)).status).toBe(200);

    const seen = (await ada.get<Page<Comment>>(`/api/posts/${thread.id}/comments`)).data.items;
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ deleted: true, author: null, body: '' });
    expect(seen[0]?.replies.map((reply) => reply.body)).toEqual(['Please stop']);
    const staffView = (await moderator.get<Page<Comment>>(`/api/posts/${thread.id}/comments`)).data.items;
    expect(staffView.map((item) => item.body)).toEqual(['Spam comment with replies', 'Spam comment without replies']);
  });
});

describe('tier-gated spaces', () => {
  it('enforces the space tier on every read and write', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const elite = await t.signUp({ tier: 'elite' });

    const refused = await free.post('/api/posts', { space: 'pro-lounge', title: 'Let me in', body: 'Please.' });
    expect(refused.status).toBe(402);
    expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect((await pro.post('/api/posts', { space: 'elite-roundtable', title: 'Let me in', body: 'Please.' })).error).toMatchObject({
      details: { requiredTier: 'elite' },
    });

    const inLounge = await post(pro, { space: 'pro-lounge', title: 'Pro only thread' });
    const inRoundtable = await post(elite, { space: 'elite-roundtable', title: 'Elite only thread' });
    const top = await comment(elite, inLounge.id, 'Hello from elite');
    await post(free, { title: 'Open thread' });

    // Reads: the single post, its comments, the space feed and the global feed.
    for (const path of [`/api/posts/${inLounge.id}`, `/api/posts/${inLounge.id}/comments`]) {
      const res = await free.get(path);
      expect(res.status, path).toBe(402);
      expect(res.error?.details).toEqual({ requiredTier: 'pro' });
    }
    expect((await free.get('/api/posts', { query: { space: 'pro-lounge' } })).status).toBe(402);
    expect((await free.get<Page<PostSummary>>('/api/posts')).data.items.map((item) => item.title)).toEqual(['Open thread']);
    expect((await pro.get<Page<PostSummary>>('/api/posts')).data.items.map((item) => item.title)).toEqual(['Open thread', 'Pro only thread']);
    expect((await elite.get<Page<PostSummary>>('/api/posts')).data.items).toHaveLength(3);
    expect((await pro.get(`/api/posts/${inRoundtable.id}`)).status).toBe(402);
    expect((await free.get<Page<PostSummary>>('/api/posts', { query: { author: pro.handle } })).data.items).toEqual([]);

    // Writes: comments, reactions, and deleting by id.
    expect((await free.post(`/api/posts/${inLounge.id}/comments`, { body: 'Sneaking in' })).status).toBe(402);
    expect((await free.put(`/api/posts/${inLounge.id}/reactions/like`)).status).toBe(402);
    expect((await free.put(`/api/comments/${top.id}/reactions/like`)).status).toBe(402);
    expect((await free.patch(`/api/comments/${top.id}`, { body: 'Rewritten' })).status).toBe(402);
    expect((await free.delete(`/api/comments/${top.id}`)).status).toBe(402);
    expect((await free.delete(`/api/posts/${inLounge.id}`)).status).toBe(402);

    // A member who downgrades loses access, even to their own post there.
    pro.update({ tier: 'free' });
    expect((await pro.get(`/api/posts/${inLounge.id}`)).status).toBe(402);
  });

  it('lets moderators read and moderate every space whatever their plan', async () => {
    const elite = await t.signUp({ tier: 'elite' });
    const moderator = await t.signUp({ role: 'moderator' });
    const made = await post(elite, { space: 'elite-roundtable', title: 'Elite only thread' });

    expect((await moderator.get<Space[]>('/api/spaces')).data.every((space) => !space.locked)).toBe(true);
    expect((await moderator.get<Post>(`/api/posts/${made.id}`)).data.viewer.canModerate).toBe(true);
    expect((await moderator.get<Page<PostSummary>>('/api/posts', { query: { space: 'elite-roundtable' } })).data.items).toHaveLength(1);
    expect((await moderator.delete(`/api/posts/${made.id}`)).status).toBe(200);
  });
});

describe('comments', () => {
  it('threads replies one level deep and announces each comment', async () => {
    const events = record('comment.created');
    const ada = await t.signUp();
    const grace = await t.signUp();
    const linus = await t.signUp();
    const made = await post(ada);

    const top = await comment(grace, made.id, 'Charge for the outcome.');
    expect(top).toMatchObject({ postId: made.id, parentId: null, body: 'Charge for the outcome.', deleted: false, replies: [], viewer: { canEdit: true, canDelete: true } });
    const reply = await comment(ada, made.id, 'How do I measure that?', top.id);
    expect(reply.parentId).toBe(top.id);
    // A reply to a reply joins the same thread.
    const nested = await comment(linus, made.id, 'Ask what it is worth to them.', reply.id);
    expect(nested.parentId).toBe(top.id);
    const second = await comment(linus, made.id, 'Start with a pilot price.');

    const listed = (await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`)).data;
    expect(listed.items.map((item) => item.id)).toEqual([top.id, second.id]);
    expect(listed.items[0]?.replies.map((item) => item.id)).toEqual([reply.id, nested.id]);
    expect(listed.items[0]?.replies[0]?.viewer).toEqual({ canEdit: true, canDelete: true });
    expect(listed.items[0]?.viewer).toEqual({ canEdit: false, canDelete: false });
    expect(listed.nextCursor).toBeNull();
    expect((await ada.get<Post>(`/api/posts/${made.id}`)).data.commentCount).toBe(4);

    expect(events).toEqual([
      { userId: grace.id, commentId: top.id, postId: made.id, postAuthorId: ada.id, parentCommentAuthorId: null, mentionedUserIds: [] },
      { userId: ada.id, commentId: reply.id, postId: made.id, postAuthorId: ada.id, parentCommentAuthorId: grace.id, mentionedUserIds: [] },
      { userId: linus.id, commentId: nested.id, postId: made.id, postAuthorId: ada.id, parentCommentAuthorId: ada.id, mentionedUserIds: [] },
      { userId: linus.id, commentId: second.id, postId: made.id, postAuthorId: ada.id, parentCommentAuthorId: null, mentionedUserIds: [] },
    ]);
  });

  it('paginates top-level comments oldest first', async () => {
    const ada = await t.signUp();
    const made = await post(ada);
    for (const body of ['one', 'two', 'three']) await comment(ada, made.id, body);

    const first = await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`, { query: { limit: 2 } });
    expect(first.data.items.map((item) => item.body)).toEqual(['one', 'two']);
    const second = await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`, { query: { limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((item) => item.body)).toEqual(['three']);
    expect(second.data.nextCursor).toBeNull();
  });

  it('rejects bad input, missing posts and replies to comments of another post', async () => {
    const ada = await t.signUp();
    const made = await post(ada);
    const elsewhere = await post(ada, { title: 'Another thread' });
    const foreign = await comment(ada, elsewhere.id, 'Over here');

    expect((await t.anon.post(`/api/posts/${made.id}/comments`, { body: 'Hi' })).status).toBe(401);
    expect((await t.anon.get(`/api/posts/${made.id}/comments`)).status).toBe(401);
    const empty = await ada.post(`/api/posts/${made.id}/comments`, { body: '  ' });
    expect(empty.status).toBe(400);
    expect(empty.error?.details).toEqual([expect.objectContaining({ path: ['body'], message: 'Write a comment first' })]);
    expect((await ada.post(`/api/posts/${made.id}/comments`, { body: 'x'.repeat(4001) })).status).toBe(400);
    expect((await ada.post('/api/posts/missing/comments', { body: 'Hello' })).status).toBe(404);
    expect((await ada.get('/api/posts/missing/comments')).status).toBe(404);
    expect((await ada.post(`/api/posts/${made.id}/comments`, { body: 'Wrong thread', parentId: foreign.id })).status).toBe(404);
  });

  it('lets the author edit and the author or a moderator delete', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const made = await post(ada);
    const mine = await comment(grace, made.id, 'Frist draft');
    const other = await comment(grace, made.id, 'To be moderated');

    const edited = await grace.patch<Comment>(`/api/comments/${mine.id}`, { body: 'First draft' });
    expect(edited.data).toMatchObject({ id: mine.id, body: 'First draft', edited: true, parentId: null });
    // The post author does not own the comments under it.
    expect((await ada.patch(`/api/comments/${mine.id}`, { body: 'Not mine' })).status).toBe(403);
    expect((await moderator.patch(`/api/comments/${mine.id}`, { body: 'Not mine either' })).status).toBe(403);
    expect((await t.anon.patch(`/api/comments/${mine.id}`, { body: 'Visitor' })).status).toBe(401);
    expect((await grace.patch(`/api/comments/${mine.id}`, { body: '' })).status).toBe(400);
    expect((await grace.patch('/api/comments/missing', { body: 'Hello' })).status).toBe(404);

    expect((await ada.delete(`/api/comments/${mine.id}`)).status).toBe(403);
    expect((await t.anon.delete(`/api/comments/${mine.id}`)).status).toBe(401);
    expect((await grace.delete(`/api/comments/${mine.id}`)).status).toBe(200);
    expect((await grace.delete(`/api/comments/${mine.id}`)).status).toBe(404);
    expect((await moderator.delete(`/api/comments/${other.id}`)).status).toBe(200);
    expect((await ada.get<Post>(`/api/posts/${made.id}`)).data.commentCount).toBe(0);
    expect((await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`)).data.items).toEqual([]);
  });

  it('serves one comment by id to members who can open its post', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const moderator = await t.signUp({ role: 'moderator' });
    const made = await post(ada);
    const top = await comment(grace, made.id, 'Read me on my own');
    await comment(ada, made.id, 'A reply', top.id);

    const one = await moderator.get<Comment>(`/api/comments/${top.id}`);
    expect(one.data).toMatchObject({ id: top.id, postId: made.id, body: 'Read me on my own', deleted: false, author: { handle: grace.handle }, replies: [] });
    expect(one.data.viewer).toEqual({ canEdit: false, canDelete: true });
    expect((await t.anon.get(`/api/comments/${top.id}`)).status).toBe(401);
    expect((await ada.get('/api/comments/nope')).status).toBe(404);

    // A comment in a space above the viewer's plan is as locked as its post.
    const lounge = await post(pro, { space: 'pro-lounge', title: 'Pro only' });
    const hidden = await comment(pro, lounge.id, 'Lounge talk');
    expect((await ada.get(`/api/comments/${hidden.id}`)).status).toBe(402);

    // A suspended author's comment is gone for members and still readable for staff; a deleted one is gone for all.
    grace.update({ status: 'suspended' });
    expect((await ada.get(`/api/comments/${top.id}`)).status).toBe(404);
    expect((await moderator.get<Comment>(`/api/comments/${top.id}`)).data.body).toBe('Read me on my own');
    await moderator.delete(`/api/comments/${top.id}`);
    expect((await moderator.get(`/api/comments/${top.id}`)).status).toBe(404);
  });

  it('keeps a deleted comment as a placeholder while it has replies', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const made = await post(ada);
    const top = await comment(grace, made.id, 'I will regret this');
    const reply = await comment(ada, made.id, 'Too late, I replied', top.id);
    await ada.put(`/api/comments/${top.id}/reactions/like`);

    expect((await grace.delete(`/api/comments/${top.id}`)).status).toBe(200);
    const [placeholder] = (await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`)).data.items;
    expect(placeholder).toMatchObject({ id: top.id, deleted: true, author: null, body: '', reactions: { total: 0 }, viewer: { canEdit: false, canDelete: false } });
    expect(placeholder?.replies.map((item) => item.id)).toEqual([reply.id]);
    expect((await ada.get<Post>(`/api/posts/${made.id}`)).data.commentCount).toBe(1);

    // A placeholder cannot be edited, deleted again or reacted to, but the thread can continue.
    expect((await grace.patch(`/api/comments/${top.id}`, { body: 'Back' })).status).toBe(404);
    expect((await grace.delete(`/api/comments/${top.id}`)).status).toBe(404);
    expect((await ada.put(`/api/comments/${top.id}/reactions/like`)).status).toBe(404);
    const more = await comment(grace, made.id, 'Carrying on', top.id);

    await ada.delete(`/api/comments/${reply.id}`);
    expect((await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`)).data.items).toHaveLength(1);
    // The last reply takes the placeholder with it.
    await grace.delete(`/api/comments/${more.id}`);
    expect((await ada.get<Page<Comment>>(`/api/posts/${made.id}/comments`)).data.items).toEqual([]);
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM community_comments')?.n).toBe(0);
    expect((await ada.get<Post>(`/api/posts/${made.id}`)).data.commentCount).toBe(0);
  });
});

describe('reactions', () => {
  it('adds and removes reactions idempotently and keeps the counts right', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const made = await post(ada);
    const top = await comment(ada, made.id, 'A comment');

    const liked = await grace.put<ReactionSummary>(`/api/posts/${made.id}/reactions/like`);
    expect(liked.data).toEqual({ counts: { like: 1, insightful: 0, celebrate: 0, love: 0 }, total: 1, mine: ['like'] });
    expect((await grace.put<ReactionSummary>(`/api/posts/${made.id}/reactions/like`)).data.total).toBe(1);
    await grace.put(`/api/posts/${made.id}/reactions/insightful`);
    await ada.put(`/api/posts/${made.id}/reactions/like`);

    const seenByAda = (await ada.get<Post>(`/api/posts/${made.id}`)).data.reactions;
    expect(seenByAda).toEqual({ counts: { like: 2, insightful: 1, celebrate: 0, love: 0 }, total: 3, mine: ['like'] });
    const inFeed = (await grace.get<Page<PostSummary>>('/api/posts')).data.items[0]?.reactions;
    expect(inFeed?.mine.sort()).toEqual(['insightful', 'like']);

    const removed = await grace.delete<ReactionSummary>(`/api/posts/${made.id}/reactions/like`);
    expect(removed.data).toMatchObject({ total: 2, mine: ['insightful'] });
    expect((await grace.delete<ReactionSummary>(`/api/posts/${made.id}/reactions/like`)).data.total).toBe(2);
    expect(t.ctx.db.get<{ reaction_count: number; score: number }>('SELECT reaction_count, score FROM community_posts WHERE id = ?', made.id)).toEqual({
      reaction_count: 2,
      score: 4,
    });

    const onComment = await grace.put<ReactionSummary>(`/api/comments/${top.id}/reactions/celebrate`);
    expect(onComment.data).toMatchObject({ total: 1, mine: ['celebrate'] });
    const listed = (await grace.get<Page<Comment>>(`/api/posts/${made.id}/comments`)).data.items[0];
    expect(listed?.reactions).toMatchObject({ counts: { celebrate: 1 }, mine: ['celebrate'] });
    expect((await grace.delete<ReactionSummary>(`/api/comments/${top.id}/reactions/celebrate`)).data.total).toBe(0);
  });

  it('rejects unknown reactions, missing targets and visitors', async () => {
    const ada = await t.signUp();
    const made = await post(ada);

    expect((await ada.put(`/api/posts/${made.id}/reactions/angry`)).status).toBe(400);
    expect((await ada.put('/api/posts/missing/reactions/like')).status).toBe(404);
    expect((await ada.put('/api/comments/missing/reactions/like')).status).toBe(404);
    expect((await t.anon.put(`/api/posts/${made.id}/reactions/like`)).status).toBe(401);
    expect((await t.anon.delete(`/api/posts/${made.id}/reactions/like`)).status).toBe(401);
  });

  it('announces a reaction once per member and target, and never for your own writing', async () => {
    const events = record('reaction.added');
    const ada = await t.signUp();
    const grace = await t.signUp();
    const made = await post(ada);
    const top = await comment(grace, made.id, 'A comment');

    await ada.put(`/api/posts/${made.id}/reactions/like`);
    expect(events).toEqual([]);

    await grace.put(`/api/posts/${made.id}/reactions/like`);
    await grace.put(`/api/posts/${made.id}/reactions/love`);
    await grace.delete(`/api/posts/${made.id}/reactions/like`);
    await grace.put(`/api/posts/${made.id}/reactions/like`);
    await ada.put(`/api/comments/${top.id}/reactions/insightful`);

    expect(events).toEqual([
      { userId: grace.id, targetType: 'post', targetId: made.id, targetAuthorId: ada.id, postId: made.id },
      { userId: ada.id, targetType: 'comment', targetId: top.id, targetAuthorId: grace.id, postId: made.id },
    ]);
  });
});

describe('follows and the following feed', () => {
  it('follows and unfollows, announcing a follow only the first time', async () => {
    const events = record('user.followed');
    const ada = await t.signUp();
    const grace = await t.signUp();

    const followed = await ada.put<FollowState>(`/api/members/${grace.handle}/follow`);
    expect(followed.data).toEqual({ following: true, followerCount: 1 });
    expect((await ada.put<FollowState>(`/api/members/${grace.handle}/follow`)).data).toEqual({ following: true, followerCount: 1 });
    expect((await ada.delete<FollowState>(`/api/members/${grace.handle}/follow`)).data).toEqual({ following: false, followerCount: 0 });
    expect((await ada.delete<FollowState>(`/api/members/${grace.handle}/follow`)).data).toEqual({ following: false, followerCount: 0 });
    await ada.put(`/api/members/${grace.handle}/follow`);
    expect(events).toEqual([{ followerId: ada.id, followeeId: grace.id }]);

    expect((await ada.put(`/api/members/${ada.handle}/follow`)).status).toBe(400);
    expect((await ada.put('/api/members/nobody_here/follow')).status).toBe(404);
    expect((await ada.put('/api/members/Not%20A%20Handle/follow')).status).toBe(400);
    expect((await t.anon.put(`/api/members/${grace.handle}/follow`)).status).toBe(401);
    expect((await t.anon.delete(`/api/members/${grace.handle}/follow`)).status).toBe(401);

    grace.update({ status: 'suspended' });
    expect((await ada.put(`/api/members/${grace.handle}/follow`)).status).toBe(404);
  });

  it('shows only posts by followed members in the following feed', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const linus = await t.signUp();
    await post(grace, { title: 'From Grace', space: 'wins' });
    await post(linus, { title: 'From Linus', space: 'wins' });
    await post(ada, { title: 'From Ada', space: 'sales' });

    expect((await ada.get<Page<PostSummary>>('/api/posts', { query: { feed: 'following' } })).data.items).toEqual([]);
    await ada.put(`/api/members/${grace.handle}/follow`);
    const following = await ada.get<Page<PostSummary>>('/api/posts', { query: { feed: 'following' } });
    expect(following.data.items.map((item) => item.title)).toEqual(['From Grace']);
    await ada.put(`/api/members/${linus.handle}/follow`);
    const inSpace = await ada.get<Page<PostSummary>>('/api/posts', { query: { feed: 'following', space: 'wins' } });
    expect(inSpace.data.items.map((item) => item.title)).toEqual(['From Linus', 'From Grace']);
  });

  it('lists followers and following', async () => {
    const ada = await t.signUp({ name: 'Ada' });
    const grace = await t.signUp({ name: 'Grace' });
    const linus = await t.signUp({ name: 'Linus' });
    await grace.put(`/api/members/${ada.handle}/follow`);
    await linus.put(`/api/members/${ada.handle}/follow`);
    await ada.put(`/api/members/${grace.handle}/follow`);

    const followers = await grace.get<Page<MemberSummary>>(`/api/members/${ada.handle}/followers`, { query: { limit: 1 } });
    expect(followers.data.items.map((item) => item.name)).toEqual(['Linus']);
    const more = await grace.get<Page<MemberSummary>>(`/api/members/${ada.handle}/followers`, { query: { limit: 1, cursor: followers.data.nextCursor ?? undefined } });
    expect(more.data.items.map((item) => item.name)).toEqual(['Grace']);
    expect(more.data.nextCursor).toBeNull();

    const following = await grace.get<Page<MemberSummary>>(`/api/members/${ada.handle}/following`);
    expect(following.data.items).toHaveLength(1);
    expect(following.data.items[0]).toMatchObject({ name: 'Grace', isFollowing: false, followsYou: false, followerCount: 1 });
    expect((await grace.get('/api/members/nobody_here/followers')).status).toBe(404);
    expect((await t.anon.get(`/api/members/${ada.handle}/followers`)).status).toBe(401);
  });
});

describe('mentions', () => {
  it('resolves @handles to members and tells only those who can open the post', async () => {
    const posts = record('post.created');
    const comments = record('comment.created');
    const ada = await t.signUp({ handle: 'ada_l', tier: 'pro' });
    const grace = await t.signUp({ handle: 'grace_h', tier: 'pro' });
    const sam = await t.signUp({ handle: 'sam_free' });

    const open = await post(ada, {
      body: 'Thanks @grace_h and @Sam_Free, and me (@ada_l). Not a member: @ghost_user. An email: ada@grace_h.example. Code: `@sam_free`.',
    });
    expect(open.mentions).toEqual(['grace_h', 'sam_free', 'ada_l']);
    expect(posts[0]?.mentionedUserIds).toEqual([grace.id, sam.id]);

    // In a Pro space the free member is still linked, but is not told about something they cannot read.
    const gated = await post(ada, { space: 'pro-lounge', title: 'Pro thread', body: 'cc @grace_h @sam_free' });
    expect(gated.mentions).toEqual(['grace_h', 'sam_free']);
    expect(posts[1]?.mentionedUserIds).toEqual([grace.id]);

    const reply = await comment(grace, open.id, 'Good point @ada_l');
    expect(reply.mentions).toEqual(['ada_l']);
    expect(comments[0]?.mentionedUserIds).toEqual([ada.id]);

    const edited = await ada.patch<Post>(`/api/posts/${open.id}`, { body: 'Only @sam_free now.' });
    expect(edited.data.mentions).toEqual(['sam_free']);
    const editedComment = await grace.patch<Comment>(`/api/comments/${reply.id}`, { body: 'No mentions left' });
    expect(editedComment.data.mentions).toEqual([]);
  });
});

describe('lesson discussions', () => {
  it('attaches posts to a lesson and lists them by lesson id', async () => {
    const created = record('post.created');
    const ada = await t.signUp();
    const lessonTitle = t.ctx.content.getLesson(FIXTURE.freeLesson)?.title;

    const made = await ada.post<Post>('/api/posts', { lessonId: FIXTURE.freeLesson, title: 'Stuck on the second exercise', body: 'What counts as a lever?', kind: 'question' });
    expect(made.status).toBe(201);
    // Without a space, a lesson discussion lands in Questions.
    expect(made.data.space.slug).toBe('questions');
    expect(made.data.lesson).toEqual({ id: FIXTURE.freeLesson, trackId: 'offers', slug: 'offer-statement-basics', title: lessonTitle });
    expect(created[0]).toMatchObject({ lessonId: FIXTURE.freeLesson });
    await post(ada, { title: 'Unrelated post' });

    const listed = await ada.get<Page<PostSummary>>('/api/posts', { query: { lessonId: FIXTURE.freeLesson } });
    expect(listed.data.items.map((item) => item.id)).toEqual([made.data.id]);
    expect((await ada.get<Page<PostSummary>>('/api/posts', { query: { lessonId: FIXTURE.lessons[1] } })).data.items).toEqual([]);
    expect((await ada.get<Page<PostSummary>>('/api/posts', { query: { lessonId: FIXTURE.plannedOnlyLesson } })).data.items).toEqual([]);
    expect((await ada.get('/api/posts', { query: { lessonId: 'not a lesson id' } })).status).toBe(400);
    expect((await t.anon.get('/api/posts', { query: { lessonId: FIXTURE.freeLesson } })).status).toBe(401);

    t.ctx.settings.set('community.lessonSpace', 'feedback-teardowns');
    const elsewhere = await ada.post<Post>('/api/posts', { lessonId: FIXTURE.freeLesson, title: 'Second thread', body: 'Another question.' });
    expect(elsewhere.data.space.slug).toBe('feedback-teardowns');
    const chosen = await ada.post<Post>('/api/posts', { lessonId: FIXTURE.freeLesson, space: 'wins', title: 'Third thread', body: 'It worked.' });
    expect(chosen.data.space.slug).toBe('wins');
  });

  it('locks the discussion of a lesson the member cannot open, and refuses unknown lessons', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });

    const refused = await free.post('/api/posts', { lessonId: FIXTURE.proLesson, title: 'Can I ask here?', body: 'Probably not.' });
    expect(refused.status).toBe(402);
    expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect((await free.post('/api/posts', { lessonId: FIXTURE.plannedOnlyLesson, title: 'Not written yet', body: 'Hello?' })).status).toBe(404);

    const made = await pro.post<Post>('/api/posts', { lessonId: FIXTURE.proLesson, title: 'About the guarantee', body: 'Which one can I afford?' });
    expect(made.status).toBe(201);
    expect((await free.get('/api/posts', { query: { lessonId: FIXTURE.proLesson } })).status).toBe(402);
    expect((await pro.get<Page<PostSummary>>('/api/posts', { query: { lessonId: FIXTURE.proLesson } })).data.items).toHaveLength(1);
  });
});

describe('lesson discussions of a locked lesson', () => {
  it('are gated everywhere they can surface: feeds, the post, its comments, reactions, profiles and search', async () => {
    const created = record('post.created');
    const free = await t.signUp({ handle: 'free_member' });
    const pro = await t.signUp({ tier: 'pro', handle: 'pro_member' });
    const moderator = await t.signUp({ role: 'moderator' });
    const inbox = await free.listen();

    // The discussion lands in Questions, a space every member can read.
    const gated = await post(pro, { lessonId: FIXTURE.proLesson, title: 'Guarantee wording', body: 'The lesson caps the refund window. @free_member, thoughts?' });
    expect(gated.space).toMatchObject({ slug: 'questions', minTier: 'free' });
    const reply = await comment(pro, gated.id, 'Quoting the lesson: a refund you can afford.');
    const open = await post(pro, { title: 'An open thread about guarantees', body: 'Nothing from the lesson here.' });

    const ids = async (member: TestMember, query: Record<string, string> = {}) =>
      (await member.get<Page<PostSummary>>('/api/posts', { query })).data.items.map((item) => item.id);
    expect(await ids(free)).toEqual([open.id]);
    expect(await ids(free, { space: 'questions' })).toEqual([open.id]);
    expect(await ids(free, { author: 'pro_member' })).toEqual([open.id]);
    expect(await ids(free, { sort: 'top', period: 'all' })).toEqual([open.id]);
    expect((await free.get<MemberProfile>('/api/members/pro_member')).data.recentPosts.map((item) => item.id)).toEqual([open.id]);

    const refusals = [
      await free.get(`/api/posts/${gated.id}`),
      await free.get(`/api/posts/${gated.id}/comments`),
      await free.post(`/api/posts/${gated.id}/comments`, { body: 'Let me in' }),
      await free.put(`/api/posts/${gated.id}/reactions/like`),
      await free.get(`/api/comments/${reply.id}`),
      await free.put(`/api/comments/${reply.id}/reactions/like`),
    ];
    for (const refused of refusals) {
      expect(refused.status).toBe(402);
      expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    }
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM community_comments WHERE post_id = ?', gated.id)?.n).toBe(1);

    const found = async (member: TestMember, q: string) =>
      (await member.get<SearchHit[]>('/api/search/community', { query: { q } })).data.filter((hit) => hit.kind === 'post').map((hit) => hit.id);
    expect(await found(free, 'guarantee')).toEqual([open.id]);
    expect(await found(free, 'refund window')).toEqual([]);
    expect(await found(pro, 'refund window')).toEqual([gated.id]);

    // Nobody is told about a discussion they cannot open: no mention, no realtime hint.
    expect(created[0]).toMatchObject({ postId: gated.id, mentionedUserIds: [] });
    const openReply = await comment(pro, open.id, 'Anyone can read this one.');
    expect(await inbox.next()).toMatchObject({ type: 'community.post.created', data: { postId: open.id } });
    expect(await inbox.next()).toMatchObject({ type: 'community.comment.created', data: { commentId: openReply.id } });

    // Staff moderate everything, and the plan that opens the lesson opens its discussion.
    expect((await moderator.get<Post>(`/api/posts/${gated.id}`)).data.title).toBe('Guarantee wording');
    expect(await ids(moderator)).toEqual([open.id, gated.id]);
    free.update({ tier: 'pro' });
    expect(await ids(free)).toEqual([open.id, gated.id]);
    expect((await free.get<Page<Comment>>(`/api/posts/${gated.id}/comments`)).data.items.map((item) => item.id)).toEqual([reply.id]);
    expect(await found(free, 'refund window')).toEqual([gated.id]);
  });

  it('leaves a discussion open when its lesson is free, and follows the library when a lesson leaves it', async () => {
    await t.close();
    t = createTestApp({ modules: [community], writableContent: true });
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const onFree = await post(pro, { lessonId: FIXTURE.freeLesson, title: 'About the first lesson' });
    const onPro = await post(pro, { lessonId: FIXTURE.proLesson, title: 'About a lesson that will be withdrawn' });
    const feed = async () => (await free.get<Page<PostSummary>>('/api/posts')).data.items.map((item) => item.id);
    expect(await feed()).toEqual([onFree.id]);

    // A lesson that is no longer in the library locks nothing: there is nothing left to protect.
    rmSync(join(t.ctx.config.contentDir, 'lessons', `${FIXTURE.proLesson}.md`));
    expect(t.ctx.content.reload().ok).toBe(true);
    expect(t.ctx.content.getLesson(FIXTURE.proLesson)).toBeUndefined();
    expect(await feed()).toEqual([onPro.id, onFree.id]);
    expect((await free.get<Post>(`/api/posts/${onPro.id}`)).data.lesson).toMatchObject({ id: FIXTURE.proLesson, title: null });
  });
});

describe('deleted content is announced', () => {
  it('emits post.deleted and comment.deleted after the delete commits, and nothing for a refused delete', async () => {
    const posts = record('post.deleted');
    const comments = record('comment.deleted');
    const stillThere: boolean[] = [];
    t.ctx.bus.on('post.deleted', ({ postId }) => void stillThere.push(t.ctx.db.get('SELECT 1 AS yes FROM community_posts WHERE id = ?', postId) !== undefined));
    t.ctx.bus.on('comment.deleted', ({ commentId }) => {
      stillThere.push(t.ctx.db.get('SELECT 1 AS yes FROM community_comments WHERE id = ? AND deleted_at IS NULL', commentId) !== undefined);
    });
    const ada = await t.signUp();
    const grace = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const thread = await post(ada);
    const first = await comment(grace, thread.id, 'First');
    const withReply = await comment(grace, thread.id, 'Second, with a reply');
    const answer = await comment(ada, thread.id, 'A reply', withReply.id);
    const last = await comment(ada, thread.id, 'Third');

    expect((await ada.delete(`/api/comments/${first.id}`)).status).toBe(403);
    expect((await grace.delete(`/api/posts/${thread.id}`)).status).toBe(403);
    expect([posts, comments]).toEqual([[], []]);

    // By its author; by a moderator; and one that stays behind as a placeholder because it has a reply.
    expect((await grace.delete(`/api/comments/${first.id}`)).status).toBe(200);
    expect((await moderator.delete(`/api/comments/${last.id}`)).status).toBe(200);
    expect((await grace.delete(`/api/comments/${withReply.id}`)).status).toBe(200);
    expect(comments).toEqual([
      { commentId: first.id, postId: thread.id, authorId: grace.id, deletedBy: grace.id },
      { commentId: last.id, postId: thread.id, authorId: ada.id, deletedBy: moderator.id },
      { commentId: withReply.id, postId: thread.id, authorId: grace.id, deletedBy: grace.id },
    ]);
    expect((await grace.delete(`/api/comments/${withReply.id}`)).status).toBe(404);
    expect(comments).toHaveLength(3);

    // The post takes its remaining comment with it: reports and notifications about either can be let go.
    expect((await moderator.delete(`/api/posts/${thread.id}`)).status).toBe(200);
    expect(comments.slice(3)).toEqual([{ commentId: answer.id, postId: thread.id, authorId: ada.id, deletedBy: moderator.id }]);
    expect(posts).toEqual([{ postId: thread.id, authorId: ada.id, deletedBy: moderator.id }]);
    expect(stillThere).toEqual([false, false, false, false, false]);
  });
});

describe('suspended members', () => {
  it('are left out of comment counts and reaction totals', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const spammer = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const thread = await post(ada);
    const real = await comment(grace, thread.id, 'A real answer');
    const spam = await comment(spammer, thread.id, 'Buy followers');
    await comment(spammer, thread.id, 'Seriously, buy followers', spam.id);
    await grace.put(`/api/posts/${thread.id}/reactions/like`);
    await spammer.put(`/api/posts/${thread.id}/reactions/like`);
    await spammer.put(`/api/posts/${thread.id}/reactions/celebrate`);
    await spammer.put(`/api/comments/${real.id}/reactions/love`);

    const read = async (member: TestMember) => {
      const one = (await member.get<Post>(`/api/posts/${thread.id}`)).data;
      const listed = (await member.get<Page<PostSummary>>('/api/posts')).data.items[0];
      expect(listed).toMatchObject({ commentCount: one.commentCount, reactions: one.reactions });
      const comments = (await member.get<Page<Comment>>(`/api/posts/${thread.id}/comments`)).data.items;
      return { commentCount: one.commentCount, reactions: one.reactions, shown: comments.reduce((n, item) => n + (item.deleted ? 0 : 1) + item.replies.length, 0), comments };
    };
    expect(await read(ada)).toMatchObject({ commentCount: 3, shown: 3, reactions: { total: 3, counts: { like: 2, celebrate: 1 } } });

    spammer.update({ status: 'suspended' });
    const after = await read(ada);
    expect(after).toMatchObject({ commentCount: 1, shown: 1, reactions: { total: 1, counts: { like: 1, celebrate: 0 } } });
    expect(after.comments[0]?.reactions).toMatchObject({ total: 0, counts: { love: 0 } });
    // Staff still read the hidden comments, so their count still includes them.
    expect(await read(moderator)).toMatchObject({ commentCount: 3, shown: 3, reactions: { total: 1 } });

    spammer.update({ status: 'active' });
    expect(await read(ada)).toMatchObject({ commentCount: 3, shown: 3, reactions: { total: 3 } });
  });

  it('stop counting towards the top ranking, and count again once reinstated', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const spammer = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const pushed = await post(ada, { title: 'Pushed up by a spam account' });
    const liked = await post(grace, { title: 'Liked by real members' });
    await ada.put(`/api/posts/${liked.id}/reactions/like`);
    await comment(ada, liked.id, 'Useful, thank you');
    const spam = await comment(spammer, pushed.id, 'Great post');
    await comment(spammer, pushed.id, 'Really great post');
    await spammer.put(`/api/posts/${pushed.id}/reactions/like`);

    const top = async () => (await ada.get<Page<PostSummary>>('/api/posts', { query: { sort: 'top', period: 'all' } })).data.items.map((item) => item.title);
    expect(await top()).toEqual(['Pushed up by a spam account', 'Liked by real members']);

    setStatus(spammer, 'suspended');
    expect(await top()).toEqual(['Liked by real members', 'Pushed up by a spam account']);
    await grace.put(`/api/posts/${pushed.id}/reactions/like`);
    await ada.put(`/api/posts/${pushed.id}/reactions/like`);
    await comment(grace, pushed.id, 'A real comment');
    // Removing a hidden comment must not lower the ranking a second time.
    expect((await moderator.delete(`/api/comments/${spam.id}`)).status).toBe(200);
    expect(await top()).toEqual(['Pushed up by a spam account', 'Liked by real members']);
    expect(t.ctx.db.get<{ score: number }>('SELECT score FROM community_posts WHERE id = ?', pushed.id)?.score).toBe(4);

    setStatus(spammer, 'active');
    expect(t.ctx.db.get<{ score: number }>('SELECT score FROM community_posts WHERE id = ?', pushed.id)?.score).toBe(7);
  });
});

describe('space post counts', () => {
  it('are kept as a counter instead of being counted on every read', async () => {
    const ada = await t.signUp();
    const spammer = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const first = await post(ada, { space: 'wins' });
    await post(ada, { space: 'wins' });
    const spam = await post(spammer, { space: 'wins' });
    const pitch = await post(spammer, { space: 'sales' });

    const counts = async () => {
      const spaces = (await ada.get<Space[]>('/api/spaces')).data;
      const of = (slug: string) => spaces.find((space) => space.slug === slug)?.postCount;
      expect((await ada.get<Space>('/api/spaces/wins')).data.postCount).toBe(of('wins'));
      return { wins: of('wins'), sales: of('sales'), questions: of('questions') };
    };
    expect(await counts()).toEqual({ wins: 3, sales: 1, questions: 0 });

    const stop = watchReads();
    await ada.get('/api/spaces');
    await ada.get('/api/spaces/wins');
    const reads = stop();
    expect(reads.some((sql) => sql.includes('community_spaces'))).toBe(true);
    expect(reads.filter((sql) => sql.includes('community_posts'))).toEqual([]);

    expect((await ada.delete(`/api/posts/${first.id}`)).status).toBe(200);
    expect(await counts()).toEqual({ wins: 2, sales: 1, questions: 0 });

    // A suspended member's posts are hidden, so they are not counted either; deleting one changes nothing more.
    setStatus(spammer, 'suspended');
    expect(await counts()).toEqual({ wins: 1, sales: 0, questions: 0 });
    expect((await moderator.delete(`/api/posts/${spam.id}`)).status).toBe(200);
    expect(await counts()).toEqual({ wins: 1, sales: 0, questions: 0 });
    setStatus(spammer, 'active');
    expect(await counts()).toEqual({ wins: 1, sales: 1, questions: 0 });

    // A status change nobody announced leaves the counter alone, and deleting the post still takes it out once.
    spammer.update({ status: 'suspended' });
    expect((await moderator.delete(`/api/posts/${pitch.id}`)).status).toBe(200);
    expect(await counts()).toEqual({ wins: 1, sales: 0, questions: 0 });
    setStatus(spammer, 'suspended');
    expect(await counts()).toEqual({ wins: 1, sales: 0, questions: 0 });
  });
});

describe('upgrading an existing community', () => {
  it('backfills post counts and rankings, leaving out members who are already suspended', async () => {
    // The community as it was before the stored counts: the first two migrations, and rows written the old way.
    const before = createTestApp({ modules: [{ name: 'community', migrations: community.migrations.slice(0, 2), register: () => undefined }] });
    const ada = await before.signUp();
    const spammer = await before.signUp();
    const { db } = before.ctx;
    const wins = db.get<{ id: string }>("SELECT id FROM community_spaces WHERE slug = 'wins'")?.id ?? '';
    const now = new Date().toISOString();
    const insertPost = (id: string, userId: string, comments: number, score: number) =>
      db.run(
        `INSERT INTO community_posts (id, space_id, user_id, title, body, comment_count, reaction_count, score, last_activity_at, created_at)
         VALUES (?, ?, ?, 'An older post', 'Written before the upgrade.', ?, 1, ?, ?, ?)`,
        id,
        wins,
        userId,
        comments,
        score,
        now,
        now,
      );
    insertPost('post-a', ada.id, 2, 5);
    insertPost('post-b', spammer.id, 0, 0);
    db.run("INSERT INTO community_comments (id, post_id, user_id, body, created_at) VALUES ('c1', 'post-a', ?, 'Real', ?)", ada.id, now);
    db.run("INSERT INTO community_comments (id, post_id, user_id, body, created_at) VALUES ('c2', 'post-a', ?, 'Spam', ?)", spammer.id, now);
    db.run("INSERT INTO community_reactions (target_type, target_id, user_id, reaction, post_id, created_at) VALUES ('post', 'post-a', ?, 'like', 'post-a', ?)", spammer.id, now);
    spammer.update({ status: 'suspended' });

    // The same database, opened by the current module (the first app owns the files and deletes them at the end).
    await t.close();
    t = createTestApp({ modules: [community], dataDir: before.dataDir });
    try {
      expect(t.ctx.db.all('SELECT slug, post_count FROM community_spaces WHERE post_count > 0')).toEqual([{ slug: 'wins', post_count: 1 }]);
      expect(t.ctx.db.get('SELECT score FROM community_posts WHERE id = ?', 'post-a')).toEqual({ score: 2 });
      expect(t.ctx.db.all('SELECT user_id FROM community_hidden_members')).toEqual([{ user_id: spammer.id }]);

      // The member is known as hidden, so reinstating them counts their writing back in.
      t.ctx.users.update(spammer.id, { status: 'active' });
      t.ctx.bus.emit('admin.action', { actorId: null, action: 'admin.member_reinstated', targetType: 'user', targetId: spammer.id, summary: 'Reinstated' });
      expect(t.ctx.db.all('SELECT slug, post_count FROM community_spaces WHERE post_count > 0')).toEqual([{ slug: 'wins', post_count: 2 }]);
      expect(t.ctx.db.get('SELECT score FROM community_posts WHERE id = ?', 'post-a')).toEqual({ score: 5 });
    } finally {
      await t.close();
      await before.close();
    }
  });

  it('replaces the seeded promise of "priority feedback" on the Elite space, unless the operator rewrote the description', async () => {
    const describeElite = (app: TestApp): string => app.ctx.db.get<{ description: string }>("SELECT description FROM community_spaces WHERE slug = 'elite-roundtable'")?.description ?? '';
    const OLD = 'A small room for Elite members: numbers on the table and priority feedback.';

    // A community seeded with the old wording.
    const before = createTestApp({ modules: [{ name: 'community', migrations: community.migrations.slice(0, 3), register: () => undefined }] });
    before.ctx.db.run("UPDATE community_spaces SET description = ? WHERE slug = 'elite-roundtable'", OLD);
    // And one whose operator wrote their own.
    const edited = createTestApp({ modules: [{ name: 'community', migrations: community.migrations.slice(0, 3), register: () => undefined }] });
    edited.ctx.db.run("UPDATE community_spaces SET description = 'Our inner circle.' WHERE slug = 'elite-roundtable'");

    await t.close();
    t = createTestApp({ modules: [community], dataDir: before.dataDir });
    const kept = createTestApp({ modules: [community], dataDir: edited.dataDir });
    try {
      expect(describeElite(t)).not.toMatch(/priority feedback/);
      expect(describeElite(t)).toBe(DEFAULT_SPACES.find((space) => space.slug === 'elite-roundtable')?.description);
      expect(describeElite(kept)).toBe('Our inner circle.');
    } finally {
      await t.close();
      await kept.close();
      await before.close();
      await edited.close();
    }
  });
});

describe('member directory and profiles', () => {
  it('searches, filters, sorts and paginates the directory', async () => {
    const ada = await t.signUp({ name: 'Ada Lovelace', handle: 'ada_l' });
    const grace = await t.signUp({ name: 'Grace Hopper', handle: 'grace_h', tier: 'pro' });
    const linus = await t.signUp({ name: 'linus Torvalds', handle: 'linus_t', role: 'moderator', tier: 'elite' });
    const gone = await t.signUp({ name: 'Gone Member' });
    gone.update({ status: 'suspended' });
    grace.update({ xp: 900, headline: 'Compilers and copywriting' });
    linus.update({ xp: 300 });
    await post(grace);
    await ada.put(`/api/members/${grace.handle}/follow`);
    await linus.put(`/api/members/${ada.handle}/follow`);

    const all = await ada.get<Page<MemberSummary>>('/api/members');
    expect(all.data.items.map((item) => item.handle)).toEqual(['linus_t', 'grace_h', 'ada_l']);
    expect(all.data.items[1]).toMatchObject({ handle: 'grace_h', isFollowing: true, followsYou: false, followerCount: 1, postCount: 1, tier: 'pro' });
    expect(all.data.items[0]).toMatchObject({ isFollowing: false, followsYou: true });
    expect(all.data.items[0]).not.toHaveProperty('email');

    const names = async (query: Record<string, string | number>) => (await ada.get<Page<MemberSummary>>('/api/members', { query })).data.items.map((item) => item.handle);
    expect(await names({ q: 'hopper' })).toEqual(['grace_h']);
    expect(await names({ q: '@linus' })).toEqual(['linus_t']);
    expect(await names({ q: 'copywriting' })).toEqual(['grace_h']);
    expect(await names({ q: '100%' })).toEqual([]);
    expect(await names({ q: '_' })).toEqual(['linus_t', 'grace_h', 'ada_l']);
    expect(await names({ tier: 'elite' })).toEqual(['linus_t']);
    expect(await names({ role: 'moderator' })).toEqual(['linus_t']);
    expect(await names({ role: 'member', tier: 'pro' })).toEqual(['grace_h']);
    expect(await names({ scope: 'following' })).toEqual(['grace_h']);
    expect(await names({ scope: 'followers' })).toEqual(['linus_t']);
    expect(await names({ sort: 'level' })).toEqual(['grace_h', 'linus_t', 'ada_l']);
    expect(await names({ sort: 'name' })).toEqual(['ada_l', 'grace_h', 'linus_t']);

    for (const sort of ['newest', 'name', 'level', 'active']) {
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await ada.get<Page<MemberSummary>>('/api/members', { query: { sort, limit: 1, cursor } });
        seen.push(...page.data.items.map((item) => item.handle));
        cursor = page.data.nextCursor ?? undefined;
      } while (cursor);
      expect(seen.sort(), sort).toEqual(['ada_l', 'grace_h', 'linus_t']);
    }

    expect((await ada.get('/api/members', { query: { tier: 'platinum' } })).status).toBe(400);
    expect((await t.anon.get('/api/members')).status).toBe(401);
  });

  it('returns a profile with counts, the follow state and recent posts the viewer can read', async () => {
    const ada = await t.signUp({ name: 'Ada Lovelace', tier: 'pro' });
    const grace = await t.signUp();
    await post(ada, { title: 'Open post' });
    const gated = await post(ada, { space: 'pro-lounge', title: 'Pro post' });
    await comment(ada, gated.id, 'My own comment');
    await grace.put(`/api/members/${ada.handle}/follow`);

    const seenByGrace = (await grace.get<MemberProfile>(`/api/members/${ada.handle}`)).data;
    expect(seenByGrace).toMatchObject({
      user: { id: ada.id, name: 'Ada Lovelace', tier: 'pro' },
      counts: { posts: 2, comments: 1, followers: 1, following: 0 },
      isMe: false,
      isFollowing: true,
      followsYou: false,
    });
    expect(seenByGrace.user).not.toHaveProperty('email');
    expect(seenByGrace.recentPosts.map((item) => item.title)).toEqual(['Open post']);

    const own = (await ada.get<MemberProfile>(`/api/members/${ada.handle.toUpperCase()}`)).data;
    expect(own).toMatchObject({ isMe: true, isFollowing: false, followsYou: false });
    expect(own.recentPosts.map((item) => item.title)).toEqual(['Pro post', 'Open post']);

    expect((await grace.get('/api/members/nobody_here')).status).toBe(404);
    expect((await t.anon.get(`/api/members/${ada.handle}`)).status).toBe(401);
    ada.update({ status: 'suspended' });
    expect((await grace.get(`/api/members/${ada.handle}`)).status).toBe(404);
  });
});

describe('search', () => {
  it('finds posts, members and spaces, and never leaks a gated post', async () => {
    const ada = await t.signUp({ name: 'Ada Pricing', handle: 'ada_l' });
    const pro = await t.signUp({ name: 'Grace Hopper', handle: 'grace_h', tier: 'pro' });
    const open = await post(ada, { space: 'sales', title: 'Pricing a workshop', body: 'Anchoring against the cost of doing nothing.' });
    const byBody = await post(ada, { space: 'wins', title: 'A small win', body: 'Raised my pricing and nobody blinked.' });
    const gated = await post(pro, { space: 'pro-lounge', title: 'Pricing teardown for Pro members', body: 'Numbers inside.' });

    const hits = (await ada.get<SearchHit[]>('/api/search/community', { query: { q: 'pricing' } })).data;
    // A space whose name matches comes before one that only mentions the word in its description.
    expect(hits.filter((hit) => hit.kind === 'space')).toEqual([
      expect.objectContaining({ title: 'Offers and Pricing', url: '/community/s/offers-pricing', subtitle: 'What you sell, what you charge and how you package it.' }),
      expect.objectContaining({ title: 'Careers and Freelancing', url: '/community/s/careers-freelancing' }),
    ]);
    // A match in the title ranks above a match in the body.
    expect(hits.filter((hit) => hit.kind === 'post')).toEqual([
      { kind: 'post', id: open.id, title: 'Pricing a workshop', subtitle: 'Sales · Ada Pricing', url: `/community/post/${open.id}` },
      { kind: 'post', id: byBody.id, title: 'A small win', subtitle: 'Wins · Ada Pricing', url: `/community/post/${byBody.id}` },
    ]);
    expect(hits.filter((hit) => hit.kind === 'member')).toEqual([{ kind: 'member', id: ada.id, title: 'Ada Pricing', subtitle: '@ada_l', url: '/u/ada_l' }]);

    const forPro = (await pro.get<SearchHit[]>('/api/search/community', { query: { q: 'pricing teardown' } })).data;
    expect(forPro.filter((hit) => hit.kind === 'post').map((hit) => hit.id)).toEqual([gated.id]);

    // Prefix of the last word, several words, and search after an edit and a delete.
    const ids = async (q: string) => (await ada.get<SearchHit[]>('/api/search/community', { query: { q } })).data.filter((hit) => hit.kind === 'post').map((hit) => hit.id);
    expect(await ids('work')).toEqual([open.id]);
    expect(await ids('nobody blinked')).toEqual([byBody.id]);
    await ada.patch(`/api/posts/${byBody.id}`, { body: 'Raised my rates and it went fine.' });
    expect(await ids('blinked')).toEqual([]);
    expect(await ids('rates')).toEqual([byBody.id]);
    await ada.delete(`/api/posts/${open.id}`);
    expect(await ids('workshop')).toEqual([]);

    const locked = (await ada.get<SearchHit[]>('/api/search/community', { query: { q: 'lounge' } })).data;
    expect(locked).toEqual([expect.objectContaining({ kind: 'space', title: 'Pro Lounge', subtitle: expect.stringMatching(/^Pro members · /) })]);
    const members = (await ada.get<SearchHit[]>('/api/search/community', { query: { q: '@grace' } })).data;
    expect(members).toEqual([expect.objectContaining({ kind: 'member', url: '/u/grace_h' })]);
  });

  it('ranks inside the full-text index before it reads a single post', async () => {
    const ada = await t.signUp();
    await post(ada, { title: 'Marketing a workshop', body: 'Marketing, marketing, marketing.' });

    const stop = watchReads();
    const hits = (await ada.get<SearchHit[]>('/api/search/community', { query: { q: 'marketing' } })).data;
    const reads = stop();
    expect(hits.filter((hit) => hit.kind === 'post')).toHaveLength(1);
    const ranking = reads.filter((sql) => sql.includes('MATCH'));
    expect(ranking).toHaveLength(1);
    // The statement that ranks touches the index only, and is bounded: no row per matching post is fetched to sort it.
    expect(ranking[0]).not.toMatch(/JOIN|community_posts\b|users/);
    expect(ranking[0]).toMatch(/LIMIT/);
  });

  it('still finds a post the member can read when many better matches are hidden from them', async () => {
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const visible = await post(pro, { space: 'wins', title: 'A small win', body: 'One mention of retention, far down the ranking.' });
    for (let i = 0; i < 105; i++) await post(pro, { space: 'pro-lounge', title: `Retention teardown ${i}`, body: 'Retention, retention, retention.' });

    const hits = (await free.get<SearchHit[]>('/api/search/community', { query: { q: 'retention' } })).data;
    expect(hits.filter((hit) => hit.kind === 'post').map((hit) => hit.id)).toEqual([visible.id]);
    const forPro = (await pro.get<SearchHit[]>('/api/search/community', { query: { q: 'retention', limit: 3 } })).data;
    expect(forPro.filter((hit) => hit.kind === 'post').every((hit) => hit.title.startsWith('Retention teardown'))).toBe(true);
  });

  it('treats search syntax as plain text, ignores very short queries and requires a session', async () => {
    const ada = await t.signUp();
    await post(ada, { title: 'Quotes "and" stars*', body: 'NEAR(a b) OR title:x AND -minus' });

    for (const q of ['"', 'title:x', 'a OR b', 'NEAR(', '*', '(((', 'x" OR "y', '%', "'; DROP TABLE community_posts; --"]) {
      const res = await ada.get<SearchHit[]>('/api/search/community', { query: { q } });
      expect(res.status, q).toBe(200);
    }
    expect((await ada.get<SearchHit[]>('/api/search/community', { query: { q: 'a' } })).data).toEqual([]);
    expect((await ada.get<SearchHit[]>('/api/search/community')).data).toEqual([]);
    expect((await ada.get<SearchHit[]>('/api/search/community', { query: { q: 'stars' } })).data).toHaveLength(1);
    expect((await ada.get('/api/search/community', { query: { q: 'x'.repeat(81) } })).status).toBe(400);
    expect((await t.anon.get('/api/search/community', { query: { q: 'pricing' } })).status).toBe(401);
  });
});

describe('realtime, limits, stats and seed', () => {
  it('hints open feeds about new posts and comments, respecting the space tier', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const free = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const freeInbox = await free.listen();
    const proInbox = await pro.listen();

    const gated = await post(ada, { space: 'pro-lounge', title: 'Pro thread' });
    expect(await proInbox.next('community.post.created')).toEqual({
      type: 'community.post.created',
      data: { postId: gated.id, spaceId: gated.space.id, spaceSlug: 'pro-lounge', authorId: ada.id },
    });
    const open = await post(ada, { title: 'Open thread' });
    // The free member's first community message is the open post: the Pro one never reached them.
    expect((await freeInbox.next<{ postId: string }>('community.post.created')).data.postId).toBe(open.id);

    const reply = await comment(pro, open.id, 'Hello');
    expect(await freeInbox.next('community.comment.created')).toEqual({
      type: 'community.comment.created',
      data: { postId: open.id, commentId: reply.id, authorId: pro.id },
    });
  });

  it('rate limits posting', async () => {
    await t.close();
    t = createTestApp({ modules: [community], rateLimits: true });
    const ada = await t.signUp();
    for (let i = 0; i < 8; i++) await post(ada, { title: `Post number ${i}` });

    const limited = await ada.post('/api/posts', { space: 'wins', title: 'One too many', body: 'Slow down.' });
    expect(limited.status).toBe(429);
    expect(limited.error?.code).toBe('rate_limited');
    expect(limited.headers.get('Retry-After')).not.toBeNull();
    // Reading is not limited by the write limit.
    expect((await ada.get('/api/posts')).status).toBe(200);
  });

  it('reports counters for the admin overview', async () => {
    const ada = await t.signUp();
    const grace = await t.signUp();
    const made = await post(ada);
    const top = await comment(grace, made.id, 'A comment');
    await comment(ada, made.id, 'A reply', top.id);
    await grace.delete(`/api/comments/${top.id}`);
    await grace.put(`/api/posts/${made.id}/reactions/like`);
    await grace.put(`/api/members/${ada.handle}/follow`);

    expect(t.ctx.stats.collect().community).toEqual({ posts: 1, comments: 1, reactions: 1, follows: 1, postsLast7Days: 1 });
  });

  it('seeds demo conversations once, without emitting events, and only for demo members', async () => {
    const events = record('post.created');
    await community.seed?.(t.ctx);
    expect(t.ctx.stats.collect().community).toMatchObject({ posts: 0 });

    const admin = await t.signUp({ email: 'admin@demo.example.com', handle: 'demo_admin', role: 'admin', tier: 'elite' });
    await t.signUp({ email: 'maya@demo.example.com', handle: 'maya_okafor', role: 'moderator', tier: 'elite' });
    await t.signUp({ email: 'leo@demo.example.com', handle: 'leo_brandt', tier: 'pro' });
    await t.signUp({ email: 'priya@demo.example.com', handle: 'priya_raman', tier: 'pro' });
    const sam = await t.signUp({ email: 'sam@demo.example.com', handle: 'sam_whitfield' });

    await community.seed?.(t.ctx);
    const first = t.ctx.stats.collect().community;
    expect(first?.posts).toBe(12);
    expect(first?.comments).toBeGreaterThan(15);
    expect(first?.follows).toBe(9);
    await community.seed?.(t.ctx);
    expect(t.ctx.stats.collect().community).toEqual(first);
    expect(events).toEqual([]);

    // The stored counters match what is really there.
    const drift = t.ctx.db.all(
      `SELECT p.id FROM community_posts p
        WHERE p.comment_count <> (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id)
           OR p.reaction_count <> (SELECT COUNT(*) FROM community_reactions r WHERE r.target_type = 'post' AND r.target_id = p.id)
           OR p.score <> p.reaction_count + 2 * p.comment_count`,
    );
    expect(drift).toEqual([]);

    const feed = (await sam.get<Page<PostSummary>>('/api/posts', { query: { limit: 50 } })).data.items;
    expect(feed).toHaveLength(10);
    expect(feed.every((item) => item.createdAt <= new Date().toISOString())).toBe(true);
    expect((await admin.get<Page<PostSummary>>('/api/posts', { query: { limit: 50 } })).data.items).toHaveLength(12);
    const intro = (await sam.get<Page<PostSummary>>('/api/posts', { query: { space: 'introductions' } })).data.items;
    expect(intro[0]).toMatchObject({ pinned: true, title: 'Welcome to the demo community: start here' });
    const lessonThread = (await sam.get<Page<PostSummary>>('/api/posts', { query: { lessonId: FIXTURE.lessons[0] } })).data.items;
    expect(lessonThread.map((item) => item.author.handle)).toEqual(['sam_whitfield']);
    expect((await sam.get<SearchHit[]>('/api/search/community', { query: { q: 'churn' } })).data.some((hit) => hit.kind === 'post')).toBe(true);
    const thread = (await sam.get<Page<Comment>>(`/api/posts/${feed.find((item) => item.title.startsWith('Month-three'))?.id}/comments`)).data.items;
    expect(thread[0]?.replies[0]?.mentions).toEqual(['priya_raman']);
  });
});
