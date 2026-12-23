import { type Page, roleAtLeast, tierAtLeast } from '@guild/shared';
import {
  type BlockedMember,
  type Conversation,
  type ConversationParticipant,
  type ConversationUpdatedPayload,
  type MemberSearchResult,
  type Message,
  type MessageDeletedPayload,
  type MessageNewPayload,
  type MessageReadPayload,
  type MessagingMember,
  type ReplyBlockedReason,
  type StartConversationResult,
  BlockMemberSchema,
  GROUP_MAX_MEMBERS,
  MESSAGING_REALTIME,
  MemberSearchQuerySchema,
  MessagingPageQuerySchema,
  START_CONVERSATION_TIER,
  SendMessageSchema,
  StartConversationSchema,
  UpdateConversationSchema,
} from '@guild/shared/messaging';
import { z } from 'zod';
import {
  type App,
  type AppContext,
  type Ctx,
  type User,
  AppError,
  authUser,
  decodeCursor,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  rateLimited,
  requireAuth,
  toPage,
} from '../../core/index.ts';
import { countOf, escapeLike, formerMember, hasBlocked, toMember } from './members.ts';

interface ConversationRow {
  id: string;
  kind: 'direct' | 'group';
  title: string;
  created_at: string;
  last_message_id: string | null;
  last_message_at: string;
}

/** A conversation joined with the viewer's own participant row. */
interface MembershipRow extends ConversationRow {
  my_last_read: string | null;
  my_muted: number;
}

interface ParticipantRow {
  user_id: string;
  last_read_message_id: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  deleted_at: string | null;
}

const MEMBERSHIP_COLUMNS =
  'c.id, c.kind, c.title, c.created_at, c.last_message_id, c.last_message_at, p.last_read_message_id AS my_last_read, p.muted AS my_muted';
const MESSAGE_COLUMNS = 'id, conversation_id, sender_id, body, created_at, deleted_at';

