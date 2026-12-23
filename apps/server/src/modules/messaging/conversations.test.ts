import type { DomainEvents, Page } from '@guild/shared';
import type {
  BlockedMember,
  Conversation,
  MemberSearchResult,
  Message,
  MessageNewPayload,
  MessageReadPayload,
  StartConversationResult,
  UnreadCounts,
} from '@guild/shared/messaging';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TestApp, type TestMember, createTestApp } from '../../testing.ts';
import messaging from './index.ts';

let t: TestApp;
beforeEach(() => {
  t = createTestApp({ modules: [messaging] });
});
afterEach(async () => {
  await t.close();
});

const start = (from: TestMember, handles: string[], body = 'Hello there', title?: string) =>
  from.post<StartConversationResult>('/api/messaging/conversations', { handles, body, title });

describe('direct messages', () => {
  it('starts a direct conversation, delivers messages both ways and keeps one conversation per pair', async () => {
    const ada = await t.signUp({ tier: 'pro', name: 'Ada Lovelace' });
    const grace = await t.signUp({ name: 'Grace Hopper' });

    const started = await start(ada, [grace.handle], '  First message  ');
    expect(started.status).toBe(201);
    expect(started.data.created).toBe(true);
    expect(started.data.message).toMatchObject({ body: 'First message', deleted: false, sender: { id: ada.id, handle: ada.handle } });
    expect(started.data.conversation).toMatchObject({ kind: 'direct', title: 'Grace Hopper', unreadCount: 0, canReply: true });
    const conversationId = started.data.conversation.id;

    // The recipient is on the free plan: replying is open to everyone.
    const reply = await grace.post<Message>(`/api/messaging/conversations/${conversationId}/messages`, { body: 'Nice to meet you' });
    expect(reply.status).toBe(201);

    // Writing to the same member again continues the conversation instead of creating a second one.
    const again = await start(ada, [grace.handle], 'Second message');
    expect(again.status).toBe(200);
    expect(again.data.created).toBe(false);
    expect(again.data.conversation.id).toBe(conversationId);

    const inbox = await grace.get<Page<Conversation>>('/api/messaging/conversations');
    expect(inbox.data.items).toHaveLength(1);
    expect(inbox.data.items[0]).toMatchObject({ id: conversationId, title: 'Ada Lovelace', unreadCount: 1, lastMessage: { body: 'Second message' } });
    expect(inbox.data.items[0]?.participants.map((p) => p.handle)).toEqual([ada.handle]);

    const thread = await grace.get<Page<Message>>(`/api/messaging/conversations/${conversationId}/messages`);
    expect(thread.data.items.map((m) => m.body)).toEqual(['Second message', 'Nice to meet you', 'First message']);
  });

  it('needs the pro tier to start a conversation, but lets anyone reply and lets the team start one', async () => {
    const free = await t.signUp();
    const other = await t.signUp();
    const pro = await t.signUp({ tier: 'pro' });
    const moderator = await t.signUp({ role: 'moderator' });

    const refused = await start(free, [other.handle]);
    expect(refused.status).toBe(402);
    expect(refused.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });

    // Once a pro member has written, the free member can answer through the same endpoint.
    await start(pro, [free.handle], 'Welcome!');
    const answer = await start(free, [pro.handle], 'Thanks!');
    expect(answer.status).toBe(200);
    expect(answer.data.created).toBe(false);

    expect((await start(moderator, [free.handle], 'A note from the team')).status).toBe(201);
  });

  it('tracks unread counts and read state', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    const { conversation } = (await start(ada, [grace.handle], 'one')).data;
    await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'two' });

    expect((await grace.get<UnreadCounts>('/api/messaging/unread')).data).toEqual({ conversations: 1, notifications: 0 });
    expect((await ada.get<UnreadCounts>('/api/messaging/unread')).data.conversations).toBe(0);
    expect((await grace.get<Conversation>(`/api/messaging/conversations/${conversation.id}`)).data.unreadCount).toBe(2);

    const adaStream = await ada.listen();
    const read = await grace.post<Conversation>(`/api/messaging/conversations/${conversation.id}/read`);
    expect(read.data.unreadCount).toBe(0);
    expect(read.data.lastReadMessageId).toBe(read.data.lastMessage?.id);
    // The sender sees that the message was read.
    const seen = await adaStream.next<MessageReadPayload>('message.read');
    expect(seen.data).toMatchObject({ conversationId: conversation.id, userId: grace.id, lastReadMessageId: read.data.lastMessage?.id });
    const fromAda = await ada.get<Conversation>(`/api/messaging/conversations/${conversation.id}`);
    expect(fromAda.data.participants[0]?.lastReadMessageId).toBe(read.data.lastMessage?.id);

    expect((await grace.get<UnreadCounts>('/api/messaging/unread')).data.conversations).toBe(0);

    // A muted conversation still counts its messages but stays out of the badge.
    await grace.patch(`/api/messaging/conversations/${conversation.id}`, { muted: true });
    await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'three' });
    expect((await grace.get<Conversation>(`/api/messaging/conversations/${conversation.id}`)).data).toMatchObject({ muted: true, unreadCount: 1 });
    expect((await grace.get<UnreadCounts>('/api/messaging/unread')).data.conversations).toBe(0);
  });

  it('pages through conversations and messages with cursors', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const others = [await t.signUp(), await t.signUp(), await t.signUp()];
    for (const other of others) await start(ada, [other.handle], `Hello ${other.handle}`);

    const first = await ada.get<Page<Conversation>>('/api/messaging/conversations', { query: { limit: 2 } });
    expect(first.data.items.map((c) => c.participants[0]?.handle)).toEqual([others[2]?.handle, others[1]?.handle]);
    expect(first.data.nextCursor).not.toBeNull();
    const second = await ada.get<Page<Conversation>>('/api/messaging/conversations', { query: { limit: 2, cursor: first.data.nextCursor ?? undefined } });
    expect(second.data.items.map((c) => c.participants[0]?.handle)).toEqual([others[0]?.handle]);
    expect(second.data.nextCursor).toBeNull();

    const conversationId = second.data.items[0]?.id;
    for (const body of ['two', 'three', 'four', 'five']) await ada.post(`/api/messaging/conversations/${conversationId}/messages`, { body });
    const newest = await ada.get<Page<Message>>(`/api/messaging/conversations/${conversationId}/messages`, { query: { limit: 3 } });
    expect(newest.data.items.map((m) => m.body)).toEqual(['five', 'four', 'three']);
    const older = await ada.get<Page<Message>>(`/api/messaging/conversations/${conversationId}/messages`, {
      query: { limit: 3, cursor: newest.data.nextCursor ?? undefined },
    });
    expect(older.data.items.map((m) => m.body)).toEqual(['two', `Hello ${others[0]?.handle}`]);
    expect(older.data.nextCursor).toBeNull();

    expect((await ada.get('/api/messaging/conversations', { query: { cursor: 'not-a-cursor' } })).error?.code).toBe('bad_request');
  });

  it('pushes message.new to the recipients and emits message.sent', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    const emitted: DomainEvents['message.sent'][] = [];
    t.ctx.bus.on('message.sent', (event) => void emitted.push(event));
    const graceStream = await grace.listen();

    const started = await start(ada, [grace.handle], 'Are you joining the teardown on Thursday?');
    const pushed = await graceStream.next<MessageNewPayload>('message.new');
    expect(pushed.data).toMatchObject({
      conversationId: started.data.conversation.id,
      message: { id: started.data.message.id, body: 'Are you joining the teardown on Thursday?', sender: { id: ada.id } },
    });
    expect(emitted).toEqual([
      {
        senderId: ada.id,
        conversationId: started.data.conversation.id,
        messageId: started.data.message.id,
        recipientIds: [grace.id],
        preview: 'Are you joining the teardown on Thursday?',
      },
    ]);
  });

  it('runs small group conversations: create, rename, leave', async () => {
    const ada = await t.signUp({ tier: 'pro', name: 'Ada' });
    const grace = await t.signUp({ name: 'Grace' });
    const joan = await t.signUp({ name: 'Joan' });

    const started = await start(ada, [grace.handle, joan.handle, ada.handle], 'Study group?', 'Offers study group');
    expect(started.status).toBe(201);
    expect(started.data.conversation).toMatchObject({ kind: 'group', title: 'Offers study group', customTitle: 'Offers study group' });
    expect(started.data.conversation.participants.map((p) => p.name).sort()).toEqual(['Grace', 'Joan']);
    const id = started.data.conversation.id;

    // Without a title the group is named after the other members.
    const untitled = await start(ada, [grace.handle, joan.handle], 'Another one');
    expect(untitled.data.conversation.title).toBe('Grace, Joan');
    expect(untitled.data.conversation.id).not.toBe(id);

    const renamed = await grace.patch<Conversation>(`/api/messaging/conversations/${id}`, { title: 'Offer nerds' });
    expect(renamed.data.title).toBe('Offer nerds');

    const joanStream = await joan.listen();
    await grace.post(`/api/messaging/conversations/${id}/messages`, { body: 'Hello both' });
    expect((await joanStream.next<MessageNewPayload>('message.new')).data.message.body).toBe('Hello both');

    expect((await joan.post(`/api/messaging/conversations/${id}/leave`)).status).toBe(200);
    expect((await joan.get(`/api/messaging/conversations/${id}`)).status).toBe(404);
    expect((await joan.post(`/api/messaging/conversations/${id}/messages`, { body: 'Still here?' })).status).toBe(404);
    expect((await ada.get<Conversation>(`/api/messaging/conversations/${id}`)).data.participants.map((p) => p.name)).toEqual(['Grace']);

    // A direct conversation can be neither renamed nor left.
    const direct = (await start(ada, [grace.handle])).data.conversation;
    expect((await ada.patch(`/api/messaging/conversations/${direct.id}`, { title: 'Nope' })).status).toBe(400);
    expect((await ada.post(`/api/messaging/conversations/${direct.id}/leave`)).status).toBe(400);
  });

  it('lets the sender delete a message, and nobody else', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    const { conversation, message } = (await start(ada, [grace.handle], 'Sent by mistake')).data;

    expect((await grace.delete(`/api/messaging/messages/${message.id}`)).status).toBe(404);
    expect((await ada.delete(`/api/messaging/messages/${message.id}`)).status).toBe(200);
    expect((await ada.delete(`/api/messaging/messages/${message.id}`)).status).toBe(404);

    const thread = await grace.get<Page<Message>>(`/api/messaging/conversations/${conversation.id}/messages`);
    expect(thread.data.items).toEqual([expect.objectContaining({ id: message.id, body: '', deleted: true })]);
    expect((await grace.get<Conversation>(`/api/messaging/conversations/${conversation.id}`)).data.unreadCount).toBe(0);
    // The text is gone from the database, not just hidden.
    expect(t.ctx.db.get<{ body: string }>('SELECT body FROM messaging_messages WHERE id = ?', message.id)?.body).toBe('');
  });

  it('rejects visitors, strangers and invalid input', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    const mallory = await t.signUp({ tier: 'pro' });
    const { conversation } = (await start(ada, [grace.handle])).data;

    for (const [method, path] of [
      ['GET', '/api/messaging/conversations'],
      ['POST', '/api/messaging/conversations'],
      ['GET', `/api/messaging/conversations/${conversation.id}`],
      ['GET', `/api/messaging/conversations/${conversation.id}/messages`],
      ['POST', `/api/messaging/conversations/${conversation.id}/messages`],
      ['POST', `/api/messaging/conversations/${conversation.id}/read`],
      ['GET', '/api/messaging/unread'],
      ['GET', '/api/messaging/members'],
      ['GET', '/api/messaging/blocks'],
    ] as const) {
      const res = await t.anon.request(method, path, method === 'POST' ? { body: {} } : undefined);
      expect(res.status, `${method} ${path}`).toBe(401);
    }

    // Someone else's conversation is "not found", never "forbidden".
    expect((await mallory.get(`/api/messaging/conversations/${conversation.id}`)).status).toBe(404);
    expect((await mallory.get(`/api/messaging/conversations/${conversation.id}/messages`)).status).toBe(404);
    expect((await mallory.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'Let me in' })).status).toBe(404);
    expect((await mallory.post(`/api/messaging/conversations/${conversation.id}/read`)).status).toBe(404);
    expect((await mallory.patch(`/api/messaging/conversations/${conversation.id}`, { muted: true })).status).toBe(404);

    const empty = await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: '   ' });
    expect(empty.status).toBe(400);
    expect(empty.error?.details).toEqual([expect.objectContaining({ path: ['body'], message: 'Write a message first' })]);
    expect((await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'x'.repeat(4001) })).status).toBe(400);

    const unknown = await start(ada, ['nobody_here']);
    expect(unknown.status).toBe(400);
    expect(unknown.error?.details).toEqual([expect.objectContaining({ path: ['handles'], message: '@nobody_here is not a member' })]);
    expect((await start(ada, [ada.handle])).status).toBe(400);
    expect((await start(ada, [])).status).toBe(400);

    const suspended = await t.signUp();
    suspended.update({ status: 'suspended' });
    expect((await start(ada, [suspended.handle])).status).toBe(400);
  });

  it('limits how fast messages can be sent', async () => {
    await t.close();
    t = createTestApp({ modules: [messaging], rateLimits: true });
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    const { conversation } = (await start(ada, [grace.handle])).data;

    let last = 201;
    for (let i = 0; i < 40 && last === 201; i++) {
      last = (await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: `message ${i}` })).status;
    }
    expect(last).toBe(429);
    const refused = await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'one more' });
    expect(refused.error?.code).toBe('rate_limited');
    expect(refused.headers.get('Retry-After')).not.toBeNull();
    // The limit is per member.
    expect((await grace.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'my turn' })).status).toBe(201);
  });
});

