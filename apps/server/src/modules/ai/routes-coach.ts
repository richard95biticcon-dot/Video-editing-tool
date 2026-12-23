import { type Page, canAccessLesson, requiredTierForLesson } from '@guild/shared';
import {
  type AiErrorDetails,
  type CoachConversation,
  type CoachConversationDetail,
  type CoachDoneEvent,
  type CoachMessage,
  type CoachMessageStatus,
  type CoachStartEvent,
  CoachChatSchema,
  ConversationListQuerySchema,
  RenameConversationSchema,
} from '@guild/shared/ai';
import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { type App, type Ctx, type LoadedLesson, AppError, authUser, decodeCursor, newId, nowIso, ok, parseBody, parseQuery, requireAuth, toPage } from '../../core/index.ts';
import { runModel } from './anthropic.ts';
import { buildSystem, estimateTokens } from './prompts.ts';
import type { AiService } from './service.ts';
import { sseResponse } from './stream.ts';

/** Room for a thorough answer; thinking counts towards it. The member's balance can lower it. */
const COACH_MAX_TOKENS = 16_000;
/** Below this there is no room to think and answer, so the request is refused before it costs anything. */
const COACH_MIN_TOKENS = 1_200;
/** How much of a long conversation is replayed. The window moves in steps so the cached prefix stays stable. */
const HISTORY_WINDOW = 40;
const HISTORY_STEP = 10;

interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  lesson_id: string | null;
  demo: number;
  created_at: string;
  updated_at: string;
  message_count: number;
  preview: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  status: CoachMessageStatus;
  credits: number;
  created_at: string;
}

const CONVERSATION_COLUMNS = `c.id, c.user_id, c.title, c.lesson_id, c.demo, c.created_at, c.updated_at,
  (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count,
  (SELECT m.content FROM ai_messages m WHERE m.conversation_id = c.id AND m.content <> '' ORDER BY m.id DESC LIMIT 1) AS preview`;

const toMessage = (row: MessageRow): CoachMessage => ({
  id: row.id,
  role: row.role,
  content: row.content,
  status: row.status,
  credits: row.credits,
  createdAt: row.created_at,
});

/** A plain-text excerpt of Markdown, for list rows. */
function excerpt(markdown: string, max = 140): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length <= max ? plain : `${plain.slice(0, max - 1).trimEnd()}…`;
}

