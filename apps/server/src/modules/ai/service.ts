import { type DomainEvents, type Tier, planFor, tierAtLeast } from '@guild/shared';
import {
  type AiAdminConnection,
  type AiConnectionKind,
  type AiErrorDetails,
  type AiKeyTestResult,
  type AiModelId,
  type AiStatus,
  type AiTokenUsage,
  type CreditLedgerKind,
  AI_TOOLS_TIER,
  AiModelIdSchema,
  DEFAULT_AI_MODEL,
  affordableOutputTokens,
  aiModel,
  creditsForCost,
  isAiModelId,
  worstCaseNanoUsd,
} from '@guild/shared/ai';
import { z } from 'zod';
import { type Ctx, type User, AppError, newId, nowIso } from '../../core/index.ts';
import { type AiClient, type AiClientFactory, type ModelResult, runModel } from './anthropic.ts';

/** A cheap model for checking that a key works before it is saved. */
const KEY_CHECK_MODEL: AiModelId = 'claude-haiku-5-5';

export interface OwnKeyRow {
  user_id: string;
  sealed_key: string;
  masked_key: string;
  status: 'active' | 'invalid';
  model: string | null;
  created_at: string;
  updated_at: string;
  last_used_at: string | null;
}

/** The credentials one request will use. */
export interface Connection {
  kind: AiConnectionKind;
  model: AiModelId;
  client: AiClient;
}

/** What one request may spend. On the platform connection it holds credits until `settle` or `release`. */
export interface Budget {
  maxTokens: number;
  /** true when the reply limit was lowered to fit the member's balance */
  capped: boolean;
  /** credits set aside for this request: the most it can cost at `maxTokens` (0 on a member's own key) */
  hold: number;
}

export interface Settlement {
  usageId: string;
  charged: number;
  balance: number;
}

const SavedKeySchema = z.object({ sealed: z.string().min(1), masked: z.string(), savedAt: z.string() }).nullable();

/** "2026-12" for any moment in December 2026 (UTC). */
export const periodOf = (date: Date): string => date.toISOString().slice(0, 7);

/** The first instant of the month after `date` (UTC): when the next monthly top-up is due. */
export const nextPeriodStart = (date: Date): string => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString();

const notConnected = (): AppError =>
  new AppError(
    'ai_not_configured',
    'The AI coach is not set up yet. Connect your own API key in AI settings, or ask an admin to connect one for the community.',
    { reason: 'not_connected', connection: null } satisfies AiErrorDetails,
  );

const ownKeyRejected = (): AppError =>
  new AppError('ai_not_configured', 'Anthropic rejected your API key. Replace it or remove it in your AI settings.', {
    reason: 'invalid_key',
    connection: 'own',
  } satisfies AiErrorDetails);

export const isInvalidKeyError = (error: unknown): boolean =>
  error instanceof AppError && error.code === 'ai_not_configured' && (error.details as AiErrorDetails | undefined)?.reason === 'invalid_key';