const PREVIEW_LENGTH = 140;
const previewOf = (body: string): string => {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH - 1)}…` : flat;
};

/** "Maya Okafor, Leo Brandt and 2 more" */
function namesOf(members: MessagingMember[]): string {
  const names = members.map((member) => member.name);
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

const fieldError = (field: string, message: string): AppError => AppError.badRequest(`${field}: ${message}`, [{ path: [field], message, code: 'custom' }]);

/** Direct messages: conversations, messages, read state, the recipient picker and blocking. */
export function registerConversations(app: App, ctx: Ctx): void {
  const { db, bus, realtime, users } = ctx;

  // Limits are keyed by member. Sending covers every message; starting covers new conversations only.
  const sendLimiter = ctx.rateLimiter({ name: 'messaging.send', limit: 40, windowMs: 60_000 });
  const startLimiter = ctx.rateLimiter({ name: 'messaging.start', limit: 15, windowMs: 60 * 60_000 });
  const searchLimit = ctx.rateLimit({ name: 'messaging.search', limit: 120, windowMs: 60_000 });
  const blockLimit = ctx.rateLimit({ name: 'messaging.block', limit: 30, windowMs: 60 * 60_000 });

  const takeSend = (userId: string): void => {
    const decision = sendLimiter.take(userId);
    if (!decision.allowed) throw rateLimited(decision, 'You are sending messages very quickly. Give it a moment.');
  };

  // --- reading ---------------------------------------------------------------------------------------------

  const membership = (conversationId: string, userId: string): MembershipRow | undefined =>
    db.get<MembershipRow>(
      `SELECT ${MEMBERSHIP_COLUMNS}
         FROM messaging_participants p JOIN messaging_conversations c ON c.id = p.conversation_id
        WHERE p.conversation_id = ? AND p.user_id = ? AND p.left_at IS NULL`,
      conversationId,
      userId,
    );

  /** Someone else's conversation is "not found", never "forbidden". */
  const requireMembership = (c: AppContext, me: User): MembershipRow => {
    const row = membership(c.req.param('id') ?? '', me.id);
    if (!row) throw AppError.notFound('Conversation not found');
    return row;
  };

  const activeParticipants = (conversationId: string): ParticipantRow[] =>
    db.all<ParticipantRow>(
      'SELECT user_id, last_read_message_id FROM messaging_participants WHERE conversation_id = ? AND left_at IS NULL ORDER BY joined_at, user_id',
      conversationId,
    );

  const activeParticipantIds = (conversationId: string): string[] => activeParticipants(conversationId).map((row) => row.user_id);

  const toMessage = (row: MessageRow, members: Map<string, User>): Message => {
    const sender = members.get(row.sender_id);
    return {
      id: row.id,
      conversationId: row.conversation_id,
      sender: sender ? toMember(sender) : formerMember(row.sender_id),
      body: row.deleted_at === null ? row.body : '',
      deleted: row.deleted_at !== null,
      createdAt: row.created_at,
    };
  };

  const unreadIn = (conversationId: string, viewerId: string, lastRead: string | null): number =>
    countOf(
      db,
      `SELECT COUNT(*) AS n FROM messaging_messages
        WHERE conversation_id = ? AND sender_id <> ? AND deleted_at IS NULL AND (? IS NULL OR id > ?)`,
      conversationId,
      viewerId,
      lastRead,
      lastRead,
    );

  const toConversation = (row: MembershipRow, viewer: User): Conversation => {
    const others = activeParticipants(row.id).filter((participant) => participant.user_id !== viewer.id);
    const lastRow = row.last_message_id
      ? db.get<MessageRow>(`SELECT ${MESSAGE_COLUMNS} FROM messaging_messages WHERE id = ?`, row.last_message_id)
      : undefined;
    const people = users.getMany([...others.map((participant) => participant.user_id), ...(lastRow ? [lastRow.sender_id] : [])]);

    const participants: ConversationParticipant[] = others.flatMap((participant) => {
      const user = people.get(participant.user_id);
      return user ? [{ ...toMember(user), lastReadMessageId: participant.last_read_message_id }] : [];
    });

    let replyBlockedReason: ReplyBlockedReason | null = null;
    let blockedByMe = false;
    if (row.kind === 'direct') {
      const other = others[0] ? people.get(others[0].user_id) : undefined;
      if (!other || other.status !== 'active') {
        replyBlockedReason = 'unavailable';
      } else {
        blockedByMe = hasBlocked(db, viewer.id, other.id);
        if (blockedByMe || hasBlocked(db, other.id, viewer.id)) replyBlockedReason = 'blocked';
      }
    }

    const fallbackTitle = row.kind === 'group' ? 'Just you' : 'Former member';
    return {
      id: row.id,
      kind: row.kind,
      title: row.title || (participants.length > 0 ? namesOf(participants) : fallbackTitle),
      customTitle: row.title,
      participants,
      lastMessage: lastRow ? toMessage(lastRow, people) : null,
      unreadCount: unreadIn(row.id, viewer.id, row.my_last_read),
      lastReadMessageId: row.my_last_read,
      muted: row.my_muted === 1,
      canReply: replyBlockedReason === null,
      replyBlockedReason,
      blockedByMe,
      createdAt: row.created_at,
      updatedAt: row.last_message_at,
    };
  };

  const conversationFor = (conversationId: string, viewer: User): Conversation => {
    const row = membership(conversationId, viewer.id);
    if (!row) throw AppError.notFound('Conversation not found');
    return toConversation(row, viewer);
  };

  const directKey = (a: string, b: string): string => [a, b].sort().join(':');

  const directConversationId = (a: string, b: string): string | null =>
    db.get<{ id: string }>('SELECT id FROM messaging_conversations WHERE direct_key = ?', directKey(a, b))?.id ?? null;

  // --- writing ---------------------------------------------------------------------------------------------

  /** Stores a message and moves the conversation to the top. Call inside a transaction. */
  const insertMessage = (conversationId: string, senderId: string, body: string): MessageRow => {
    const row: MessageRow = { id: newId(), conversation_id: conversationId, sender_id: senderId, body, created_at: nowIso(), deleted_at: null };
    db.run(
      'INSERT INTO messaging_messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)',
      row.id,
      row.conversation_id,
      row.sender_id,
      row.body,
      row.created_at,
    );
    db.run('UPDATE messaging_conversations SET last_message_id = ?, last_message_at = ? WHERE id = ?', row.id, row.created_at, conversationId);
    // Whoever writes has, by definition, read everything up to their own message.
    db.run('UPDATE messaging_participants SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?', row.id, conversationId, senderId);
    return row;
  };

  /** Tells the members of a conversation about a new message. Call after the write is committed. */
  const announce = (row: MessageRow, sender: User): Message => {
    const message = toMessage(row, new Map([[sender.id, sender]]));
    const memberIds = activeParticipantIds(row.conversation_id);
    const payload: MessageNewPayload = { conversationId: row.conversation_id, message };
    // The sender is included so their other tabs and devices stay in step.
    realtime.publishMany(memberIds, { type: MESSAGING_REALTIME.messageNew, data: payload });
    bus.emit('message.sent', {
      senderId: sender.id,
      conversationId: row.conversation_id,
      messageId: row.id,
      recipientIds: memberIds.filter((id) => id !== sender.id),
      preview: previewOf(row.body),
    });
    return message;
  };

  const notifyUpdated = (conversationId: string, memberIds: Iterable<string>): void => {
    const payload: ConversationUpdatedPayload = { conversationId };
    realtime.publishMany(memberIds, { type: MESSAGING_REALTIME.conversationUpdated, data: payload });
  };

  // --- conversations -----------------------------------------------------------------------------------------

  app.get('/api/messaging/conversations', requireAuth, (c) => {
    const me = authUser(c);
    const query = parseQuery(c, MessagingPageQuerySchema);
    const after = decodeCursor(query.cursor, z.object({ at: z.string(), id: z.string() }));
    const rows = db.all<MembershipRow>(
      `SELECT ${MEMBERSHIP_COLUMNS}
         FROM messaging_participants p JOIN messaging_conversations c ON c.id = p.conversation_id
        WHERE p.user_id = :me AND p.left_at IS NULL
          AND (:at IS NULL OR c.last_message_at < :at OR (c.last_message_at = :at AND c.id < :id))
        ORDER BY c.last_message_at DESC, c.id DESC LIMIT :limit`,
      { me: me.id, at: after?.at ?? null, id: after?.id ?? null, limit: query.limit + 1 },
    );
    const page = toPage(rows, query.limit, (last) => ({ at: last.last_message_at, id: last.id }));
    const body: Page<Conversation> = { items: page.items.map((row) => toConversation(row, me)), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.post('/api/messaging/conversations', requireAuth, async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, StartConversationSchema);

    const handles = [...new Set(input.handles)].filter((handle) => handle !== me.handle);
    if (handles.length === 0) throw fieldError('handles', 'You cannot start a conversation with yourself');

    const recipients: User[] = [];
    for (const handle of handles) {
      const user = users.getByHandle(handle);
      if (!user || user.status !== 'active') throw fieldError('handles', `@${handle} is not a member`);
      if (hasBlocked(db, me.id, user.id)) throw AppError.forbidden(`You have blocked @${handle}. Unblock them to send a message.`);
      // Do not reveal who blocked whom: the wording is the same as for any other refusal.
      if (hasBlocked(db, user.id, me.id)) throw AppError.forbidden(`You cannot message @${handle}.`);
      recipients.push(user);
    }
    if (recipients.length + 1 > GROUP_MAX_MEMBERS) throw fieldError('handles', `A group can have up to ${GROUP_MAX_MEMBERS} members`);

    const direct = recipients.length === 1 ? recipients[0] : undefined;
    const existingId = direct ? directConversationId(me.id, direct.id) : null;

    // Continuing a conversation that already exists is a reply, which every member may send.
    if (existingId === null) {
      if (!tierAtLeast(me.tier, START_CONVERSATION_TIER) && !roleAtLeast(me.role, 'moderator')) {
        throw AppError.upgradeRequired(
          START_CONVERSATION_TIER,
          'Starting a new conversation is part of Pro. You can always reply to members who message you.',
        );
      }
      const decision = startLimiter.take(me.id);
      if (!decision.allowed) throw rateLimited(decision, 'You have started a lot of conversations. Please try again later.');
    }
    takeSend(me.id);

    const { conversationId, row } = db.transaction(() => {
      let conversationId = existingId;
      if (conversationId === null) {
        conversationId = newId();
        const now = nowIso();
        db.run(
          `INSERT INTO messaging_conversations (id, kind, title, direct_key, created_by, created_at, last_message_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          conversationId,
          direct ? 'direct' : 'group',
          direct ? '' : (input.title ?? ''),
          direct ? directKey(me.id, direct.id) : null,
          me.id,
          now,
          now,
        );
        for (const member of [me, ...recipients]) {
          db.run('INSERT INTO messaging_participants (conversation_id, user_id, joined_at) VALUES (?, ?, ?)', conversationId, member.id, now);
        }
      }
      return { conversationId, row: insertMessage(conversationId, me.id, input.body) };
    });

    const message = announce(row, me);
    const body: StartConversationResult = { conversation: conversationFor(conversationId, me), message, created: existingId === null };
    return ok(c, body, existingId === null ? 201 : 200);
  });

  app.get('/api/messaging/conversations/:id', requireAuth, (c) => {
    const me = authUser(c);
    return ok(c, toConversation(requireMembership(c, me), me));
  });

  app.patch('/api/messaging/conversations/:id', requireAuth, async (c) => {
    const me = authUser(c);
    const row = requireMembership(c, me);
    const input = await parseBody(c, UpdateConversationSchema);

    const renamed = input.title !== undefined && input.title !== row.title;
    if (renamed && row.kind !== 'group') throw fieldError('title', 'Only group conversations can be renamed');

    if (renamed) db.run('UPDATE messaging_conversations SET title = ? WHERE id = ?', input.title, row.id);
    if (input.muted !== undefined) {
      db.run('UPDATE messaging_participants SET muted = ? WHERE conversation_id = ? AND user_id = ?', input.muted, row.id, me.id);
    }

    if (renamed) notifyUpdated(row.id, activeParticipantIds(row.id));
    else if (input.muted !== undefined) notifyUpdated(row.id, [me.id]);
    return ok(c, conversationFor(row.id, me));
  });

  app.post('/api/messaging/conversations/:id/leave', requireAuth, (c) => {
    const me = authUser(c);
    const row = requireMembership(c, me);
    if (row.kind !== 'group') throw AppError.badRequest('You can only leave group conversations');

    const before = activeParticipantIds(row.id);
    db.run('UPDATE messaging_participants SET left_at = ? WHERE conversation_id = ? AND user_id = ?', nowIso(), row.id, me.id);
    notifyUpdated(row.id, before);
    return ok(c, {});
  });

  // --- messages ----------------------------------------------------------------------------------------------

  app.get('/api/messaging/conversations/:id/messages', requireAuth, (c) => {
    const me = authUser(c);
    const conversation = requireMembership(c, me);
    const query = parseQuery(c, MessagingPageQuerySchema);
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    // Newest first: the thread shows the latest page and loads older ones on demand.
    const rows = db.all<MessageRow>(
      `SELECT ${MESSAGE_COLUMNS} FROM messaging_messages
        WHERE conversation_id = ? AND (? IS NULL OR id < ?)
        ORDER BY id DESC LIMIT ?`,
      conversation.id,
      before,
      before,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const senders = users.getMany(page.items.map((row) => row.sender_id));
    const body: Page<Message> = { items: page.items.map((row) => toMessage(row, senders)), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.post('/api/messaging/conversations/:id/messages', requireAuth, async (c) => {
    const me = authUser(c);
    const conversation = requireMembership(c, me);
    const input = await parseBody(c, SendMessageSchema);

    if (conversation.kind === 'direct') {
      const otherId = activeParticipantIds(conversation.id).find((id) => id !== me.id);
      const other = otherId ? users.getById(otherId) : null;
      if (!other || other.status !== 'active') throw AppError.forbidden('This member is no longer available.');
      if (hasBlocked(db, me.id, other.id)) throw AppError.forbidden(`You have blocked @${other.handle}. Unblock them to send a message.`);
      if (hasBlocked(db, other.id, me.id)) throw AppError.forbidden('You cannot send messages in this conversation.');
    }
    takeSend(me.id);

    const row = db.transaction(() => insertMessage(conversation.id, me.id, input.body));
    return ok(c, announce(row, me), 201);
  });

  app.post('/api/messaging/conversations/:id/read', requireAuth, (c) => {
    const me = authUser(c);
    const conversation = requireMembership(c, me);
    const latest = conversation.last_message_id;
    if (latest !== null && (conversation.my_last_read === null || conversation.my_last_read < latest)) {
      db.run('UPDATE messaging_participants SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?', latest, conversation.id, me.id);
      const payload: MessageReadPayload = { conversationId: conversation.id, userId: me.id, lastReadMessageId: latest };
      realtime.publishMany(activeParticipantIds(conversation.id), { type: MESSAGING_REALTIME.messageRead, data: payload });
    }
    return ok(c, conversationFor(conversation.id, me));
  });

  app.delete('/api/messaging/messages/:id', requireAuth, (c) => {
    const me = authUser(c);
    // Scoped to the sender: someone else's message is "not found".
    const row = db.get<MessageRow>(
      `SELECT ${MESSAGE_COLUMNS} FROM messaging_messages WHERE id = ? AND sender_id = ? AND deleted_at IS NULL`,
      c.req.param('id'),
      me.id,
    );
    if (!row || !membership(row.conversation_id, me.id)) throw AppError.notFound('Message not found');

    // The text is erased, not just hidden; the row stays so the thread keeps its shape.
    db.run("UPDATE messaging_messages SET body = '', deleted_at = ? WHERE id = ?", nowIso(), row.id);
    const payload: MessageDeletedPayload = { conversationId: row.conversation_id, messageId: row.id };
    realtime.publishMany(activeParticipantIds(row.conversation_id), { type: MESSAGING_REALTIME.messageDeleted, data: payload });
    return ok(c, {});
  });

  // --- the recipient picker ----------------------------------------------------------------------------------

  const toSearchResult = (me: User, user: User): MemberSearchResult => ({
    member: toMember(user),
    conversationId: directConversationId(me.id, user.id),
    blockedByMe: hasBlocked(db, me.id, user.id),
  });

  app.get('/api/messaging/members', requireAuth, searchLimit, (c) => {
    const me = authUser(c);
    const query = parseQuery(c, MemberSearchQuerySchema);
    const term = query.q.replace(/^@+/, '').toLowerCase();

    // Members who blocked the viewer are left out; so is the viewer.
    const visible = `u.status = 'active' AND u.id <> :me
      AND NOT EXISTS (SELECT 1 FROM messaging_blocks b WHERE b.blocker_id = u.id AND b.blocked_id = :me)`;

    let ids: string[];
    if (term === '') {
      // Nothing typed yet: the people the viewer talked to most recently, then recently active members.
      const recent = db.all<{ id: string }>(
        `SELECT u.id FROM messaging_participants mine
           JOIN messaging_conversations c ON c.id = mine.conversation_id AND c.kind = 'direct'
           JOIN messaging_participants theirs ON theirs.conversation_id = c.id AND theirs.user_id <> mine.user_id
           JOIN users u ON u.id = theirs.user_id
          WHERE mine.user_id = :me AND ${visible}
          ORDER BY c.last_message_at DESC LIMIT :limit`,
        { me: me.id, limit: query.limit },
      );
      const active = db.all<{ id: string }>(
        `SELECT u.id FROM users u WHERE ${visible} ORDER BY u.last_seen_at IS NULL, u.last_seen_at DESC, u.id DESC LIMIT :limit`,
        { me: me.id, limit: query.limit * 2 },
      );
      ids = [...new Set([...recent, ...active].map((row) => row.id))].slice(0, query.limit);
    } else {
      const pattern = escapeLike(term);
      ids = db
        .all<{ id: string }>(
          `SELECT u.id FROM users u
            WHERE ${visible} AND (u.handle LIKE :prefix ESCAPE '\\' OR u.name LIKE :contains ESCAPE '\\')
            ORDER BY (u.handle = :exact) DESC, (u.handle LIKE :prefix ESCAPE '\\') DESC, (u.name LIKE :prefix ESCAPE '\\') DESC,
                     u.name COLLATE NOCASE, u.id
            LIMIT :limit`,
          { me: me.id, exact: term, prefix: `${pattern}%`, contains: `%${pattern}%`, limit: query.limit },
        )
        .map((row) => row.id);
    }

    const found = users.getMany(ids);
    const results: MemberSearchResult[] = ids.flatMap((id) => {
      const user = found.get(id);
      return user ? [toSearchResult(me, user)] : [];
    });
    return ok(c, results);
  });

  /** One member by handle: what /messages?to=<handle> needs to decide where to go. */
  app.get('/api/messaging/members/:handle', requireAuth, searchLimit, (c) => {
    const me = authUser(c);
    const user = users.getByHandle(c.req.param('handle'));
    if (!user || user.status !== 'active' || user.id === me.id || hasBlocked(db, user.id, me.id)) throw AppError.notFound('Member not found');
    return ok(c, toSearchResult(me, user));
  });

  // --- blocking ----------------------------------------------------------------------------------------------

  app.get('/api/messaging/blocks', requireAuth, (c) => {
    const me = authUser(c);
    const rows = db.all<{ blocked_id: string; created_at: string }>(
      'SELECT blocked_id, created_at FROM messaging_blocks WHERE blocker_id = ? ORDER BY created_at DESC, blocked_id',
      me.id,
    );
    const people = users.getMany(rows.map((row) => row.blocked_id));
    const blocked: BlockedMember[] = rows.flatMap((row) => {
      const user = people.get(row.blocked_id);
      return user ? [{ member: toMember(user), blockedAt: row.created_at }] : [];
    });
    return ok(c, blocked);
  });

  app.post('/api/messaging/blocks', requireAuth, blockLimit, async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, BlockMemberSchema);
    const target = users.getByHandle(input.handle);
    if (!target) throw AppError.notFound('Member not found');
    if (target.id === me.id) throw fieldError('handle', 'You cannot block yourself');
    // The team must always be able to reach a member (billing problems, moderation).
    if (roleAtLeast(target.role, 'moderator')) throw AppError.forbidden('Members of the team cannot be blocked.');

    const blockedAt = nowIso();
    db.run('INSERT OR IGNORE INTO messaging_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)', me.id, target.id, blockedAt);
    const stored = db.get<{ created_at: string }>('SELECT created_at FROM messaging_blocks WHERE blocker_id = ? AND blocked_id = ?', me.id, target.id);

    const conversationId = directConversationId(me.id, target.id);
    if (conversationId) notifyUpdated(conversationId, [me.id, target.id]);
    const body: BlockedMember = { member: toMember(target), blockedAt: stored?.created_at ?? blockedAt };
    return ok(c, body, 201);
  });

  app.delete('/api/messaging/blocks/:userId', requireAuth, (c) => {
    const me = authUser(c);
    const targetId = c.req.param('userId');
    const removed = db.run('DELETE FROM messaging_blocks WHERE blocker_id = ? AND blocked_id = ?', me.id, targetId);
    if (removed.changes === 0) throw AppError.notFound('That member is not blocked');
    const conversationId = directConversationId(me.id, targetId);
    if (conversationId) notifyUpdated(conversationId, [me.id, targetId]);
    return ok(c, {});
  });
}

/** Conversations with unread messages for one member; muted conversations do not count. */
export function unreadConversationCount(ctx: Ctx, userId: string): number {
  return countOf(
    ctx.db,
    `SELECT COUNT(*) AS n FROM messaging_participants p
      WHERE p.user_id = ? AND p.left_at IS NULL AND p.muted = 0
        AND EXISTS (
          SELECT 1 FROM messaging_messages m
           WHERE m.conversation_id = p.conversation_id AND m.sender_id <> p.user_id AND m.deleted_at IS NULL
             AND (p.last_read_message_id IS NULL OR m.id > p.last_read_message_id))`,
    userId,
  );
}