function titleFrom(message: string): string {
  const line = excerpt(message, 400);
  if (line.length <= 60) return line || 'New conversation';
  const cut = line.slice(0, 60);
  const space = cut.lastIndexOf(' ');
  return `${(space > 30 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * The stored turns as API messages. Turns that produced nothing usable (a refusal, or a reply stopped before
 * any text) are left out together with the member message that led to them, so they cannot derail later turns.
 */
export function toApiMessages(rows: ReadonlyArray<Pick<MessageRow, 'role' | 'content' | 'status'>>): Anthropic.Beta.BetaMessageParam[] {
  const usable: Pick<MessageRow, 'role' | 'content'>[] = [];
  for (const row of rows) {
    if (row.role === 'assistant' && (row.status === 'refused' || row.content.trim() === '')) {
      if (usable.at(-1)?.role === 'user') usable.pop();
      continue;
    }
    usable.push(row);
  }
  let start = 0;
  if (usable.length > HISTORY_WINDOW) start = Math.ceil((usable.length - HISTORY_WINDOW) / HISTORY_STEP) * HISTORY_STEP;
  while (start < usable.length && usable[start]?.role !== 'user') start += 1;
  return usable.slice(start).map((row) => ({ role: row.role, content: row.content }));
}

export function registerCoachRoutes(app: App, ctx: Ctx, service: AiService, options: { keepAliveMs: number }): void {
  const { db, content } = ctx;
  /** Conversations with a reply in flight: a second message has to wait for the first reply. */
  const replying = new Set<string>();

  const chatLimit = ctx.rateLimit({ name: 'ai.chat', limit: 20, windowMs: 60_000, message: 'You are sending messages very quickly. Give the coach a moment.' });

  const toConversation = (row: ConversationRow): CoachConversation => ({
    id: row.id,
    title: row.title,
    lessonId: row.lesson_id,
    // The library can change between requests, so the lesson is looked up every time.
    lessonTitle: row.lesson_id ? (content.getLesson(row.lesson_id)?.title ?? null) : null,
    messageCount: row.message_count,
    preview: excerpt(row.preview ?? ''),
    demo: row.demo === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

  /** Someone else's conversation is "not found", never "forbidden". */
  const ownConversation = (id: string, userId: string): ConversationRow => {
    const row = db.get<ConversationRow>(`SELECT ${CONVERSATION_COLUMNS} FROM ai_conversations c WHERE c.id = ? AND c.user_id = ?`, id, userId);
    if (!row) throw AppError.notFound('Conversation not found');
    return row;
  };

  const messagesOf = (conversationId: string): MessageRow[] =>
    db.all<MessageRow>('SELECT id, conversation_id, role, content, status, credits, created_at FROM ai_messages WHERE conversation_id = ? ORDER BY id', conversationId);

  const insertMessage = (row: MessageRow): void => {
    db.run(
      'INSERT INTO ai_messages (id, conversation_id, role, content, status, credits, created_at) VALUES (:id, :conversation_id, :role, :content, :status, :credits, :created_at)',
      { ...row },
    );
  };

  // --- conversations ---------------------------------------------------------------------------------------

  app.get('/api/ai/conversations', requireAuth, (c) => {
    const me = authUser(c);
    const query = parseQuery(c, ConversationListQuerySchema);
    const before = decodeCursor(query.cursor, z.object({ updatedAt: z.string(), id: z.string() }));
    const rows = db.all<ConversationRow>(
      `SELECT ${CONVERSATION_COLUMNS} FROM ai_conversations c
        WHERE c.user_id = :user
          AND (:lesson IS NULL OR c.lesson_id = :lesson)
          AND (:updated IS NULL OR c.updated_at < :updated OR (c.updated_at = :updated AND c.id < :id))
        ORDER BY c.updated_at DESC, c.id DESC LIMIT :limit`,
      { user: me.id, lesson: query.lessonId ?? null, updated: before?.updatedAt ?? null, id: before?.id ?? null, limit: query.limit + 1 },
    );
    const page = toPage(rows, query.limit, (last) => ({ updatedAt: last.updated_at, id: last.id }));
    const body: Page<CoachConversation> = { items: page.items.map(toConversation), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.get('/api/ai/conversations/:id', requireAuth, (c) => {
    const row = ownConversation(c.req.param('id'), authUser(c).id);
    const body: CoachConversationDetail = { conversation: toConversation(row), messages: messagesOf(row.id).map(toMessage) };
    return ok(c, body);
  });

  app.patch('/api/ai/conversations/:id', requireAuth, async (c) => {
    const me = authUser(c);
    const { title } = await parseBody(c, RenameConversationSchema);
    const changed = db.run('UPDATE ai_conversations SET title = ? WHERE id = ? AND user_id = ?', title, c.req.param('id'), me.id);
    if (changed.changes === 0) throw AppError.notFound('Conversation not found');
    return ok(c, toConversation(ownConversation(c.req.param('id'), me.id)));
  });

  app.delete('/api/ai/conversations/:id', requireAuth, (c) => {
    const id = c.req.param('id');
    if (replying.has(id)) throw AppError.conflict('The coach is still replying in this conversation. Stop the reply first.');
    const removed = db.run('DELETE FROM ai_conversations WHERE id = ? AND user_id = ?', id, authUser(c).id);
    if (removed.changes === 0) throw AppError.notFound('Conversation not found');
    return ok(c, {});
  });

  // --- chat ------------------------------------------------------------------------------------------------

  app.post('/api/ai/chat', requireAuth, chatLimit, async (c) => {
    const input = await parseBody(c, CoachChatSchema);
    const me = service.withCurrentCredits(authUser(c).id);
    const connection = service.resolveConnection(me);

    const existing = input.conversationId ? ownConversation(input.conversationId, me.id) : null;
    const lessonId = existing ? existing.lesson_id : (input.lessonId ?? null);
    let lesson: LoadedLesson | undefined;
    if (lessonId) {
      lesson = content.getLesson(lessonId);
      // A new conversation needs its lesson; an old one carries on without it if the lesson left the library.
      if (!lesson && !existing) throw AppError.notFound('Lesson not found');
      if (lesson && !canAccessLesson(me.tier, lesson)) throw AppError.upgradeRequired(requiredTierForLesson(lesson));
    }
    if (existing && replying.has(existing.id)) throw AppError.conflict('The coach is still replying. Wait for it to finish, or stop it first.');

    const history = existing ? messagesOf(existing.id) : [];
    const system = buildSystem({ role: 'coach', lesson: lesson ? { lesson, track: content.getTrack(lesson.track) } : null, member: me });
    const messages = toApiMessages([...history, { role: 'user', content: input.message, status: 'complete' }]);
    // Marks the end of the conversation so far: the next turn reads everything up to here from the cache.
    const last = messages.at(-1);
    if (last) last.content = [{ type: 'text', text: input.message, cache_control: { type: 'ephemeral' } }];

    const promptTokens =
      estimateTokens(system.map((block) => block.text).join('')) +
      messages.reduce((sum, message) => sum + estimateTokens(typeof message.content === 'string' ? message.content : input.message), 0);
    // The last thing that can refuse the request. From here on the credits for the reply are held, and every
    // path below ends by settling the hold or giving it back.
    const budget = service.reserve(me, connection, promptTokens, COACH_MAX_TOKENS, COACH_MIN_TOKENS);

    const now = nowIso();
    const conversationId = existing?.id ?? newId();
    const userMessage: MessageRow = { id: newId(), conversation_id: conversationId, role: 'user', content: input.message, status: 'complete', credits: 0, created_at: now };
    const assistantMessageId = newId();
    try {
      db.transaction(() => {
        if (!existing) {
          db.run(
            'INSERT INTO ai_conversations (id, user_id, title, lesson_id, demo, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
            conversationId,
            me.id,
            titleFrom(input.message),
            lessonId,
            now,
            now,
          );
        } else {
          db.run('UPDATE ai_conversations SET updated_at = ? WHERE id = ?', now, conversationId);
        }
        insertMessage(userMessage);
      });
    } catch (error) {
      service.release(budget);
      throw error;
    }
    replying.add(conversationId);

    /** Nothing usable came back: take the turn out again so the member can simply retry. */
    const undoTurn = (): void => {
      if (existing) db.run('DELETE FROM ai_messages WHERE id = ?', userMessage.id);
      else db.run('DELETE FROM ai_conversations WHERE id = ?', conversationId);
    };

    const feature = lessonId ? 'lesson_coach' : 'coach';
    return sseResponse(c, { keepAliveMs: options.keepAliveMs, log: service.log, what: 'The coach stream' }, async (channel) => {
      const upstream = new AbortController();
      // The member closed the page or pressed stop: cancel the request to the model as well.
      channel.onAbort(() => upstream.abort());

      try {
        const start: CoachStartEvent = {
          conversation: toConversation(ownConversation(conversationId, me.id)),
          userMessage: toMessage(userMessage),
          assistantMessageId,
          created: !existing,
          connection: connection.kind,
          model: connection.model,
        };
        await channel.send('start', start);

        const started = performance.now();
        let result;
        try {
          result = await runModel({
            client: connection.client,
            model: connection.model,
            maxTokens: budget.maxTokens,
            effort: 'medium',
            system,
            messages,
            signal: upstream.signal,
            connection: connection.kind,
            onText: (text) => channel.send('delta', { text }),
          });
        } catch (error) {
          undoTurn();
          service.noteFailure(me, connection, error);
          if (!(error instanceof AppError)) throw error;
          await channel.send('error', { code: error.code, message: error.message, details: error.details });
          return;
        }

        // The API billed these tokens whatever the reply turns out to be worth.
        const settlement = service.settle({
          user: me,
          feature,
          label: lessonId ? 'Lesson coach reply' : 'Coach reply',
          connection,
          budget,
          result,
          durationMs: performance.now() - started,
        });

        // stop_reason decides what the text is worth, before anything is stored or shown as an answer.
        let status: CoachMessageStatus = 'complete';
        let text = result.text;
        if (result.cancelled) status = 'stopped';
        else if (result.stopReason === 'refusal') {
          // A declined reply can stop mid-sentence: whatever was streamed is discarded, not kept as an answer.
          status = 'refused';
          text = '';
        } else if (result.stopReason === 'max_tokens' || result.stopReason === 'model_context_window_exceeded') status = 'truncated';
        else if (text.trim() === '') {
          // The model thought and wrote nothing. The turn is taken out again, and because the attempt was
          // billed all the same, the member is told what it cost instead of finding a charge with no reply.
          undoTurn();
          const details: AiErrorDetails = { reason: 'provider', connection: connection.kind, charged: settlement.charged, balance: settlement.balance };
          const cost = settlement.charged > 0 ? ` The attempt used ${settlement.charged} AI ${settlement.charged === 1 ? 'credit' : 'credits'}.` : '';
          await channel.send('error', { code: 'ai_error', message: `The coach came back with an empty reply.${cost} Please try again.`, details });
          return;
        }

        const finishedAt = nowIso();
        const reply: MessageRow = { id: assistantMessageId, conversation_id: conversationId, role: 'assistant', content: text, status, credits: settlement.charged, created_at: finishedAt };
        db.transaction(() => {
          insertMessage(reply);
          db.run('UPDATE ai_conversations SET updated_at = ? WHERE id = ?', finishedAt, conversationId);
        });
        if (result.cancelled) return;

        const done: CoachDoneEvent = {
          conversation: toConversation(ownConversation(conversationId, me.id)),
          message: toMessage(reply),
          stopReason: result.stopReason,
          truncatedBy: status === 'truncated' ? (budget.capped ? 'credits' : 'length') : null,
          usage: result.usage,
          credits: { charged: settlement.charged, balance: settlement.balance },
          connection: connection.kind,
          model: result.model,
        };
        await channel.send('done', done);
      } finally {
        // Whatever happened, a hold that was not settled goes back to the member.
        service.release(budget);
        replying.delete(conversationId);
      }
    });
  });
}