/** Connections, credits and usage accounting: everything the coach and the tools share. */
export function createAiService(ctx: Ctx, clientFactory: AiClientFactory) {
  const { db, users, secrets, settings } = ctx;
  const log = ctx.log.child('ai');

  const savedKey = settings.define('ai.platformKey', SavedKeySchema, null);
  const modelSetting = settings.define('ai.model', AiModelIdSchema, DEFAULT_AI_MODEL);
  let warnedUnreadableKey = false;

  // --- platform connection ---------------------------------------------------------------------------------

  /** The platform key: one saved by an admin wins over ANTHROPIC_API_KEY. The key itself never leaves this module. */
  function platformKey(): { key: string; source: 'saved' | 'environment' } | null {
    const saved = savedKey.get();
    if (saved) {
      const key = secrets.tryDecrypt(saved.sealed);
      if (key) return { key, source: 'saved' };
      if (!warnedUnreadableKey) {
        warnedUnreadableKey = true;
        log.warn('The saved platform AI key cannot be decrypted (APP_SECRET changed?). Save the key again in AI settings.');
      }
    }
    const fromEnvironment = ctx.config.anthropicApiKey;
    return fromEnvironment ? { key: fromEnvironment, source: 'environment' } : null;
  }

  const platformModel = (): AiModelId => modelSetting.get();

  function adminConnection(): AiAdminConnection {
    const active = platformKey();
    const saved = savedKey.get();
    return {
      connected: active !== null,
      source: active?.source ?? null,
      maskedKey: active ? (active.source === 'saved' && saved ? saved.masked : secrets.mask(active.key)) : null,
      savedKey: saved ? { maskedKey: saved.masked, savedAt: saved.savedAt } : null,
      environmentKey: ctx.config.anthropicApiKey !== null,
      model: platformModel(),
      ownKeys: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ai_user_keys')?.n ?? 0,
    };
  }

  // --- a member's own key ----------------------------------------------------------------------------------

  const ownKeyRow = (userId: string): OwnKeyRow | undefined =>
    db.get<OwnKeyRow>('SELECT user_id, sealed_key, masked_key, status, model, created_at, updated_at, last_used_at FROM ai_user_keys WHERE user_id = ?', userId);

  const setOwnKeyStatus = (userId: string, status: OwnKeyRow['status']): void => {
    db.run('UPDATE ai_user_keys SET status = ?, updated_at = ? WHERE user_id = ? AND status <> ?', status, nowIso(), userId, status);
  };

  const hasToolsAccess = (tier: Tier, own: OwnKeyRow | undefined): boolean => tierAtLeast(tier, AI_TOOLS_TIER) || own?.status === 'active';

  /**
   * Which credentials the member's next request uses: their own key when they have one, otherwise the
   * platform connection. A rejected own key is never silently replaced by the platform connection, because
   * that would start spending credits the member did not expect to spend.
   */
  function resolveConnection(user: User): Connection {
    const own = ownKeyRow(user.id);
    if (own) {
      if (own.status === 'invalid') throw ownKeyRejected();
      const key = secrets.tryDecrypt(own.sealed_key);
      if (!key) {
        setOwnKeyStatus(user.id, 'invalid');
        throw ownKeyRejected();
      }
      return { kind: 'own', model: isAiModelId(own.model) ? own.model : platformModel(), client: clientFactory(key) };
    }
    const platform = platformKey();
    if (!platform) throw notConnected();
    return { kind: 'platform', model: platformModel(), client: clientFactory(platform.key) };
  }

  function statusOf(user: User): AiStatus {
    const own = ownKeyRow(user.id);
    const platformConnected = platformKey() !== null;
    return {
      connection: own ? 'own' : platformConnected ? 'platform' : null,
      platformConnected,
      model: own && isAiModelId(own.model) ? own.model : platformModel(),
      ownKey: own
        ? { maskedKey: own.masked_key, status: own.status, model: isAiModelId(own.model) ? own.model : null, savedAt: own.created_at, lastUsedAt: own.last_used_at }
        : null,
      credits: { balance: user.aiCredits, monthlyAllowance: planFor(user.tier).monthlyAiCredits, nextTopUpAt: nextPeriodStart(new Date()) },
      toolsAccess: hasToolsAccess(user.tier, own),
      tier: user.tier,
    };
  }

  /** One tiny request that proves a key works. Throws the mapped AppError when it does not. */
  async function probe(apiKey: string, model: AiModelId, connection: AiConnectionKind): Promise<number> {
    const started = performance.now();
    await runModel({
      client: clientFactory(apiKey),
      model,
      maxTokens: 256,
      effort: 'low',
      system: [{ type: 'text', text: 'This is a connection test. Reply with the single word OK.' }],
      messages: [{ role: 'user', content: 'Connection test.' }],
      connection,
    });
    return Math.round(performance.now() - started);
  }

  /** Checks a key before it is stored; a key that cannot be used becomes a field error on `apiKey`. */
  async function verifyNewKey(apiKey: string, connection: AiConnectionKind): Promise<void> {
    try {
      await probe(apiKey, KEY_CHECK_MODEL, connection);
    } catch (error) {
      if (!(error instanceof AppError) || error.code === 'rate_limited') throw error;
      const message = isInvalidKeyError(error)
        ? 'Anthropic rejected this key. Check that you copied all of it and that it has not been revoked.'
        : `The key could not be verified: ${error.message}`;
      throw AppError.badRequest(message, [{ path: ['apiKey'], message, code: 'custom' }]);
    }
  }

  async function testKey(apiKey: string, model: AiModelId, connection: AiConnectionKind): Promise<AiKeyTestResult & { invalidKey: boolean }> {
    try {
      const latencyMs = await probe(apiKey, model, connection);
      return { ok: true, message: `Connected. ${aiModel(model).name} answered in ${(latencyMs / 1000).toFixed(1)} s.`, model, latencyMs, invalidKey: false };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return { ok: false, message: error.message, model, latencyMs: 0, invalidKey: isInvalidKeyError(error) };
    }
  }

  async function saveOwnKey(user: User, apiKey: string): Promise<void> {
    await verifyNewKey(apiKey, 'own');
    const now = nowIso();
    db.run(
      `INSERT INTO ai_user_keys (user_id, sealed_key, masked_key, status, model, created_at, updated_at, last_used_at)
       VALUES (:user_id, :sealed, :masked, 'active', NULL, :now, :now, NULL)
       ON CONFLICT (user_id) DO UPDATE SET sealed_key = excluded.sealed_key, masked_key = excluded.masked_key, status = 'active',
                                           created_at = excluded.created_at, updated_at = excluded.updated_at, last_used_at = NULL`,
      { user_id: user.id, sealed: secrets.encrypt(apiKey), masked: secrets.mask(apiKey), now },
    );
    log.info('member connected their own AI key', { userId: user.id });
  }

  async function testOwnKey(user: User): Promise<AiKeyTestResult> {
    const own = ownKeyRow(user.id);
    if (!own) throw AppError.notFound('You have not connected an API key');
    const key = secrets.tryDecrypt(own.sealed_key);
    if (!key) {
      setOwnKeyStatus(user.id, 'invalid');
      return { ok: false, message: 'The stored key can no longer be read. Paste it again to reconnect.', model: platformModel(), latencyMs: 0 };
    }
    const { invalidKey, ...result } = await testKey(key, isAiModelId(own.model) ? own.model : platformModel(), 'own');
    if (result.ok) setOwnKeyStatus(user.id, 'active');
    else if (invalidKey) setOwnKeyStatus(user.id, 'invalid');
    return result;
  }

  function removeOwnKey(userId: string): void {
    db.run('DELETE FROM ai_user_keys WHERE user_id = ?', userId);
  }

  /** The account was closed: nothing that was the member's own stays behind. */
  function forgetMember(userId: string): void {
    db.transaction(() => {
      db.run('DELETE FROM ai_user_keys WHERE user_id = ?', userId);
      db.run('DELETE FROM ai_conversations WHERE user_id = ?', userId);
      db.run('DELETE FROM ai_tool_runs WHERE user_id = ?', userId);
    });
  }

  function setOwnModel(userId: string, model: AiModelId | null): void {
    const changed = db.run('UPDATE ai_user_keys SET model = ?, updated_at = ? WHERE user_id = ?', model, nowIso(), userId);
    if (changed.changes === 0) throw AppError.notFound('Connect your own API key first');
  }

  async function savePlatformKey(apiKey: string): Promise<void> {
    await verifyNewKey(apiKey, 'platform');
    savedKey.set({ sealed: secrets.encrypt(apiKey), masked: secrets.mask(apiKey), savedAt: nowIso() });
    warnedUnreadableKey = false;
  }

  async function testPlatformKey(): Promise<AiKeyTestResult> {
    const platform = platformKey();
    if (!platform) return { ok: false, message: 'No API key is connected yet.', model: platformModel(), latencyMs: 0 };
    const { invalidKey: _invalidKey, ...result } = await testKey(platform.key, platformModel(), 'platform');
    return result;
  }

  // --- credits ---------------------------------------------------------------------------------------------

  /** Writes one ledger line and returns its id. */
  function addLedger(userId: string, kind: CreditLedgerKind, delta: number, balanceAfter: number, note: string, usageId: string | null = null): string {
    const id = newId();
    db.run(
      'INSERT INTO ai_credit_ledger (id, user_id, kind, delta, balance_after, note, usage_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      userId,
      kind,
      delta,
      balanceAfter,
      note,
      usageId,
      nowIso(),
    );
    return id;
  }

  interface PeriodRow {
    period: string;
    /** the highest plan allowance this member was given in `period`; null on rows older than this column */
    granted: number | null;
  }

  const periodRow = (userId: string): PeriodRow | undefined => db.get<PeriodRow>('SELECT period, granted FROM ai_credit_periods WHERE user_id = ?', userId);

  const setPeriod = (userId: string, period: string, granted: number): void => {
    db.run(
      `INSERT INTO ai_credit_periods (user_id, period, granted, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET period = excluded.period, granted = excluded.granted, updated_at = excluded.updated_at`,
      userId,
      period,
      granted,
      nowIso(),
    );
  };

  /** Writes a balance only when it differs, so that nothing is announced that did not change. */
  const setBalance = (user: User, balance: number): number => (balance === user.aiCredits ? balance : users.setCredits(user.id, balance));

  /**
   * The monthly top-up: raises `base` (the member's balance) to the plan's allowance if it is below it, and
   * remembers that this allowance has been given for `period`. Run inside a transaction. Returns the ledger
   * line it wrote, if any.
   */
  function monthlyTopUp(user: User, base: number, period: string): string | null {
    const plan = planFor(user.tier);
    setPeriod(user.id, period, plan.monthlyAiCredits);
    const balance = setBalance(user, Math.max(base, plan.monthlyAiCredits));
    if (base >= plan.monthlyAiCredits) return null;
    return addLedger(user.id, 'monthly_topup', plan.monthlyAiCredits - base, balance, `Monthly top-up to ${plan.monthlyAiCredits.toLocaleString('en-US')} (${plan.name})`);
  }

  /**
   * The monthly top-up, applied lazily: the first time a member touches anything AI in a new calendar month
   * (UTC) their balance is raised to their plan's allowance. Unused credits above the allowance (an admin
   * grant) are kept. Returns the member with the balance that applies now.
   */
  function withCurrentCredits(userId: string, now: Date = new Date()): User {
    const user = users.getById(userId);
    if (!user) throw AppError.unauthorized();
    const period = periodOf(now);
    const row = periodRow(userId);
    if (!row) {
      // First contact: the member already holds the credits their plan gave them at sign-up.
      setPeriod(userId, period, planFor(user.tier).monthlyAiCredits);
      return user;
    }
    if (row.period >= period) return user;
    db.transaction(() => monthlyTopUp(user, user.aiCredits, period));
    return users.getById(userId) ?? user;
  }

  /** One plan change as it was applied: everything needed to apply it again from another starting balance. */
  interface PlanChange {
    from: Tier;
    period: string;
    /** the member's memory before the change */
    row: PeriodRow | undefined;
    /** the balance the change started from */
    base: number;
    /** the ledger line the change wrote, if it added credits */
    ledgerId: string | null;
  }

  /**
   * Plan changes applied in the code that is running right now, per member. An entry lives only until that
   * code has finished (it is dropped in a microtask), which is exactly as long as the module that changed the
   * plan needs to announce a balance write of its own (see `recordOutsideChange`).
   */
  const planChanges = new Map<string, PlanChange>();

  /**
   * What a plan change is worth, written as absolute values from `change.row` and `change.base`, so applying
   * it again from a corrected balance simply replaces the first result. Run inside a transaction.
   *
   * Within a month a member is given each plan allowance at most once: moving up adds only the part of the
   * new allowance that the month has not given them yet, and moving down adds nothing. So going back and
   * forth between plans cannot add credits twice, however often it is done.
   */
  function applyPlanChange(user: User, change: PlanChange): string | null {
    const plan = planFor(user.tier);
    // The month's top-up has not happened yet: it is due now, at the allowance of the plan they are on.
    if (change.row && change.row.period < change.period) return monthlyTopUp(user, change.base, change.period);
    // Without a memory, the plan held until now stands in for it: its allowance is what the member was given.
    const granted = change.row?.granted ?? planFor(change.from).monthlyAiCredits;
    const due = Math.max(0, plan.monthlyAiCredits - granted);
    setPeriod(user.id, change.period, Math.max(granted, plan.monthlyAiCredits));
    const balance = setBalance(user, change.base + due);
    if (due === 0) return null;
    return addLedger(user.id, 'plan_change', due, balance, `Plan changed to ${plan.name}: ${due.toLocaleString('en-US')} credits added`);
  }

  /** A plan change, applied by this module alone and at once. `from` is the plan the member held before. */
  function onTierChanged(userId: string, from: Tier, now: Date = new Date()): void {
    const user = users.getById(userId);
    if (!user) return;
    const change: PlanChange = { from, period: periodOf(now), row: periodRow(userId), base: user.aiCredits, ledgerId: null };
    change.ledgerId = db.transaction(() => applyPlanChange(user, change));
    planChanges.set(userId, change);
    queueMicrotask(() => {
      if (planChanges.get(userId) === change) planChanges.delete(userId);
    });
  }

  /**
   * A balance change made outside this module, announced after the write.
   *
   * - An admin correcting a balance is recorded in the member's ledger as it is.
   * - Credits another module added together with a plan change do not count. What a plan change is worth is
   *   decided here, with the memory of what the month already gave; a writer without that memory would hand
   *   out the whole allowance again on every move up. The plan change it belongs to has just been applied on
   *   top of that write, so it is applied again from the balance the member had before it. With no plan
   *   change to go with it, the credits are simply taken back.
   */
  function recordOutsideChange(event: DomainEvents['credits.adjusted']): void {
    const user = users.getById(event.userId);
    if (event.delta === 0 || !user) return;
    if (event.reason !== 'plan_change' || event.delta < 0) {
      addLedger(event.userId, event.reason === 'plan_change' ? 'plan_change' : 'admin_grant', event.delta, event.balance, event.note);
      return;
    }
    const change = planChanges.get(user.id);
    planChanges.delete(user.id);
    db.transaction(() => {
      if (!change || change.base < event.delta) {
        const back = Math.min(event.delta, user.aiCredits);
        if (back > 0) users.adjustCredits(user.id, -back);
        return;
      }
      if (change.ledgerId) db.run('DELETE FROM ai_credit_ledger WHERE id = ?', change.ledgerId);
      applyPlanChange(user, { ...change, base: change.base - event.delta });
    });
  }

  function grant(user: User, amount: number, note: string): number {
    return db.transaction(() => {
      const balance = users.adjustCredits(user.id, amount);
      addLedger(user.id, 'admin_grant', amount, balance, note ? `Granted by an admin: ${note}` : 'Granted by an admin');
      return balance;
    });
  }

  // --- reservations ----------------------------------------------------------------------------------------

  /**
   * Credits held by requests that are in flight, per member. A hold is not written to the balance: it lives
   * exactly as long as its request, in the one server process that owns the database, so a crash can never
   * leave credits locked. Reserving, settling and releasing are synchronous, which is what makes them atomic:
   * no other request can read the balance between the check and the hold.
   */
  const heldCredits = new Map<string, number>();
  const openHolds = new Map<Budget, string>();

  /** Gives a hold back. Returns what it held: 0 when the budget had none, or it was already settled or released. */
  function release(budget: Budget): number {
    const userId = openHolds.get(budget);
    if (userId === undefined) return 0;
    openHolds.delete(budget);
    const left = (heldCredits.get(userId) ?? 0) - budget.hold;
    if (left > 0) heldCredits.set(userId, left);
    else heldCredits.delete(userId);
    return budget.hold;
  }

  /**
   * Decides how long a reply may be, and sets the credits for it aside. On the platform connection the member
   * pays, so `max_tokens` is capped at what their free balance (the balance minus what their other requests
   * in flight are holding) can cover after the prompt, priced at the worst case, and that worst case is held
   * until the request is settled. The request is refused before any API call when even a short reply would
   * not fit. A member's own key is never limited by credits.
   *
   * Every budget returned here must end in `settle` or `release`.
   */
  function reserve(user: User, connection: Connection, promptTokens: number, wanted: number, minimum: number): Budget {
    if (connection.kind === 'own') return { maxTokens: wanted, capped: false, hold: 0 };
    const price = aiModel(connection.model);
    const balance = users.getById(user.id)?.aiCredits ?? 0;
    const held = heldCredits.get(user.id) ?? 0;
    const free = Math.max(0, balance - held);
    const affordable = affordableOutputTokens(free, promptTokens, price);
    if (affordable < minimum) {
      const required = creditsForCost(worstCaseNanoUsd(promptTokens, minimum, price));
      if (held > 0 && affordableOutputTokens(balance, promptTokens, price) >= minimum) {
        throw AppError.conflict('Your AI credits are set aside for another AI request of yours that is still running. Wait for it to finish, or stop it, then try again.', {
          balance,
          reserved: held,
          required,
        });
      }
      throw AppError.insufficientCredits(
        balance === 0
          ? 'You are out of AI credits. They top up at the start of next month, or you can connect your own API key.'
          : `This needs about ${required} AI credits and you have ${balance}. Credits top up at the start of next month, or you can connect your own API key.`,
        { balance, required },
      );
    }
    const maxTokens = Math.min(wanted, affordable);
    const budget: Budget = { maxTokens, capped: affordable < wanted, hold: Math.min(free, creditsForCost(worstCaseNanoUsd(promptTokens, maxTokens, price))) };
    heldCredits.set(user.id, held + budget.hold);
    openHolds.set(budget, user.id);
    return budget;
  }

  /**
   * Records one finished model request: the usage row, the credit charge (platform connection only) with its
   * ledger entry, and the `ai.used` event, and gives the request's hold back. The charge is the real
   * list-price cost of the tokens the API reported, rounded up to whole credits. It can never push a balance
   * below zero, and it never takes credits that another request of the same member is still holding.
   */
  function settle(args: { user: User; feature: string; label: string; connection: Connection; budget: Budget; result: ModelResult; durationMs: number }): Settlement {
    const { user, feature, connection, result } = args;
    const usageId = newId();
    const usage: AiTokenUsage = result.usage;
    const held = release(args.budget);
    const outcome = db.transaction(() => {
      const current = users.getById(user.id)?.aiCredits ?? 0;
      const cost = connection.kind === 'platform' ? creditsForCost(result.costNanoUsd) : 0;
      const heldByOthers = heldCredits.get(user.id) ?? 0;
      const charged = Math.min(cost, current, Math.max(held, current - heldByOthers));
      let balance = current;
      if (charged > 0) {
        balance = users.adjustCredits(user.id, -charged);
        addLedger(user.id, 'usage', -charged, balance, args.label, usageId);
      }
      db.run(
        `INSERT INTO ai_usage (id, user_id, feature, model, connection, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens,
                               credits, duration_ms, stop_reason, created_at)
         VALUES (:id, :user_id, :feature, :model, :connection, :input, :output, :cache_read, :cache_write, :credits, :duration, :stop_reason, :created_at)`,
        {
          id: usageId,
          user_id: user.id,
          feature,
          model: result.model,
          connection: connection.kind,
          input: usage.inputTokens,
          output: usage.outputTokens,
          cache_read: usage.cacheReadTokens,
          cache_write: usage.cacheWriteTokens,
          credits: charged,
          duration: Math.round(args.durationMs),
          stop_reason: result.stopReason,
          created_at: nowIso(),
        },
      );
      if (connection.kind === 'own') db.run('UPDATE ai_user_keys SET last_used_at = ? WHERE user_id = ?', nowIso(), user.id);
      return { charged, balance };
    });
    ctx.bus.emit('ai.used', {
      userId: user.id,
      feature,
      model: result.model,
      inputTokens: usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
      outputTokens: usage.outputTokens,
      credits: outcome.charged,
    });
    return { usageId, ...outcome };
  }

  /** A failed request tells us something about the connection: a rejected own key is remembered as invalid. */
  function noteFailure(user: User, connection: Connection, error: unknown): void {
    if (connection.kind === 'own' && isInvalidKeyError(error)) setOwnKeyStatus(user.id, 'invalid');
    if (error instanceof AppError) {
      log.warn('AI request failed', { userId: user.id, connection: connection.kind, model: connection.model, code: error.code, reason: (error.details as AiErrorDetails | undefined)?.reason });
    }
  }

  return {
    log,
    platformKey,
    platformModel,
    /** Returns the model that was in use before, so the caller can tell whether anything changed. */
    setPlatformModel(model: AiModelId): AiModelId {
      const before = modelSetting.get();
      modelSetting.set(model);
      return before;
    },
    adminConnection,
    savePlatformKey,
    /** Returns false when there was no saved key to remove. */
    removePlatformKey(): boolean {
      if (savedKey.get() === null) return false;
      savedKey.reset();
      return true;
    },
    testPlatformKey,
    ownKeyRow,
    hasToolsAccess,
    resolveConnection,
    statusOf,
    saveOwnKey,
    testOwnKey,
    removeOwnKey,
    forgetMember,
    setOwnModel,
    withCurrentCredits,
    onTierChanged,
    recordOutsideChange,
    grant,
    reserve,
    release,
    settle,
    noteFailure,
  };
}

export type AiService = ReturnType<typeof createAiService>;