describe('the recipient picker', () => {
  it('finds members by name or handle and knows about existing conversations', async () => {
    const ada = await t.signUp({ tier: 'pro', name: 'Ada Lovelace', handle: 'ada' });
    const grace = await t.signUp({ name: 'Grace Hopper', handle: 'grace_hopper' });
    await t.signUp({ name: 'Grant Morrison', handle: 'gmorrison' });
    const suspended = await t.signUp({ name: 'Greta Gone', handle: 'greta' });
    suspended.update({ status: 'suspended' });
    await start(ada, [grace.handle]);

    const byName = await ada.get<MemberSearchResult[]>('/api/messaging/members', { query: { q: 'gra' } });
    expect(byName.data.map((r) => r.member.handle)).toEqual(['grace_hopper', 'gmorrison']);
    expect(byName.data[0]?.conversationId).not.toBeNull();
    expect(byName.data[1]).toMatchObject({ conversationId: null, blockedByMe: false });
    // Emails never leave the server.
    expect(JSON.stringify(byName.body)).not.toContain('@example.com');

    expect((await ada.get<MemberSearchResult[]>('/api/messaging/members', { query: { q: '@gmor' } })).data.map((r) => r.member.handle)).toEqual(['gmorrison']);
    expect((await ada.get<MemberSearchResult[]>('/api/messaging/members', { query: { q: 'ada' } })).data).toEqual([]);
    expect((await ada.get<MemberSearchResult[]>('/api/messaging/members', { query: { q: '%' } })).data).toEqual([]);

    // Nothing typed yet: recent conversation partners come first.
    const suggestions = await ada.get<MemberSearchResult[]>('/api/messaging/members');
    expect(suggestions.data.map((r) => r.member.handle)).toEqual(['grace_hopper', 'gmorrison']);

    const one = await ada.get<MemberSearchResult>('/api/messaging/members/grace_hopper');
    expect(one.data).toMatchObject({ member: { handle: 'grace_hopper', name: 'Grace Hopper' }, blockedByMe: false });
    expect((await ada.get('/api/messaging/members/greta')).status).toBe(404);
    expect((await ada.get('/api/messaging/members/ada')).status).toBe(404);
  });
});

