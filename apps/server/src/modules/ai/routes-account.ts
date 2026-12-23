import type { Page } from '@guild/shared';
import {
  type AiUsageDay,
  type AiUsageSummary,
  type CreditLedgerEntry,
  type CreditLedgerKind,
  type GrantCreditsResult,
  GrantCreditsSchema,
  SaveAiKeySchema,
  SetModelSchema,
  SetOwnModelSchema,
  UsageQuerySchema,
  aiModel,
} from '@guild/shared/ai';
import { z } from 'zod';
import { type App, type Ctx, type User, AppError, PageQuerySchema, authUser, decodeCursor, ok, parseBody, parseQuery, requireAuth, requireRole, toPage } from '../../core/index.ts';
import type { AiService } from './service.ts';

interface LedgerRow {
  id: string;
  kind: CreditLedgerKind;
  delta: number;
  balance_after: number;
  note: string;
  created_at: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Status, the member's own key, the credit ledger, usage, and the admin's platform connection. */
export function registerAccountRoutes(app: App, ctx: Ctx, service: AiService): void {
  const { db, users } = ctx;

  // Saving and testing keys makes live API calls with a key the caller supplies: keep it slow to abuse.
  const keyLimit = ctx.rateLimit({ name: 'ai.key', limit: 8, windowMs: 10 * 60_000, message: 'Too many key checks. Wait a few minutes and try again.' });
  const adminKeyLimit = ctx.rateLimit({ name: 'ai.admin.key', limit: 12, windowMs: 10 * 60_000, message: 'Too many key checks. Wait a few minutes and try again.' });

  app.get('/api/ai/status', requireAuth, (c) => ok(c, service.statusOf(service.withCurrentCredits(authUser(c).id))));

  // --- a member's own key ----------------------------------------------------------------------------------

  app.put('/api/ai/key', requireAuth, keyLimit, async (c) => {
    const me = authUser(c);
    const { apiKey } = await parseBody(c, SaveAiKeySchema);
    await service.saveOwnKey(me, apiKey);
    return ok(c, service.statusOf(service.withCurrentCredits(me.id)));
  });

  app.post('/api/ai/key/test', requireAuth, keyLimit, async (c) => ok(c, await service.testOwnKey(authUser(c))));

  app.put('/api/ai/key/model', requireAuth, async (c) => {
    const me = authUser(c);
    const { model } = await parseBody(c, SetOwnModelSchema);
    service.setOwnModel(me.id, model);
    return ok(c, service.statusOf(service.withCurrentCredits(me.id)));
  });

  app.delete('/api/ai/key', requireAuth, (c) => {
    const me = authUser(c);
    service.removeOwnKey(me.id);
    return ok(c, service.statusOf(service.withCurrentCredits(me.id)));
  });

  // --- credits and usage -----------------------------------------------------------------------------------

  app.get('/api/ai/credits/ledger', requireAuth, (c) => {
    const me = service.withCurrentCredits(authUser(c).id);
    const query = parseQuery(c, PageQuerySchema);
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    const rows = db.all<LedgerRow>(
      `SELECT id, kind, delta, balance_after, note, created_at FROM ai_credit_ledger
        WHERE user_id = ? AND (? IS NULL OR id < ?)
        ORDER BY id DESC LIMIT ?`,
      me.id,
      before,
      before,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const body: Page<CreditLedgerEntry> = {
      items: page.items.map((row) => ({ id: row.id, kind: row.kind, delta: row.delta, balanceAfter: row.balance_after, note: row.note, createdAt: row.created_at })),
      nextCursor: page.nextCursor,
    };
    return ok(c, body);
  });

  app.get('/api/ai/usage', requireAuth, (c) => {
    const me = authUser(c);
    const { days } = parseQuery(c, UsageQuerySchema);
    const today = new Date();
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - (days - 1) * DAY_MS);
    const since = first.toISOString();

    const perDay = db.all<{ date: string; requests: number; credits: number; input: number; output: number }>(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS requests, SUM(credits) AS credits,
              SUM(input_tokens + cache_read_tokens + cache_write_tokens) AS input, SUM(output_tokens) AS output
         FROM ai_usage WHERE user_id = ? AND created_at >= ? GROUP BY date`,
      me.id,
      since,
    );
    const byDate = new Map(perDay.map((row) => [row.date, row]));
    const series: AiUsageDay[] = [];
    for (let i = 0; i < days; i++) {
      const date = new Date(first.getTime() + i * DAY_MS).toISOString().slice(0, 10);
      const row = byDate.get(date);
      series.push({ date, requests: row?.requests ?? 0, credits: row?.credits ?? 0, inputTokens: row?.input ?? 0, outputTokens: row?.output ?? 0 });
    }

    const byFeature = db.all<{ feature: string; requests: number; credits: number }>(
      'SELECT feature, COUNT(*) AS requests, SUM(credits) AS credits FROM ai_usage WHERE user_id = ? AND created_at >= ? GROUP BY feature ORDER BY requests DESC',
      me.id,
      since,
    );
    const ownKeyRequests = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id = ? AND created_at >= ? AND connection = 'own'", me.id, since)?.n ?? 0;

    const body: AiUsageSummary = {
      days: series,
      totals: {
        requests: series.reduce((sum, day) => sum + day.requests, 0),
        credits: series.reduce((sum, day) => sum + day.credits, 0),
        inputTokens: series.reduce((sum, day) => sum + day.inputTokens, 0),
        outputTokens: series.reduce((sum, day) => sum + day.outputTokens, 0),
        ownKeyRequests,
      },
      byFeature,
    };
    return ok(c, body);
  });

  // --- admin: the platform connection ----------------------------------------------------------------------

  app.get('/api/ai/admin/connection', requireRole('admin'), (c) => ok(c, service.adminConnection()));

  /** Staff actions on the connection and on credits belong in the audit log. The summary never contains a key. */
  const audit = (actor: User, action: string, summary: string, target: { type: string; id: string } | null = null): void => {
    ctx.bus.emit('admin.action', { actorId: actor.id, action: `ai.${action}`, targetType: target?.type ?? null, targetId: target?.id ?? null, summary });
  };
  const who = (user: User): string => `${user.name} (@${user.handle})`;

  app.put('/api/ai/admin/connection', requireRole('admin'), adminKeyLimit, async (c) => {
    const me = authUser(c);
    const { apiKey } = await parseBody(c, SaveAiKeySchema);
    await service.savePlatformKey(apiKey);
    service.log.info('platform AI key saved', { by: me.id });
    audit(me, 'platform_key_saved', `${who(me)} saved a new API key for the community AI connection`);
    return ok(c, service.adminConnection());
  });

  app.post('/api/ai/admin/connection/test', requireRole('admin'), adminKeyLimit, async (c) => ok(c, await service.testPlatformKey()));

  app.delete('/api/ai/admin/connection', requireRole('admin'), (c) => {
    const me = authUser(c);
    if (service.removePlatformKey()) {
      service.log.info('platform AI key removed', { by: me.id });
      const after = service.adminConnection();
      audit(me, 'platform_key_removed', `${who(me)} removed the saved API key of the community AI connection${after.connected ? '; the key from the server environment is in use again' : '; no key is connected now'}`);
    }
    return ok(c, service.adminConnection());
  });

  app.put('/api/ai/admin/model', requireRole('admin'), async (c) => {
    const me = authUser(c);
    const { model } = await parseBody(c, SetModelSchema);
    const before = service.setPlatformModel(model);
    if (before !== model) {
      service.log.info('platform AI model changed', { from: before, to: model, by: me.id });
      audit(me, 'model_changed', `${who(me)} changed the community AI model from ${aiModel(before).name} to ${aiModel(model).name}`);
    }
    return ok(c, service.adminConnection());
  });

  app.post('/api/ai/admin/credits', requireRole('admin'), async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, GrantCreditsSchema);
    const lookup = input.member.replace(/^@/, '');
    const member = lookup.includes('@') ? users.getByEmail(lookup) : users.getByHandle(lookup);
    if (!member) {
      const message = 'No member has that handle or email address';
      throw new AppError('not_found', message, { field: 'member', fields: { member: message } });
    }
    const balance = service.grant(member, input.amount, input.note);
    service.log.info('AI credits granted', { to: member.id, amount: input.amount, by: me.id });
    audit(
      me,
      'credits_granted',
      `${who(me)} granted ${input.amount.toLocaleString('en-US')} AI credits to ${who(member)}${input.note ? ` (${input.note})` : ''}; the balance is now ${balance.toLocaleString('en-US')}`,
      { type: 'user', id: member.id },
    );
    const body: GrantCreditsResult = { handle: member.handle, name: member.name, granted: input.amount, balance };
    return ok(c, body);
  });
}