describe('blocking', () => {
  it('stops messages in both directions without saying who blocked whom', async () => {
    const ada = await t.signUp({ tier: 'pro', handle: 'ada' });
    const grace = await t.signUp({ tier: 'pro', handle: 'grace' });
    const { conversation } = (await start(ada, [grace.handle])).data;

    const blocked = await grace.post<BlockedMember>('/api/messaging/blocks', { handle: 'ada' });
    expect(blocked.status).toBe(201);
    expect(blocked.data.member.handle).toBe('ada');
    expect((await grace.get<BlockedMember[]>('/api/messaging/blocks')).data.map((b) => b.member.handle)).toEqual(['ada']);

    const refused = await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'Hello?' });
    expect(refused.status).toBe(403);
    expect(refused.error?.message).toBe('You cannot send messages in this conversation.');
    expect((await grace.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'Hi' })).status).toBe(403);
    expect((await start(ada, ['grace'])).status).toBe(403);

    expect((await ada.get<Conversation>(`/api/messaging/conversations/${conversation.id}`)).data).toMatchObject({
      canReply: false,
      replyBlockedReason: 'blocked',
      blockedByMe: false,
    });
    expect((await grace.get<Conversation>(`/api/messaging/conversations/${conversation.id}`)).data).toMatchObject({ canReply: false, blockedByMe: true });

    // The member who blocked disappears from the other's picker; a group with both cannot be started either.
    expect((await ada.get<MemberSearchResult[]>('/api/messaging/members', { query: { q: 'grace' } })).data).toEqual([]);
    expect((await ada.get('/api/messaging/members/grace')).status).toBe(404);
    const joan = await t.signUp();
    expect((await start(ada, ['grace', joan.handle])).status).toBe(403);

    expect((await grace.delete(`/api/messaging/blocks/${ada.id}`)).status).toBe(200);
    expect((await grace.delete(`/api/messaging/blocks/${ada.id}`)).status).toBe(404);
    expect((await ada.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'Hello again' })).status).toBe(201);
  });

  it('refuses to block yourself, strangers and the team', async () => {
    const ada = await t.signUp({ handle: 'ada' });
    const moderator = await t.signUp({ role: 'moderator', handle: 'mod_maya' });

    expect((await ada.post('/api/messaging/blocks', { handle: 'ada' })).status).toBe(400);
    expect((await ada.post('/api/messaging/blocks', { handle: 'nobody_here' })).status).toBe(404);
    expect((await ada.post('/api/messaging/blocks', { handle: moderator.handle })).status).toBe(403);
    expect((await t.anon.post('/api/messaging/blocks', { handle: 'ada' })).status).toBe(401);
  });
});

describe('admin counters', () => {
  it('reports conversations and messages', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const grace = await t.signUp();
    const { conversation, message } = (await start(ada, [grace.handle])).data;
    await grace.post(`/api/messaging/conversations/${conversation.id}/messages`, { body: 'Hi' });
    await ada.delete(`/api/messaging/messages/${message.id}`);
    expect(t.ctx.stats.collect().messaging).toMatchObject({ conversations: 1, messages: 1, upcomingEvents: 0, rsvps: 0 });
  });
});
