import type { Page, PublicConfig } from '@guild/shared';
import { planFor } from '@guild/shared';
import {
  type AiAdminConnection,
  type AiKeyTestResult,
  type AiLessonOption,
  type AiStatus,
  type AiToolId,
  type AiToolRun,
  type AiToolRunResult,
  type AiUsageSummary,
  type CoachConversation,
  type CoachConversationDetail,
  type CoachDoneEvent,
  type CoachStartEvent,
  type CreditLedgerEntry,
  type GrantCreditsResult,
  type OfferGraderOutput,
  AI_MODELS,
  aiCostNanoUsd,
  aiModel,
  affordableOutputTokens,
  creditsForCost,
  creditsForUsage,
  worstCaseNanoUsd,
} from '@guild/shared/ai';
import type { DomainEvents } from '@guild/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TestApp, type TestClient, FIXTURE, createTestApp } from '../../testing.ts';
import { CANCELLED_TOKENS_PER_SECOND, accountUsage, runModel } from './anthropic.ts';
import { type FakeAnthropic, type FakeCall, type FakeReply, createFakeAnthropic, fakeErrors } from './fake-anthropic.ts';
import { createAiModule } from './index.ts';
import { estimateTokens } from './prompts.ts';
import { toApiMessages } from './routes-coach.ts';
import { periodOf } from './service.ts';

const PLATFORM_KEY = 'sk-ant-api03-platform-key-0000000000000000PLAT';
const OWN_KEY = 'sk-ant-api03-member-key-00000000000000000000OWNK';
const BAD_KEY = 'sk-ant-api03-revoked-key-000000000000000000BADK';

let t: TestApp;
let fake: FakeAnthropic;

function start(options: Parameters<typeof createTestApp>[0] = {}): void {
  fake = createFakeAnthropic();
  t = createTestApp({ modules: [createAiModule({ clientFactory: fake.factory })], anthropicApiKey: PLATFORM_KEY, ...options });
}

beforeEach(() => start());
afterEach(async () => {
  vi.restoreAllMocks();
  await t.close();
});

interface SseEvent {
  event: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- event payloads differ per event; tests read them loosely
  data: any;
}

function parseSse(text: string): SseEvent[] {
  return text
    .split('\n\n')
    // A frame without data is a comment (the keep-alive ping), not an event.
    .filter((frame) => frame.split('\n').some((line) => line.startsWith('data: ')))
    .map((frame) => {
      const lines = frame.split('\n');
      const event = lines.find((line) => line.startsWith('event: '))?.slice(7) ?? 'message';
      const data = lines
        .filter((line) => line.startsWith('data: '))
        .map((line) => line.slice(6))
        .join('\n');
      return { event, data: JSON.parse(data) as unknown };
    });
}

/** Sends a chat message and reads the whole stream. */
async function chat(client: TestClient, body: { message: string; conversationId?: string; lessonId?: string }): Promise<{ status: number; events: SseEvent[]; text: string }> {
  const res = await client.raw('POST', '/api/ai/chat', { body });
  const text = await res.text();
  const streaming = res.headers.get('content-type')?.includes('text/event-stream') ?? false;
  return { status: res.status, events: streaming ? parseSse(text) : [], text };
}

interface ToolOutcome<T extends AiToolId> {
  status: number;
  events: SseEvent[];
  /** the stored result, when the run ended with `done` */
  result: AiToolRunResult<T> | null;
  /** the failure, whether it was refused before the stream opened or ended the stream */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- error details differ per failure; tests read them loosely
  error: { code: string; message: string; details?: any } | null;
  text: string;
  headers: Headers;
}

/** Runs a tool and reads the whole stream. */
async function runTool<T extends AiToolId = AiToolId>(client: TestClient, toolId: string, input: unknown): Promise<ToolOutcome<T>> {
  const res = await client.raw('POST', `/api/ai/tools/${toolId}/run`, { body: input });
  const text = await res.text();
  if (!(res.headers.get('content-type')?.includes('text/event-stream') ?? false)) {
    const envelope = JSON.parse(text) as { error?: ToolOutcome<T>['error'] };
    return { status: res.status, events: [], result: null, error: envelope.error ?? null, text, headers: res.headers };
  }
  const events = parseSse(text);
  const result = (events.find((event) => event.event === 'done')?.data as AiToolRunResult<T> | undefined) ?? null;
  const error = (events.find((event) => event.event === 'error')?.data as ToolOutcome<T>['error'] | undefined) ?? null;
  return { status: res.status, events, result, error, text, headers: res.headers };
}

/** The stored result of a run that must have succeeded. */
async function toolResult<T extends AiToolId = AiToolId>(client: TestClient, toolId: T, input: unknown): Promise<AiToolRunResult<T>> {
  const outcome = await runTool<T>(client, toolId, input);
  if (!outcome.result) throw new Error(`The tool run did not finish: ${outcome.text}`);
  return outcome.result;
}

/** A promise and the function that resolves it, to hold fake replies open while other requests arrive. */
function gate(): { opened: Promise<void>; open: () => void } {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

/** Waits until `check` holds (for work that finishes just after a response has ended). */
async function eventually(check: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200 && !check(); attempt++) await new Promise((resolve) => setTimeout(resolve, 5));
  expect(check()).toBe(true);
}

const doneOf = (events: SseEvent[]): CoachDoneEvent => {
  const done = events.find((event) => event.event === 'done');
  if (!done) throw new Error(`The stream had no "done" event: ${JSON.stringify(events)}`);
  return done.data as CoachDoneEvent;
};

const systemTexts = (index = 0): string[] => {
  const system = fake.calls[index]?.body.system;
  if (!Array.isArray(system)) throw new Error('The request had no system blocks');
  return system.map((block) => block.text);
};

const GOOD_OFFER: OfferGraderOutput = {
  summary: 'Clear but unproven.',
  levers: [
    { lever: 'dream_outcome', score: 6, assessment: 'Named.', evidence: 'fresher beans' },
    { lever: 'perceived_likelihood', score: 3, assessment: 'No proof.', evidence: '' },
    { lever: 'time_delay', score: 5, assessment: 'Monthly.', evidence: 'monthly' },
    { lever: 'effort_sacrifice', score: 8, assessment: 'Easy.', evidence: 'cancel any time' },
  ],
  bottleneck: { lever: 'perceived_likelihood', why: 'Nothing shows it works.' },
  fixes: [{ title: 'Add proof', lever: 'perceived_likelihood', change: 'Show the roast date.', example: 'Roasted within [N] days.', effort: 'low' }],
  rewrittenOffer: 'A fresher bag every month, roast date on the label.',
  caveats: [],
};

const OFFER_INPUT = { offer: 'A monthly coffee subscription that sends freshly roasted beans from a different small roaster.', audience: 'Home brewers' };

// ---------------------------------------------------------------------------------------------------------

describe('credit math', () => {
  const opus = aiModel('claude-opus-5-6');
  const haiku = aiModel('claude-haiku-5-5');

  it('lists the four selectable models with their list prices', () => {
    expect(AI_MODELS.map((model) => [model.id, model.inputPerMTok, model.outputPerMTok])).toEqual([
      ['claude-opus-5-6', 4, 20],
      ['claude-sonnet-5-6', 2, 10],
      ['claude-haiku-5-5', 0.1, 0.5],
      ['claude-fable-5-2', 8, 40],
    ]);
  });

  it('charges one credit per cent of list price, rounded up, with a minimum of one', () => {
    // 1,000 input at $4/MTok is 0.4 cents; 500 output at $20/MTok is 1 cent: 1.4 cents, so 2 credits.
    expect(creditsForUsage({ inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 }, opus)).toBe(2);
    // Exactly one cent stays one credit.
    expect(creditsForUsage({ inputTokens: 0, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 }, opus)).toBe(1);
    // A tiny Haiku call still costs the minimum.
    expect(creditsForUsage({ inputTokens: 50, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 }, haiku)).toBe(1);
    // No tokens, no charge.
    expect(creditsForCost(0)).toBe(0);
  });

  it('prices cache reads and writes at their own rates', () => {
    const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000 };
    // $0.20 for the read plus $5.00 for the write.
    expect(aiCostNanoUsd(usage, opus)).toBe(5_200_000_000);
    expect(creditsForUsage(usage, opus)).toBe(520);
  });

  it('moves Haiku to its long-prompt rate card above 100K prompt tokens', () => {
    const short = aiCostNanoUsd({ inputTokens: 100_000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 }, haiku);
    const long = aiCostNanoUsd({ inputTokens: 100_001, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 }, haiku);
    expect(short).toBe(100_000 * 100 + 1000 * 500);
    expect(long).toBe(100_001 * 500 + 1000 * 2500);
  });

  it('sums every attempt of a fallback response at the rate of the model that ran it', () => {
    const { usage, costNanoUsd } = accountUsage(
      {
        input_tokens: 2000,
        output_tokens: 400,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
        iterations: [
          { model: 'claude-opus-5-6', input_tokens: 2000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
          { model: 'claude-opus-5', input_tokens: 2000, output_tokens: 400, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        ],
      },
      'claude-opus-5',
      'claude-opus-5-6',
    );
    expect(usage).toEqual({ inputTokens: 4000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 });
    expect(costNanoUsd).toBe(2000 * 4000 + 100 * 20_000 + 2000 * 5000 + 400 * 25_000);
  });

  it('works out how long a reply a balance can pay for', () => {
    // 10 credits are 10 cents. A 3,000-token prompt written to the cache costs 1.5 cents; 8.5 cents buy 4,250 Opus tokens.
    expect(affordableOutputTokens(10, 3000, opus)).toBe(4250);
    expect(affordableOutputTokens(0, 3000, opus)).toBe(0);
  });
});

describe('history sent to the model', () => {
  it('drops refused and empty turns together with the message that led to them', () => {
    const messages = toApiMessages([
      { role: 'user', content: 'first', status: 'complete' },
      { role: 'assistant', content: 'answer', status: 'complete' },
      { role: 'user', content: 'declined question', status: 'complete' },
      { role: 'assistant', content: '', status: 'refused' },
      { role: 'user', content: 'stopped early', status: 'complete' },
      { role: 'assistant', content: '', status: 'stopped' },
      { role: 'user', content: 'next', status: 'complete' },
    ]);
    expect(messages).toEqual([
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'answer' },
      { role: 'user', content: 'next' },
    ]);
  });

  it('keeps a bounded window that starts with a member message', () => {
    const rows = Array.from({ length: 61 }, (_, i) => ({ role: i % 2 === 0 ? ('user' as const) : ('assistant' as const), content: `m${i}`, status: 'complete' as const }));
    const messages = toApiMessages(rows);
    expect(messages.length).toBeLessThanOrEqual(41);
    expect(messages[0]).toEqual({ role: 'user', content: 'm30' });
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'm60' });
  });
});

describe('connections', () => {
  it('reports AI as off until a platform connection exists', async () => {
    await t.close();
    start({ anthropicApiKey: null });
    const ada = await t.signUp();
    expect((await t.anon.get<PublicConfig>('/api/config')).data.features.ai).toBe(false);
    const status = (await ada.get<AiStatus>('/api/ai/status')).data;
    expect(status).toMatchObject({ connection: null, platformConnected: false, ownKey: null, model: 'claude-opus-5-6' });

    const res = await chat(ada, { message: 'Hello' });
    expect(res.status).toBe(503);
    expect(JSON.parse(res.text)).toMatchObject({ ok: false, error: { code: 'ai_not_configured', details: { reason: 'not_connected' } } });
    expect(fake.calls).toHaveLength(0);
  });

  it('uses ANTHROPIC_API_KEY as the platform connection', async () => {
    const admin = await t.signUp({ role: 'admin' });
    expect((await t.anon.get<PublicConfig>('/api/config')).data.features.ai).toBe(true);
    const connection = (await admin.get<AiAdminConnection>('/api/ai/admin/connection')).data;
    expect(connection).toMatchObject({ connected: true, source: 'environment', savedKey: null, environmentKey: true, model: 'claude-opus-5-6' });
    expect(connection.maskedKey).toMatch(/…PLAT$/);
    expect(JSON.stringify(connection)).not.toContain(PLATFORM_KEY);
  });

  it('lets an admin save, test and remove the platform key, and never returns or stores it in the clear', async () => {
    await t.close();
    start({ anthropicApiKey: null });
    const admin = await t.signUp({ role: 'admin' });

    const saved = await admin.put<AiAdminConnection>('/api/ai/admin/connection', { apiKey: PLATFORM_KEY });
    expect(saved.data).toMatchObject({ connected: true, source: 'saved', environmentKey: false });
    expect(saved.data.maskedKey).toMatch(/^sk-ant-.*…PLAT$/);
    expect(saved.text).not.toContain(PLATFORM_KEY);
    // The key was checked with one cheap live call before it was stored.
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatchObject({ apiKey: PLATFORM_KEY, body: { model: 'claude-haiku-5-5' } });

    const stored = t.ctx.db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'ai.platformKey'");
    expect(stored?.value).toBeDefined();
    expect(stored?.value).not.toContain(PLATFORM_KEY);
    const sealed = (JSON.parse(stored?.value ?? '{}') as { sealed: string }).sealed;
    expect(t.ctx.secrets.decrypt(sealed)).toBe(PLATFORM_KEY);
    expect((await t.anon.get<PublicConfig>('/api/config')).data.features.ai).toBe(true);

    await admin.put('/api/ai/admin/model', { model: 'claude-sonnet-5-6' });
    const test = (await admin.post<AiKeyTestResult>('/api/ai/admin/connection/test')).data;
    expect(test).toMatchObject({ ok: true, model: 'claude-sonnet-5-6' });
    expect(fake.calls.at(-1)?.body.model).toBe('claude-sonnet-5-6');

    fake.reply({ error: fakeErrors.notFound() });
    const failing = (await admin.post<AiKeyTestResult>('/api/ai/admin/connection/test')).data;
    expect(failing.ok).toBe(false);
    expect(failing.message).toMatch(/not available/);

    const removed = (await admin.delete<AiAdminConnection>('/api/ai/admin/connection')).data;
    expect(removed).toMatchObject({ connected: false, source: null, maskedKey: null, savedKey: null });
    expect((await t.anon.get<PublicConfig>('/api/config')).data.features.ai).toBe(false);
  });

  it('refuses a platform key that the API rejects, and malformed keys before any call', async () => {
    const admin = await t.signUp({ role: 'admin' });
    fake.rejectKey(BAD_KEY);
    const rejected = await admin.put('/api/ai/admin/connection', { apiKey: BAD_KEY });
    expect(rejected.status).toBe(400);
    expect(rejected.error).toMatchObject({ code: 'bad_request', details: [{ path: ['apiKey'] }] });
    expect(t.ctx.settings.has('ai.platformKey')).toBe(false);

    const before = fake.calls.length;
    const malformed = await admin.put('/api/ai/admin/connection', { apiKey: 'not-a-key' });
    expect(malformed.status).toBe(400);
    expect(malformed.error?.details).toMatchObject([{ path: ['apiKey'] }]);
    expect(fake.calls).toHaveLength(before);
  });

  it('keeps the admin endpoints for admins', async () => {
    const member = await t.signUp();
    const moderator = await t.signUp({ role: 'moderator' });
    const calls: [string, string, unknown?][] = [
      ['GET', '/api/ai/admin/connection'],
      ['PUT', '/api/ai/admin/connection', { apiKey: PLATFORM_KEY }],
      ['POST', '/api/ai/admin/connection/test'],
      ['DELETE', '/api/ai/admin/connection'],
      ['PUT', '/api/ai/admin/model', { model: 'claude-haiku-5-5' }],
      ['POST', '/api/ai/admin/credits', { member: member.handle, amount: 10 }],
    ];
    for (const [method, path, body] of calls) {
      expect((await t.anon.request(method, path, { body })).status, `${method} ${path} as a visitor`).toBe(401);
      expect((await member.request(method, path, { body })).status, `${method} ${path} as a member`).toBe(403);
      expect((await moderator.request(method, path, { body })).status, `${method} ${path} as a moderator`).toBe(403);
    }
    expect(fake.calls).toHaveLength(0);
  });

  it('rejects an unknown model', async () => {
    const admin = await t.signUp({ role: 'admin' });
    const res = await admin.put('/api/ai/admin/model', { model: 'gpt-something' });
    expect(res.status).toBe(400);
  });
});

describe("a member's own key", () => {
  it('is validated with a live call, encrypted at rest, shown masked and never returned', async () => {
    const ada = await t.signUp();
    const saved = await ada.put<AiStatus>('/api/ai/key', { apiKey: OWN_KEY });
    expect(saved.status).toBe(200);
    expect(saved.data).toMatchObject({ connection: 'own', toolsAccess: true, ownKey: { status: 'active', model: null, lastUsedAt: null } });
    expect(saved.data.ownKey?.maskedKey).toMatch(/^sk-ant-.*…OWNK$/);
    expect(saved.text).not.toContain(OWN_KEY);
    expect(fake.calls[0]).toMatchObject({ apiKey: OWN_KEY, body: { model: 'claude-haiku-5-5' } });

    const row = t.ctx.db.get<{ sealed_key: string; masked_key: string }>('SELECT sealed_key, masked_key FROM ai_user_keys WHERE user_id = ?', ada.id);
    expect(row?.sealed_key).not.toContain(OWN_KEY);
    expect(t.ctx.secrets.decrypt(row?.sealed_key ?? '')).toBe(OWN_KEY);
    // A different APP_SECRET cannot read it.
    expect(row?.sealed_key.split('.')).toHaveLength(4);

    const status = await ada.get<AiStatus>('/api/ai/status');
    expect(status.text).not.toContain(OWN_KEY);
    expect(status.data.ownKey?.maskedKey).toBe(row?.masked_key);
  });

  it('is not saved when the API rejects it', async () => {
    const ada = await t.signUp();
    fake.rejectKey(BAD_KEY);
    const res = await ada.put('/api/ai/key', { apiKey: BAD_KEY });
    expect(res.status).toBe(400);
    expect(res.error).toMatchObject({ code: 'bad_request', details: [{ path: ['apiKey'] }] });
    expect(res.error?.message).toMatch(/rejected/i);
    expect((await ada.get<AiStatus>('/api/ai/status')).data.ownKey).toBeNull();
  });

  it('can be tested, pointed at another model and removed', async () => {
    const ada = await t.signUp();
    expect((await ada.post('/api/ai/key/test')).status).toBe(404);
    expect((await ada.put('/api/ai/key/model', { model: 'claude-haiku-5-5' })).status).toBe(404);
    await ada.put('/api/ai/key', { apiKey: OWN_KEY });

    const model = (await ada.put<AiStatus>('/api/ai/key/model', { model: 'claude-haiku-5-5' })).data;
    expect(model).toMatchObject({ model: 'claude-haiku-5-5', ownKey: { model: 'claude-haiku-5-5' } });
    expect((await ada.post<AiKeyTestResult>('/api/ai/key/test')).data).toMatchObject({ ok: true, model: 'claude-haiku-5-5' });

    const removed = (await ada.delete<AiStatus>('/api/ai/key')).data;
    expect(removed).toMatchObject({ connection: 'platform', ownKey: null, toolsAccess: false, model: 'claude-opus-5-6' });
    expect(t.ctx.db.get('SELECT 1 FROM ai_user_keys WHERE user_id = ?', ada.id)).toBeUndefined();
  });

  it('is marked invalid when the API stops accepting it, and is not replaced by the platform connection', async () => {
    const ada = await t.signUp();
    await ada.put('/api/ai/key', { apiKey: OWN_KEY });
    fake.rejectKey(OWN_KEY);

    const first = await chat(ada, { message: 'Hello coach' });
    expect(first.status).toBe(200);
    expect(first.events.map((event) => event.event)).toEqual(['start', 'error']);
    expect(first.events[1]?.data).toMatchObject({ code: 'ai_not_configured', details: { reason: 'invalid_key', connection: 'own' } });
    expect((await ada.get<AiStatus>('/api/ai/status')).data.ownKey?.status).toBe('invalid');
    // The failed turn left nothing behind.
    expect((await ada.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toEqual([]);

    // From now on the request is refused up front, without calling the API or spending credits.
    const calls = fake.calls.length;
    const second = await chat(ada, { message: 'Hello again' });
    expect(second.status).toBe(503);
    expect(fake.calls).toHaveLength(calls);
    expect(ada.fresh().aiCredits).toBe(planFor('free').monthlyAiCredits);

    const test = (await ada.post<AiKeyTestResult>('/api/ai/key/test')).data;
    expect(test.ok).toBe(false);
  });

  it('needs a signed-in member', async () => {
    expect((await t.anon.get('/api/ai/status')).status).toBe(401);
    expect((await t.anon.put('/api/ai/key', { apiKey: OWN_KEY })).status).toBe(401);
    expect((await t.anon.post('/api/ai/key/test')).status).toBe(401);
    expect((await t.anon.delete('/api/ai/key')).status).toBe(401);
    expect((await t.anon.get('/api/ai/credits/ledger')).status).toBe(401);
    expect((await t.anon.get('/api/ai/usage')).status).toBe(401);
  });
});

describe('the coach', () => {
  it('streams start, deltas and a final event with usage, the charge and the balance', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const used: unknown[] = [];
    t.ctx.bus.on('ai.used', (payload) => void used.push(payload));
    fake.reply({ text: ['Lead with ', 'the result.'], usage: { input: 1000, output: 500 } });

    const res = await chat(ada, { message: 'How do I write a better headline?' });
    expect(res.status).toBe(200);
    expect(res.events.map((event) => event.event)).toEqual(['start', 'delta', 'delta', 'done']);

    const started = res.events[0]?.data as CoachStartEvent;
    expect(started).toMatchObject({ created: true, connection: 'platform', model: 'claude-opus-5-6', userMessage: { role: 'user', content: 'How do I write a better headline?' } });
    expect(started.conversation.title).toBe('How do I write a better headline?');
    expect(res.events.slice(1, 3).map((event) => event.data.text)).toEqual(['Lead with ', 'the result.']);

    const done = doneOf(res.events);
    expect(done).toMatchObject({
      stopReason: 'end_turn',
      truncatedBy: null,
      connection: 'platform',
      model: 'claude-opus-5-6',
      usage: { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 },
      credits: { charged: 2, balance: 598 },
      message: { id: started.assistantMessageId, role: 'assistant', content: 'Lead with the result.', status: 'complete', credits: 2 },
    });
    expect(ada.fresh().aiCredits).toBe(598);

    // Usage log, ledger and the domain event all describe the same request.
    const usage = t.ctx.db.get<Record<string, unknown>>('SELECT feature, model, connection, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, credits, stop_reason, duration_ms FROM ai_usage WHERE user_id = ?', ada.id);
    expect(usage).toMatchObject({ feature: 'coach', model: 'claude-opus-5-6', connection: 'platform', input_tokens: 1000, output_tokens: 500, credits: 2, stop_reason: 'end_turn' });
    expect(usage?.duration_ms).toBeGreaterThanOrEqual(0);
    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([{ kind: 'usage', delta: -2, balanceAfter: 598, note: 'Coach reply' }]);
    expect(used).toEqual([{ userId: ada.id, feature: 'coach', model: 'claude-opus-5-6', inputTokens: 1000, outputTokens: 500, credits: 2 }]);

    const detail = (await ada.get<CoachConversationDetail>(`/api/ai/conversations/${started.conversation.id}`)).data;
    expect(detail.messages.map((message) => [message.role, message.content])).toEqual([
      ['user', 'How do I write a better headline?'],
      ['assistant', 'Lead with the result.'],
    ]);
    expect(detail.conversation).toMatchObject({ messageCount: 2, preview: 'Lead with the result.', lessonId: null, demo: false });
  });

  it('sends a request shaped for the current API: streaming, adaptive thinking, explicit effort, fallbacks, no prefill', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    ada.update({ business: { businessName: 'Second Crack Coffee', industry: 'Ecommerce', offer: 'A coffee subscription' } });
    await chat(ada, { message: 'What should I test first?' });

    const { body, apiKey } = fake.calls[0] ?? { body: undefined, apiKey: '' };
    expect(apiKey).toBe(PLATFORM_KEY);
    expect(body).toMatchObject({
      model: 'claude-opus-5-6',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      max_tokens: 16_000,
    });
    for (const banned of ['temperature', 'top_p', 'top_k', 'stop_sequences', 'tools', 'tool_choice']) expect(body).not.toHaveProperty(banned);
    // No prefill: the conversation ends with the member's turn.
    expect(body?.messages.at(-1)).toMatchObject({ role: 'user', content: [{ type: 'text', text: 'What should I test first?', cache_control: { type: 'ephemeral' } }] });

    // Cache order: stable standards and role first (shared by every member), the member's own data last.
    const system = body?.system;
    if (!Array.isArray(system)) throw new Error('expected system blocks');
    expect(system).toHaveLength(3);
    expect(system[0]?.text).toMatch(/Never invent facts/);
    expect(system[0]?.text).not.toContain('Second Crack');
    expect(system[1]?.text).toMatch(/marketing coach/);
    expect(system[1]?.cache_control).toEqual({ type: 'ephemeral' });
    expect(system[2]?.text).toContain('Second Crack Coffee');
    expect(system[2]?.cache_control).toBeUndefined();
  });

  it('grounds a lesson conversation in the lesson, between the instructions and the member data', async () => {
    const ada = await t.signUp();
    const lesson = t.ctx.content.getLesson(FIXTURE.freeLesson);
    fake.reply({ text: 'In short: say one clear thing.' });
    const res = await chat(ada, { message: 'Explain it simply', lessonId: FIXTURE.freeLesson });
    const started = res.events[0]?.data as CoachStartEvent;
    expect(started.conversation).toMatchObject({ lessonId: FIXTURE.freeLesson, lessonTitle: lesson?.title });

    const blocks = systemTexts();
    expect(blocks).toHaveLength(4);
    expect(blocks[2]).toContain(lesson?.title);
    expect(blocks[2]).toContain('The Core Idea');
    // The quiz answers never reach the model.
    expect(blocks[2]).not.toContain(lesson?.quiz[0]?.why ?? 'no quiz');
    expect(blocks[3]).toMatch(/The member you are helping/);
    const system = fake.calls[0]?.body.system;
    expect(Array.isArray(system) && system[2]?.cache_control).toEqual({ type: 'ephemeral' });
    expect(t.ctx.db.get<{ feature: string }>('SELECT feature FROM ai_usage WHERE user_id = ?', ada.id)?.feature).toBe('lesson_coach');

    // The lesson stays attached on the next turn, and the earlier turn is replayed.
    await chat(ada, { message: 'Now quiz me', conversationId: started.conversation.id });
    expect(systemTexts(1)[2]).toBe(blocks[2]);
    expect(fake.calls[1]?.body.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user']);

    const list = (await ada.get<Page<CoachConversation>>('/api/ai/conversations', { query: { lessonId: FIXTURE.freeLesson } })).data.items;
    expect(list.map((conversation) => conversation.id)).toEqual([started.conversation.id]);
    expect((await ada.get<Page<CoachConversation>>('/api/ai/conversations', { query: { lessonId: FIXTURE.proLesson } })).data.items).toEqual([]);
  });

  it('refuses before calling the API when the balance cannot cover a reply', async () => {
    const ada = await t.signUp({ aiCredits: 0 });
    const res = await chat(ada, { message: 'Hello' });
    expect(res.status).toBe(402);
    expect(JSON.parse(res.text)).toMatchObject({ ok: false, error: { code: 'insufficient_credits', details: { balance: 0 } } });
    expect(fake.calls).toHaveLength(0);
    expect((await ada.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toEqual([]);

    const low = await t.signUp({ aiCredits: 2 });
    expect((await chat(low, { message: 'Hello' })).status).toBe(402);
    expect(fake.calls).toHaveLength(0);
  });

  it('caps max_tokens so that one reply cannot cost more than the balance', async () => {
    const ada = await t.signUp({ aiCredits: 10 });
    // The model uses everything it was allowed: the reply is cut short, and says why.
    fake.reply((call) => ({ text: 'A long answer that was cut', stopReason: 'max_tokens', usage: { input: 900, output: call.body.max_tokens } }));
    const res = await chat(ada, { message: 'Write me a full launch plan' });
    const maxTokens = fake.calls[0]?.body.max_tokens ?? 0;
    expect(maxTokens).toBeLessThan(16_000);
    expect(maxTokens).toBeGreaterThanOrEqual(1200);
    // Even at the cap, with the whole prompt billed as a cache write, the cost stays within 10 credits.
    expect(maxTokens * 20_000).toBeLessThanOrEqual(10 * 10_000_000);

    const done = doneOf(res.events);
    expect(done).toMatchObject({ stopReason: 'max_tokens', truncatedBy: 'credits', message: { status: 'truncated', content: 'A long answer that was cut' } });
    expect(done.credits.charged).toBeLessThanOrEqual(10);
    expect(done.credits.balance).toBe(10 - done.credits.charged);
    expect(ada.fresh().aiCredits).toBeGreaterThanOrEqual(0);
  });

  it('never charges more than the member has, whatever the API reports', async () => {
    const ada = await t.signUp({ aiCredits: 5 });
    fake.reply({ text: 'Expensive', usage: { input: 500_000, output: 5000 } });
    const done = doneOf((await chat(ada, { message: 'Hi' })).events);
    expect(done.credits).toEqual({ charged: 5, balance: 0 });
    expect(ada.fresh().aiCredits).toBe(0);
  });

  it('spends no credits on an own key, even with an empty balance', async () => {
    const ada = await t.signUp({ aiCredits: 0 });
    await ada.put('/api/ai/key', { apiKey: OWN_KEY });
    fake.reply({ text: 'Here you go.', usage: { input: 50_000, output: 8000 } });

    const res = await chat(ada, { message: 'Hello with my own key' });
    const done = doneOf(res.events);
    expect(done).toMatchObject({ connection: 'own', credits: { charged: 0, balance: 0 }, message: { credits: 0, content: 'Here you go.' } });
    expect(fake.calls.at(-1)).toMatchObject({ apiKey: OWN_KEY, body: { max_tokens: 16_000 } });
    expect(ada.fresh().aiCredits).toBe(0);
    expect(t.ctx.db.get('SELECT connection, credits FROM ai_usage WHERE user_id = ?', ada.id)).toEqual({ connection: 'own', credits: 0 });
    expect((await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toEqual([]);
    expect((await ada.get<AiStatus>('/api/ai/status')).data.ownKey?.lastUsedAt).not.toBeNull();
    expect((await ada.get<AiUsageSummary>('/api/ai/usage')).data.totals).toMatchObject({ requests: 1, credits: 0, ownKeyRequests: 1 });
  });

  it('discards a refused reply instead of treating it as an answer', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({ text: ['Partial text that must not '], stopReason: 'refusal', usage: { input: 800, output: 40 } });
    const res = await chat(ada, { message: 'Something the model declines' });
    expect(res.events.map((event) => event.event)).toEqual(['start', 'delta', 'done']);
    const done = doneOf(res.events);
    expect(done).toMatchObject({ stopReason: 'refusal', message: { status: 'refused', content: '' } });
    // The tokens were used, so they are charged.
    expect(done.credits.charged).toBe(1);

    const conversationId = (res.events[0]?.data as CoachStartEvent).conversation.id;
    const detail = (await ada.get<CoachConversationDetail>(`/api/ai/conversations/${conversationId}`)).data;
    expect(detail.messages.map((message) => [message.role, message.status, message.content])).toEqual([
      ['user', 'complete', 'Something the model declines'],
      ['assistant', 'refused', ''],
    ]);

    // The refused exchange is not replayed to the model.
    fake.reply({ text: 'Happy to help with that.' });
    await chat(ada, { message: 'A different question', conversationId });
    expect(fake.calls[1]?.body.messages).toHaveLength(1);
    expect(fake.calls[1]?.body.messages[0]).toMatchObject({ role: 'user' });
  });

  it('charges a fallback response for every attempt and reports the model that answered', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({
      text: 'Answered by the fallback.',
      model: 'claude-opus-5',
      usage: { input: 2000, output: 400 },
      iterations: [
        { type: 'message', model: 'claude-opus-5-6', input: 2000, output: 100 },
        { type: 'fallback_message', model: 'claude-opus-5', input: 2000, output: 400 },
      ],
    });
    const done = doneOf((await chat(ada, { message: 'Hello' })).events);
    // 0.8 + 0.2 cents on Opus 5.6, then 1.0 + 1.0 cents on Opus 5: 3 cents.
    expect(done).toMatchObject({ model: 'claude-opus-5', credits: { charged: 3 }, usage: { inputTokens: 4000, outputTokens: 500 } });
  });

  it('does not send the fallback parameter to a model without server-side fallbacks', async () => {
    const admin = await t.signUp({ role: 'admin' });
    await admin.put('/api/ai/admin/model', { model: 'claude-haiku-5-5' });
    fake.reply({ text: 'Quick answer.', usage: { input: 1000, output: 200 } });
    const done = doneOf((await chat(admin, { message: 'Hi' })).events);
    expect(fake.calls[0]?.body).toMatchObject({ model: 'claude-haiku-5-5', thinking: { type: 'adaptive' }, output_config: { effort: 'medium' } });
    expect(fake.calls[0]?.body).not.toHaveProperty('fallbacks');
    expect(fake.calls[0]?.body).not.toHaveProperty('betas');
    expect(done.credits.charged).toBe(1);
  });

  it('maps API failures to error events and leaves no half-finished turn behind', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({ text: 'First answer.' });
    const first = await chat(ada, { message: 'First question' });
    const conversationId = (first.events[0]?.data as CoachStartEvent).conversation.id;
    const balance = ada.fresh().aiCredits;

    const cases: [unknown, string, string][] = [
      [fakeErrors.rateLimit(), 'rate_limited', 'provider'],
      [fakeErrors.overloaded(), 'rate_limited', 'overloaded'],
      [fakeErrors.authentication(), 'ai_not_configured', 'invalid_key'],
      [fakeErrors.notFound(), 'ai_error', 'model_unavailable'],
      [fakeErrors.server(), 'ai_error', 'provider'],
      [fakeErrors.connection(), 'ai_error', 'connection'],
    ];
    for (const [error, code, reason] of cases) {
      fake.reply({ error });
      const res = await chat(ada, { message: 'Second question', conversationId });
      expect(res.events.map((event) => event.event)).toEqual(['start', 'error']);
      expect(res.events[1]?.data).toMatchObject({ code, details: { reason, connection: 'platform' } });
    }
    expect(ada.fresh().aiCredits).toBe(balance);
    const detail = (await ada.get<CoachConversationDetail>(`/api/ai/conversations/${conversationId}`)).data;
    expect(detail.messages.map((message) => message.content)).toEqual(['First question', 'First answer.']);

    // A failed first message does not leave an empty conversation either.
    const bo = await t.signUp();
    fake.reply({ error: fakeErrors.server() });
    await chat(bo, { message: 'Hello' });
    expect((await bo.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toEqual([]);
  });

  it('cancels the upstream request when the member disconnects, and keeps what was written', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({ text: ['The first part of an answer'], hang: true, usage: { input: 1000 } });

    const res = await ada.raw('POST', '/api/ai/chat', { body: { message: 'Tell me everything' } });
    const reader = res.body?.getReader();
    if (!reader) throw new Error('expected a stream');
    const decoder = new TextDecoder();
    let received = '';
    while (!received.includes('event: delta')) {
      const { value, done } = await reader.read();
      if (done) break;
      received += decoder.decode(value, { stream: true });
    }
    expect(fake.calls[0]?.aborted).toBe(false);
    await reader.cancel();
    await fake.untilAborted();
    expect(fake.calls[0]?.aborted).toBe(true);

    const conversationId = (parseSse(received)[0]?.data as CoachStartEvent).conversation.id;
    let detail = (await ada.get<CoachConversationDetail>(`/api/ai/conversations/${conversationId}`)).data;
    for (let attempt = 0; attempt < 50 && detail.messages.length < 2; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      detail = (await ada.get<CoachConversationDetail>(`/api/ai/conversations/${conversationId}`)).data;
    }
    expect(detail.messages[1]).toMatchObject({ role: 'assistant', status: 'stopped', content: 'The first part of an answer' });
    // The prompt was really sent, so it is charged; the reply tokens are estimated from the text received.
    expect(t.ctx.db.get<{ stop_reason: string; input_tokens: number }>('SELECT stop_reason, input_tokens FROM ai_usage WHERE user_id = ?', ada.id)).toEqual({ stop_reason: 'cancelled', input_tokens: 1000 });
    expect(ada.fresh().aiCredits).toBe(planFor('pro').monthlyAiCredits - 1);

    // The conversation is free again for the next message.
    fake.reply({ text: 'Carrying on.' });
    expect(doneOf((await chat(ada, { message: 'Continue', conversationId })).events).message.content).toBe('Carrying on.');
  });

  it('validates the message', async () => {
    const ada = await t.signUp();
    const empty = await ada.post('/api/ai/chat', { message: '   ' });
    expect(empty.status).toBe(400);
    expect(empty.error?.details).toMatchObject([{ path: ['message'] }]);
    expect((await ada.post('/api/ai/chat', { message: 'x'.repeat(6001) })).status).toBe(400);
    expect(fake.calls).toHaveLength(0);
  });

  it('keeps conversations private and lets their owner rename and delete them', async () => {
    const ada = await t.signUp();
    const bo = await t.signUp();
    fake.reply({ text: 'Answer for Ada.' });
    const conversationId = ((await chat(ada, { message: 'Ada asks' })).events[0]?.data as CoachStartEvent).conversation.id;

    expect((await t.anon.get('/api/ai/conversations')).status).toBe(401);
    expect((await t.anon.post('/api/ai/chat', { message: 'Hi' })).status).toBe(401);
    expect((await t.anon.get(`/api/ai/conversations/${conversationId}`)).status).toBe(401);

    // Someone else's conversation does not exist as far as Bo can tell.
    expect((await bo.get(`/api/ai/conversations/${conversationId}`)).status).toBe(404);
    expect((await bo.patch(`/api/ai/conversations/${conversationId}`, { title: 'Mine now' })).status).toBe(404);
    expect((await bo.delete(`/api/ai/conversations/${conversationId}`)).status).toBe(404);
    const calls = fake.calls.length;
    expect((await chat(bo, { message: 'Let me in', conversationId })).status).toBe(404);
    expect(fake.calls).toHaveLength(calls);
    expect((await bo.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toEqual([]);

    const renamed = await ada.patch<CoachConversation>(`/api/ai/conversations/${conversationId}`, { title: 'Headline help' });
    expect(renamed.data.title).toBe('Headline help');
    expect((await ada.patch(`/api/ai/conversations/${conversationId}`, { title: '' })).status).toBe(400);
    expect((await ada.delete(`/api/ai/conversations/${conversationId}`)).status).toBe(200);
    expect((await ada.get(`/api/ai/conversations/${conversationId}`)).status).toBe(404);
    expect(t.ctx.db.get('SELECT 1 FROM ai_messages WHERE conversation_id = ?', conversationId)).toBeUndefined();
  });

  it('pages the conversation list, newest first', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    for (const message of ['one', 'two', 'three']) await chat(ada, { message });
    const first = (await ada.get<Page<CoachConversation>>('/api/ai/conversations', { query: { limit: 2 } })).data;
    expect(first.items.map((conversation) => conversation.title)).toEqual(['three', 'two']);
    expect(first.nextCursor).not.toBeNull();
    const second = (await ada.get<Page<CoachConversation>>('/api/ai/conversations', { query: { limit: 2, cursor: first.nextCursor ?? '' } })).data;
    expect(second.items.map((conversation) => conversation.title)).toEqual(['one']);
    expect(second.nextCursor).toBeNull();
  });

  it('applies lesson access rules to lesson conversations', async () => {
    const free = await t.signUp();
    const locked = await chat(free, { message: 'Explain this', lessonId: FIXTURE.proLesson });
    expect(locked.status).toBe(402);
    expect(JSON.parse(locked.text)).toMatchObject({ error: { code: 'upgrade_required', details: { requiredTier: 'pro' } } });
    expect((await chat(free, { message: 'Explain this', lessonId: 'offers/does-not-exist' })).status).toBe(404);
    expect(fake.calls).toHaveLength(0);

    const pro = await t.signUp({ tier: 'pro' });
    const open = await chat(pro, { message: 'Explain this', lessonId: FIXTURE.proLesson });
    expect(open.status).toBe(200);
    // After a downgrade the lesson is locked again, and so is the conversation grounded in it.
    pro.update({ tier: 'free' });
    const conversationId = (open.events[0]?.data as CoachStartEvent).conversation.id;
    expect((await chat(pro, { message: 'More', conversationId })).status).toBe(402);
  });
});

describe('credits', () => {
  it('tops the balance up to the plan allowance once a new month starts, lazily', async () => {
    const ada = await t.signUp({ tier: 'pro', aiCredits: 600 });
    // First contact records the current month and changes nothing.
    expect((await ada.get<AiStatus>('/api/ai/status')).data.credits).toMatchObject({ balance: 600, monthlyAllowance: 600 });
    expect(t.ctx.db.get<{ period: string }>('SELECT period FROM ai_credit_periods WHERE user_id = ?', ada.id)?.period).toBe(periodOf(new Date()));

    ada.update({ aiCredits: 40 });
    expect((await ada.get<AiStatus>('/api/ai/status')).data.credits.balance).toBe(40);

    // A month passes.
    t.ctx.db.run("UPDATE ai_credit_periods SET period = '2020-01' WHERE user_id = ?", ada.id);
    const status = (await ada.get<AiStatus>('/api/ai/status')).data;
    expect(status.credits.balance).toBe(600);
    expect(new Date(status.credits.nextTopUpAt).getTime()).toBeGreaterThan(Date.now());
    expect(ada.fresh().aiCredits).toBe(600);
    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([{ kind: 'monthly_topup', delta: 560, balanceAfter: 600 }]);

    // Only once per month.
    ada.update({ aiCredits: 10 });
    expect((await ada.get<AiStatus>('/api/ai/status')).data.credits.balance).toBe(10);
  });

  it('keeps credits above the allowance at the monthly top-up', async () => {
    const ada = await t.signUp({ aiCredits: 500 });
    await ada.get('/api/ai/status');
    t.ctx.db.run("UPDATE ai_credit_periods SET period = '2020-01' WHERE user_id = ?", ada.id);
    expect((await ada.get<AiStatus>('/api/ai/status')).data.credits.balance).toBe(500);
    expect((await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toEqual([]);
  });

  it('adds the rest of the new allowance at once when the plan goes up, and nothing when it goes down', async () => {
    const ada = await t.signUp({ aiCredits: 3 });
    t.ctx.users.setTier(ada.id, 'pro', { source: 'billing' });
    await t.settled();
    // Free gave 25 this month; Pro gives 600: the other 575 arrive now, whatever is left of the 25.
    expect(ada.fresh().aiCredits).toBe(578);
    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([{ kind: 'plan_change', delta: 575, balanceAfter: 578, note: 'Plan changed to Pro: 575 credits added' }]);
    expect((await ada.get<AiStatus>('/api/ai/status')).data).toMatchObject({ toolsAccess: true, tier: 'pro' });

    // A downgrade takes nothing away and adds nothing.
    t.ctx.users.setTier(ada.id, 'free', { source: 'billing' });
    await t.settled();
    expect(ada.fresh().aiCredits).toBe(578);
    expect((await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toHaveLength(1);
  });

  it('does not add credits twice when a member switches plans back and forth within a month', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    await ada.get('/api/ai/status');
    const spendAll = (): void => void t.ctx.users.setCredits(ada.id, 0);
    // The new balance is there as soon as the plan has changed: whoever changed it can read it back at once.
    const move = (tier: 'free' | 'pro' | 'elite'): number => t.ctx.users.setTier(ada.id, tier, { source: 'billing' }) && ada.fresh().aiCredits;

    spendAll();
    expect(move('elite')).toBe(2400);
    // Round trips through the billing portal: every one of them used to refill the balance.
    for (let round = 0; round < 3; round++) {
      spendAll();
      expect(move('pro')).toBe(0);
      expect(move('elite')).toBe(0);
    }
    expect(move('free')).toBe(0);
    expect(move('elite')).toBe(0);

    // In all, the month gave this member the Elite allowance once: 600 with Pro, 2,400 more with Elite.
    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger.map((entry) => [entry.kind, entry.delta])).toEqual([['plan_change', 2400]]);

    // The next month starts from the plan they are on then.
    t.ctx.db.run("UPDATE ai_credit_periods SET period = '2020-01' WHERE user_id = ?", ada.id);
    expect((await ada.get<AiStatus>('/api/ai/status')).data.credits.balance).toBe(3000);
    spendAll();
    expect(move('pro')).toBe(0);
    expect(move('elite')).toBe(0);
  });

  it('decides alone what a plan change adds, even when the module that changed the plan wrote the allowance itself', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    await ada.get('/api/ai/status');
    /** What billing and the admin area do on a move up: the tier and max(balance, allowance) in one write, then the announcement. */
    const outsideUpgrade = (member: { id: string; fresh(): { aiCredits: number } }, tier: 'pro' | 'elite'): number => {
      const before = member.fresh().aiCredits;
      const allowance = planFor(tier).monthlyAiCredits;
      const after = t.ctx.users.setTier(member.id, tier, { source: 'billing', aiCredits: Math.max(before, allowance) }).aiCredits;
      if (after !== before) t.ctx.bus.emit('credits.adjusted', { userId: member.id, delta: after - before, balance: after, reason: 'plan_change', note: `Plan changed: topped up to ${allowance}` });
      // Read back in the same breath, as the sign-up and redeem routes do.
      return member.fresh().aiCredits;
    };

    t.ctx.users.setCredits(ada.id, 100);
    // Not 3,000 (the outside write) and not 3,000 + 2,400 (both): the 100 left plus the 2,400 Elite adds to Pro.
    expect(outsideUpgrade(ada, 'elite')).toBe(2500);
    t.ctx.users.setCredits(ada.id, 0);
    t.ctx.users.setTier(ada.id, 'pro', { source: 'billing' });
    expect(outsideUpgrade(ada, 'elite')).toBe(0);
    // The same write again without a plan change to go with it is simply taken back.
    expect(outsideUpgrade(ada, 'elite')).toBe(0);

    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([{ kind: 'plan_change', delta: 2400, balanceAfter: 2500, note: 'Plan changed to Elite: 2,400 credits added' }]);

    // A new member who signs up with a plan code: free for an instant, then Pro, read back at once.
    const bo = await t.signUp();
    expect(outsideUpgrade(bo, 'pro')).toBe(600);
    expect((await bo.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toMatchObject([{ kind: 'plan_change', delta: 575, balanceAfter: 600 }]);

    // In a month whose top-up is still due, the move up is that top-up: to the new allowance, once.
    const cy = await t.signUp({ tier: 'pro', aiCredits: 40 });
    await cy.get('/api/ai/status');
    t.ctx.db.run("UPDATE ai_credit_periods SET period = '2020-01' WHERE user_id = ?", cy.id);
    expect(outsideUpgrade(cy, 'elite')).toBe(3000);
    expect((await cy.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toMatchObject([{ kind: 'monthly_topup', delta: 2960, balanceAfter: 3000 }]);
    t.ctx.users.setCredits(cy.id, 0);
    t.ctx.users.setTier(cy.id, 'pro', { source: 'billing' });
    expect(outsideUpgrade(cy, 'elite')).toBe(0);
  });

  it('gives a member who changes plan before their first AI request the difference between the two plans', async () => {
    const ada = await t.signUp();
    t.ctx.users.setTier(ada.id, 'elite', { source: 'admin' });
    await t.settled();
    expect(ada.fresh().aiCredits).toBe(3000);
    expect(t.ctx.db.get('SELECT period, granted FROM ai_credit_periods WHERE user_id = ?', ada.id)).toEqual({ period: periodOf(new Date()), granted: 3000 });
  });

  it('applies the monthly top-up when the plan changes before the first AI request of a new month', async () => {
    const ada = await t.signUp({ tier: 'pro', aiCredits: 40 });
    await ada.get('/api/ai/status');
    t.ctx.db.run("UPDATE ai_credit_periods SET period = '2020-01' WHERE user_id = ?", ada.id);
    t.ctx.users.setTier(ada.id, 'elite', { source: 'billing' });
    await t.settled();
    expect(ada.fresh().aiCredits).toBe(3000);
    expect((await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toMatchObject([{ kind: 'monthly_topup', delta: 2960, balanceAfter: 3000 }]);

    // A row written before the month's grant was remembered: the plan held until now stands in for it.
    const bo = await t.signUp({ tier: 'pro', aiCredits: 10 });
    await bo.get('/api/ai/status');
    t.ctx.db.run('UPDATE ai_credit_periods SET granted = NULL WHERE user_id = ?', bo.id);
    t.ctx.users.setTier(bo.id, 'elite', { source: 'billing' });
    await t.settled();
    expect(bo.fresh().aiCredits).toBe(2410);
  });

  it('writes an admin correction of a balance into the ledger', async () => {
    const ada = await t.signUp({ aiCredits: 25 });
    t.ctx.users.setCredits(ada.id, 150);
    t.ctx.bus.emit('credits.adjusted', { userId: ada.id, delta: 125, balance: 150, reason: 'admin', note: 'Balance set to 150 by an admin' });
    // Nothing changed, or nobody there: nothing is written.
    t.ctx.bus.emit('credits.adjusted', { userId: ada.id, delta: 0, balance: 150, reason: 'admin', note: 'No change' });
    t.ctx.bus.emit('credits.adjusted', { userId: 'nobody', delta: 5, balance: 5, reason: 'admin', note: 'No member' });
    await t.settled();

    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([{ kind: 'admin_grant', delta: 125, balanceAfter: 150, note: 'Balance set to 150 by an admin' }]);
    expect(ada.fresh().aiCredits).toBe(150);
  });

  it('lets an admin grant credits by handle or email', async () => {
    const admin = await t.signUp({ role: 'admin' });
    const ada = await t.signUp({ aiCredits: 5 });
    const byHandle = await admin.post<GrantCreditsResult>('/api/ai/admin/credits', { member: `@${ada.handle}`, amount: 100, note: 'Workshop prize' });
    expect(byHandle.data).toEqual({ handle: ada.handle, name: 'Member 2', granted: 100, balance: 105 });
    const byEmail = await admin.post<GrantCreditsResult>('/api/ai/admin/credits', { member: ada.email, amount: '20' });
    expect(byEmail.data.balance).toBe(125);
    expect(ada.fresh().aiCredits).toBe(125);
    const ledger = (await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items;
    expect(ledger).toMatchObject([
      { kind: 'admin_grant', delta: 20, balanceAfter: 125, note: 'Granted by an admin' },
      { kind: 'admin_grant', delta: 100, balanceAfter: 105, note: 'Granted by an admin: Workshop prize' },
    ]);

    const unknown = await admin.post('/api/ai/admin/credits', { member: 'nobody_here', amount: 5 });
    expect(unknown.status).toBe(404);
    expect((await admin.post('/api/ai/admin/credits', { member: ada.handle, amount: 0 })).status).toBe(400);
    expect((await admin.post('/api/ai/admin/credits', { member: ada.handle, amount: -5 })).status).toBe(400);
  });

  it('reports usage by day and by feature', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({ text: 'One.', usage: { input: 1000, output: 500 } });
    await chat(ada, { message: 'First' });
    fake.reply({ text: JSON.stringify(GOOD_OFFER), usage: { input: 2000, output: 1000 } });
    await toolResult(ada, 'offer-grader', OFFER_INPUT);

    const usage = (await ada.get<AiUsageSummary>('/api/ai/usage', { query: { days: 7 } })).data;
    expect(usage.days).toHaveLength(7);
    expect(usage.days.at(-1)).toMatchObject({ date: new Date().toISOString().slice(0, 10), requests: 2, credits: 5, inputTokens: 3000, outputTokens: 1500 });
    expect(usage.days.slice(0, 6).every((day) => day.requests === 0)).toBe(true);
    expect(usage.totals).toEqual({ requests: 2, credits: 5, inputTokens: 3000, outputTokens: 1500, ownKeyRequests: 0 });
    expect(usage.byFeature).toEqual(expect.arrayContaining([{ feature: 'coach', requests: 1, credits: 2 }, { feature: 'offer-grader', requests: 1, credits: 3 }]));
    expect((await ada.get('/api/ai/usage', { query: { days: 500 } })).status).toBe(400);

    expect(t.ctx.stats.collect().ai).toEqual({ conversations: 1, requestsLast30Days: 2, creditsSpentLast30Days: 5, toolRunsLast30Days: 1, ownKeys: 0 });
  });
});

describe('reservations', () => {
  const opus = aiModel('claude-opus-5-6');
  /** A reply that uses every token it was allowed, and stays open until the gate opens. */
  const greedy =
    (until: Promise<void>) =>
    (call: FakeCall): FakeReply => ({ text: 'A very long answer', stopReason: 'max_tokens', usage: { input: 900, output: call.body.max_tokens }, until });
  /** What the API billed for one greedy call, in credits. */
  const billed = (call: FakeCall): number => creditsForUsage({ inputTokens: 900, outputTokens: call.body.max_tokens, cacheReadTokens: 0, cacheWriteTokens: 0 }, opus);

  it('lets parallel requests spend a balance only once', async () => {
    const ada = await t.signUp({ aiCredits: 25 });
    const hold = gate();
    for (let n = 0; n < 10; n++) fake.reply(greedy(hold.opened));

    // Ten new conversations at once: no conversation lock applies, each would get the whole balance as its budget.
    const pending = Array.from({ length: 10 }, (_, n) => chat(ada, { message: `Write me a very long launch plan, version ${n}` }));
    await eventually(() => fake.calls.length >= 1);
    await new Promise((resolve) => setTimeout(resolve, 30));
    hold.open();
    const results = await Promise.all(pending);

    // One request reached the API; the balance was set aside for it, so the others were turned away.
    expect(fake.calls).toHaveLength(1);
    const refused = results.filter((result) => result.status !== 200);
    expect(refused).toHaveLength(9);
    for (const result of refused) {
      expect(result.status).toBe(409);
      expect(JSON.parse(result.text)).toMatchObject({ ok: false, error: { code: 'conflict', details: { balance: 25 } } });
    }
    const done = doneOf(results.find((result) => result.status === 200)?.events ?? []);
    const cost = billed(fake.calls[0] as FakeCall);
    expect(cost).toBeLessThanOrEqual(25);
    expect(done.credits).toEqual({ charged: cost, balance: 25 - cost });
    expect(ada.fresh().aiCredits).toBe(25 - cost);
    // Only the one accepted turn was stored.
    expect((await ada.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toHaveLength(1);
    // Nothing is held any more: what is refused now is refused for the balance, not for a reservation.
    expect((await chat(ada, { message: 'One more' })).status).toBe(402);
  });

  it('charges every accepted parallel request in full and never more than the balance in all', async () => {
    const ada = await t.signUp({ tier: 'pro', aiCredits: 100 });
    const hold = gate();
    for (let n = 0; n < 10; n++) fake.reply(greedy(hold.opened));

    const pending = Array.from({ length: 10 }, (_, n) => chat(ada, { message: `Write me a very long launch plan, version ${n}` }));
    await eventually(() => fake.calls.length >= 2);
    await new Promise((resolve) => setTimeout(resolve, 30));
    hold.open();
    const results = await Promise.all(pending);

    const accepted = results.filter((result) => result.status === 200).map((result) => doneOf(result.events));
    expect(accepted.length).toBe(fake.calls.length);
    expect(accepted.length).toBeGreaterThanOrEqual(2);
    expect(accepted.length).toBeLessThan(10);
    // What the API billed is what was charged: nothing was written off, and the balance covered all of it.
    const total = fake.calls.reduce((sum, call) => sum + billed(call), 0);
    expect(total).toBeLessThanOrEqual(100);
    expect(accepted.reduce((sum, done) => sum + done.credits.charged, 0)).toBe(total);
    expect(ada.fresh().aiCredits).toBe(100 - total);
    // Each budget was sized from what the earlier requests had left free.
    const worst = fake.calls.reduce((sum, call) => sum + creditsForCost(worstCaseNanoUsd(0, call.body.max_tokens, opus)), 0);
    expect(worst).toBeLessThanOrEqual(100);
  });

  it('counts a tool run in flight against the coach, and the other way round', async () => {
    const ada = await t.signUp({ tier: 'pro', aiCredits: 34 });
    const hold = gate();
    fake.reply({ text: JSON.stringify(GOOD_OFFER), usage: { input: 2000, output: 1000 }, until: hold.opened });
    const tool = runTool(ada, 'offer-grader', OFFER_INPUT);
    await eventually(() => fake.calls.length === 1);

    const blocked = await chat(ada, { message: 'Meanwhile, a question' });
    expect(blocked.status).toBe(409);
    expect(JSON.parse(blocked.text).error.message).toMatch(/still running/);
    expect((await runTool(ada, 'hook-lab', { topic: 'Why welcome emails waste attention', platform: 'email_subject' })).status).toBe(409);
    expect(fake.calls).toHaveLength(1);

    hold.open();
    expect((await tool).result?.credits).toEqual({ charged: 3, balance: 31 });
    fake.reply({ text: 'Now there is room.' });
    expect(doneOf((await chat(ada, { message: 'Meanwhile, a question' })).events).message.content).toBe('Now there is room.');
  });

  it('gives the hold back when the request fails, is stopped or breaks', async () => {
    const ada = await t.signUp({ aiCredits: 25 });
    const maxTokensOfNextChat = async (reply: Parameters<FakeAnthropic['reply']>[0]): Promise<number> => {
      fake.reply(reply);
      await chat(ada, { message: 'Hello' });
      return fake.calls.at(-1)?.body.max_tokens ?? 0;
    };
    const full = await maxTokensOfNextChat({ error: fakeErrors.overloaded() });
    expect(full).toBeGreaterThan(10_000);
    // The API failed, then our own code did: each time the next request gets the whole balance again.
    expect(await maxTokensOfNextChat({ error: new Error('a bug on our side') })).toBe(full);
    expect(await maxTokensOfNextChat({ error: fakeErrors.connection() })).toBe(full);
    expect(ada.fresh().aiCredits).toBe(25);

    // A reply the member stops is settled for what it used, and the rest of the hold is free again.
    fake.reply({ text: ['Part of an answer'], hang: true, usage: { input: 1000 } });
    const res = await ada.raw('POST', '/api/ai/chat', { body: { message: 'Tell me everything' } });
    const reader = res.body?.getReader();
    if (!reader) throw new Error('expected a stream');
    const decoder = new TextDecoder();
    let received = '';
    while (!received.includes('event: delta')) received += decoder.decode((await reader.read()).value, { stream: true });
    await reader.cancel();
    await fake.untilAborted();
    await eventually(() => ada.fresh().aiCredits === 24);
    fake.reply({ text: 'Carrying on.' });
    const next = await chat(ada, { message: 'Hello again' });
    expect(doneOf(next.events).message.content).toBe('Carrying on.');
    expect(fake.calls.at(-1)?.body.max_tokens).toBeGreaterThan(10_000);
  });

  it('charges a reply stopped while the model was still thinking for the time it spent generating', async () => {
    let clock = 1_000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const stoppedAfter = async (seconds: number): Promise<Awaited<ReturnType<typeof runModel>>> => {
      const controller = new AbortController();
      // No text at all: the model is reasoning, which the API bills as output tokens but reports only at the end.
      fake.reply({ hang: true, usage: { input: 2000 } });
      const pending = runModel({
        client: fake.factory(PLATFORM_KEY),
        model: 'claude-opus-5-6',
        maxTokens: 16_000,
        effort: 'medium',
        system: [{ type: 'text', text: 'You are a coach.' }],
        messages: [{ role: 'user', content: 'Think hard about this.' }],
        signal: controller.signal,
        connection: 'platform',
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      clock += seconds * 1000;
      controller.abort();
      return pending;
    };

    const result = await stoppedAfter(30);
    expect(result).toMatchObject({ cancelled: true, stopReason: 'cancelled', text: '', usage: { inputTokens: 2000, outputTokens: 30 * CANCELLED_TOKENS_PER_SECOND } });
    // 2,000 prompt tokens (0.8 cents) and 3,000 estimated reply tokens (6 cents): 7 credits, where it used to be 1.
    expect(creditsForCost(result.costNanoUsd)).toBe(7);
    // The estimate never exceeds what the request was allowed to generate.
    expect((await stoppedAfter(3600)).usage.outputTokens).toBe(16_000);
  });

  it('estimates dense scripts high enough to keep a reply inside the balance', async () => {
    expect(estimateTokens('a'.repeat(300))).toBe(100);
    expect(estimateTokens('ж'.repeat(100))).toBe(100);
    expect(estimateTokens('あ'.repeat(100))).toBe(200);
    expect(estimateTokens('漢字 and text')).toBe(4 + 3);

    // 6,000 Japanese characters are about 9,000 prompt tokens: more than 5 credits can pay for on Opus.
    const ada = await t.signUp({ aiCredits: 5 });
    const res = await chat(ada, { message: 'あ'.repeat(6000) });
    expect(res.status).toBe(402);
    expect(fake.calls).toHaveLength(0);
    // The same length in English fits.
    fake.reply({ text: 'Fine.' });
    expect((await chat(ada, { message: 'a'.repeat(6000) })).status).toBe(200);
  });
});

describe('streams', () => {
  it('keeps the connection alive while the model is silent, for the coach and for tools', async () => {
    await t.close();
    fake = createFakeAnthropic();
    t = createTestApp({ modules: [createAiModule({ clientFactory: fake.factory, keepAliveMs: 5 })], anthropicApiKey: PLATFORM_KEY });
    const ada = await t.signUp({ tier: 'pro' });
    const quiet = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60));

    fake.reply({ text: 'Done thinking.', until: quiet() });
    const coach = await ada.raw('POST', '/api/ai/chat', { body: { message: 'Take your time' } });
    expect(coach.headers.get('x-accel-buffering')).toBe('no');
    const coachText = await coach.text();
    // Comment lines between the start event and the reply: what an idle timeout of a proxy needs to see.
    expect(coachText).toMatch(/event: start[\s\S]*\n: ping\n\n[\s\S]*event: delta|event: start[\s\S]*event: delta[\s\S]*\n: ping\n\n[\s\S]*event: done/);
    expect(parseSse(coachText).map((event) => event.event)).toEqual(['start', 'delta', 'done']);

    fake.reply({ text: JSON.stringify(GOOD_OFFER), until: quiet() });
    const tool = await runTool(ada, 'offer-grader', OFFER_INPUT);
    expect(tool.headers.get('x-accel-buffering')).toBe('no');
    expect(tool.text).toMatch(/event: start[\s\S]*\n: ping\n\n[\s\S]*event: done/);
    expect(tool.result?.run.output).toEqual(GOOD_OFFER);
  });

  it('never puts the text of an internal failure on the wire', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({ error: new Error('SQLITE_CONSTRAINT: FOREIGN KEY constraint failed at /srv/data/guild.db') });
    const coach = await chat(ada, { message: 'Hello' });
    expect(coach.text).not.toMatch(/SQLITE|guild\.db/);
    expect(coach.events.map((event) => event.event)).toEqual(['start', 'error']);
    expect(coach.events[1]?.data).toEqual({ code: 'internal', message: 'Something went wrong on our side. Please try again.' });
    // The turn was taken out again and nothing was charged.
    expect((await ada.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toEqual([]);
    expect(ada.fresh().aiCredits).toBe(600);

    fake.reply({ error: new TypeError('Cannot read properties of undefined (reading "secret")') });
    const tool = await runTool(ada, 'offer-grader', OFFER_INPUT);
    expect(tool.text).not.toMatch(/Cannot read|secret/);
    expect(tool.events.map((event) => event.event)).toEqual(['start', 'error']);
    expect(tool.error).toEqual({ code: 'internal', message: 'Something went wrong on our side. Please try again.' });
  });

  it('tells the member what an empty reply cost instead of charging it silently', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    // The model thought (800 billed output tokens) and wrote nothing.
    fake.reply({ usage: { input: 1000, output: 800 } });
    const res = await chat(ada, { message: 'Hello?' });
    expect(res.events.map((event) => event.event)).toEqual(['start', 'error']);
    expect(res.events[1]?.data).toEqual({
      code: 'ai_error',
      message: 'The coach came back with an empty reply. The attempt used 2 AI credits. Please try again.',
      details: { reason: 'provider', connection: 'platform', charged: 2, balance: 598 },
    });
    expect(ada.fresh().aiCredits).toBe(598);
    expect((await ada.get<Page<CreditLedgerEntry>>('/api/ai/credits/ledger')).data.items).toMatchObject([{ kind: 'usage', delta: -2, balanceAfter: 598 }]);
    expect((await ada.get<Page<CoachConversation>>('/api/ai/conversations')).data.items).toEqual([]);

    // On an own key nothing was charged, and the message does not claim otherwise.
    const bo = await t.signUp();
    await bo.put('/api/ai/key', { apiKey: OWN_KEY });
    fake.reply({ text: '   ' });
    const own = await chat(bo, { message: 'Hello?' });
    expect(own.events.at(-1)).toMatchObject({ event: 'error', data: { message: 'The coach came back with an empty reply. Please try again.', details: { charged: 0 } } });
  });
});

describe('the audit trail', () => {
  it('announces credit grants and changes to the community key and model as staff actions, without the key', async () => {
    const actions: DomainEvents['admin.action'][] = [];
    t.ctx.bus.on('admin.action', (event) => void actions.push(event));
    const admin = await t.signUp({ role: 'admin', name: 'Boss', handle: 'boss' });
    const ada = await t.signUp({ name: 'Ada', handle: 'ada', aiCredits: 5 });

    await admin.put('/api/ai/admin/connection', { apiKey: OWN_KEY });
    await admin.put('/api/ai/admin/model', { model: 'claude-fable-5-2' });
    // Saving the model that is already in use changes nothing and is not an action.
    await admin.put('/api/ai/admin/model', { model: 'claude-fable-5-2' });
    await admin.post('/api/ai/admin/credits', { member: '@ada', amount: 1500, note: 'Workshop prize' });
    await admin.delete('/api/ai/admin/connection');
    // Nothing saved any more: removing again is not an action either.
    await admin.delete('/api/ai/admin/connection');

    expect(actions).toEqual([
      { actorId: admin.id, action: 'ai.platform_key_saved', targetType: null, targetId: null, summary: 'Boss (@boss) saved a new API key for the community AI connection' },
      { actorId: admin.id, action: 'ai.model_changed', targetType: null, targetId: null, summary: 'Boss (@boss) changed the community AI model from Claude Opus 5.6 to Claude Fable 5.2' },
      {
        actorId: admin.id,
        action: 'ai.credits_granted',
        targetType: 'user',
        targetId: ada.id,
        summary: 'Boss (@boss) granted 1,500 AI credits to Ada (@ada) (Workshop prize); the balance is now 1,505',
      },
      {
        actorId: admin.id,
        action: 'ai.platform_key_removed',
        targetType: null,
        targetId: null,
        summary: 'Boss (@boss) removed the saved API key of the community AI connection; the key from the server environment is in use again',
      },
    ]);
    expect(JSON.stringify(actions)).not.toMatch(/sk-ant|OWNK/);

    // A refused request is not an action: a member cannot grant, and a rejected key is not saved.
    fake.rejectKey(BAD_KEY);
    await admin.put('/api/ai/admin/connection', { apiKey: BAD_KEY });
    await ada.post('/api/ai/admin/credits', { member: '@ada', amount: 5 });
    await admin.post('/api/ai/admin/credits', { member: '@nobody_here', amount: 5 });
    expect(actions).toHaveLength(4);
  });
});

describe('a closed account', () => {
  it("keeps none of the member's own AI data", async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const bo = await t.signUp({ tier: 'pro' });
    for (const member of [ada, bo]) {
      await member.put('/api/ai/key', { apiKey: OWN_KEY });
      fake.reply({ text: 'An answer.' });
      await chat(member, { message: 'A question about my business' });
      fake.reply({ text: JSON.stringify(GOOD_OFFER) });
      await toolResult(member, 'offer-grader', OFFER_INPUT);
    }
    const count = (table: string, userId: string): number => t.ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`, userId)?.n ?? 0;

    t.ctx.bus.emit('user.deleted', { userId: ada.id });
    await t.settled();
    expect([count('ai_user_keys', ada.id), count('ai_conversations', ada.id), count('ai_tool_runs', ada.id)]).toEqual([0, 0, 0]);
    // The community's own records of what was used stay, and nobody else is touched.
    expect(count('ai_usage', ada.id)).toBe(2);
    expect([count('ai_user_keys', bo.id), count('ai_conversations', bo.id), count('ai_tool_runs', bo.id)]).toEqual([1, 1, 1]);
  });
});

describe('tools', () => {
  it('returns a validated, structured result and stores the run', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    fake.reply({ text: JSON.stringify(GOOD_OFFER), usage: { input: 2000, output: 1000 } });
    const run = await runTool<'offer-grader'>(ada, 'offer-grader', OFFER_INPUT);
    // The answer is a stream that proxies pass on as it is written: a start event, then the stored result.
    expect(run.status).toBe(200);
    expect(run.headers.get('content-type')).toContain('text/event-stream');
    expect(run.headers.get('x-accel-buffering')).toBe('no');
    expect(run.events.map((event) => event.event)).toEqual(['start', 'done']);
    expect(run.events[0]?.data).toEqual({ toolId: 'offer-grader', connection: 'platform', model: 'claude-opus-5-6' });
    const res = { data: run.result as AiToolRunResult<'offer-grader'> };
    expect(res.data).toMatchObject({
      connection: 'platform',
      model: 'claude-opus-5-6',
      credits: { charged: 3, balance: 597 },
      run: { toolId: 'offer-grader', credits: 3, demo: false, input: { ...OFFER_INPUT, price: '' }, output: GOOD_OFFER },
    });

    // The request asks for JSON that matches the schema, streams, and carries the member's text as fenced material.
    const body = fake.calls[0]?.body;
    expect(body).toMatchObject({ model: 'claude-opus-5-6', thinking: { type: 'adaptive' }, fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema' } } });
    const format = body?.output_config?.format as { schema: { properties: Record<string, unknown> } } | undefined;
    expect(Object.keys(format?.schema.properties ?? {})).toEqual(['summary', 'levers', 'bottleneck', 'fixes', 'rewrittenOffer', 'caveats']);
    expect(body?.messages).toHaveLength(1);
    expect(body?.messages[0]?.content).toContain('<offer>');
    expect(systemTexts()[1]).toMatch(/value equation/);

    const runs = (await ada.get<Page<AiToolRun>>('/api/ai/tools/offer-grader/runs')).data.items;
    expect(runs.map((run) => run.id)).toEqual([res.data.run.id]);
    expect((await ada.get<AiToolRun>(`/api/ai/tools/runs/${res.data.run.id}`)).data.output).toEqual(GOOD_OFFER);

    const bo = await t.signUp({ tier: 'pro' });
    expect((await bo.get(`/api/ai/tools/runs/${res.data.run.id}`)).status).toBe(404);
    expect((await bo.delete(`/api/ai/tools/runs/${res.data.run.id}`)).status).toBe(404);
    expect((await bo.get<Page<AiToolRun>>('/api/ai/tools/offer-grader/runs')).data.items).toEqual([]);
    expect((await ada.delete(`/api/ai/tools/runs/${res.data.run.id}`)).status).toBe(200);
    expect((await ada.get(`/api/ai/tools/runs/${res.data.run.id}`)).status).toBe(404);
  });

  it('needs the Pro plan or an own key', async () => {
    const free = await t.signUp();
    expect((await t.anon.post('/api/ai/tools/offer-grader/run', OFFER_INPUT)).status).toBe(401);
    expect((await t.anon.get('/api/ai/tools/offer-grader/runs')).status).toBe(401);
    const locked = await free.post('/api/ai/tools/offer-grader/run', OFFER_INPUT);
    expect(locked.status).toBe(402);
    expect(locked.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
    expect(fake.calls).toHaveLength(0);

    await free.put('/api/ai/key', { apiKey: OWN_KEY });
    fake.reply({ text: JSON.stringify(GOOD_OFFER) });
    const own = await toolResult(free, 'offer-grader', OFFER_INPUT);
    expect(own).toMatchObject({ connection: 'own', credits: { charged: 0 } });
    expect(free.fresh().aiCredits).toBe(planFor('free').monthlyAiCredits);
  });

  it('validates input and unknown tools before spending anything', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const short = await ada.post('/api/ai/tools/offer-grader/run', { offer: 'too short' });
    expect(short.status).toBe(400);
    expect(short.error?.details).toMatchObject([{ path: ['offer'] }]);
    expect((await ada.post('/api/ai/tools/hook-lab/run', { topic: 'Welcome emails for new subscribers', platform: 'carrier_pigeon' })).status).toBe(400);
    expect((await ada.post('/api/ai/tools/not-a-tool/run', {})).status).toBe(404);
    expect((await ada.get('/api/ai/tools/not-a-tool/runs')).status).toBe(404);
    expect(fake.calls).toHaveLength(0);

    const broke = await t.signUp({ tier: 'pro', aiCredits: 1 });
    const res = await broke.post('/api/ai/tools/offer-grader/run', OFFER_INPUT);
    expect(res.status).toBe(402);
    expect(res.error?.code).toBe('insufficient_credits');
    expect(fake.calls).toHaveLength(0);
  });

  it('checks stop_reason and the schema before trusting the output', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const attempts: [Parameters<FakeAnthropic['reply']>[0], string][] = [
      [{ text: '{"summary": "cut off', stopReason: 'max_tokens' }, 'truncated'],
      [{ text: '', stopReason: 'refusal' }, 'refused'],
      [{ text: '{"summary": "half', stopReason: 'schema_enforcement_failed' }, 'invalid_output'],
      [{ text: 'not json at all' }, 'invalid_output'],
      [{ text: JSON.stringify({ ...GOOD_OFFER, levers: GOOD_OFFER.levers.slice(0, 3) }) }, 'invalid_output'],
      [{ text: JSON.stringify({ ...GOOD_OFFER, bottleneck: { lever: 'price', why: 'x' } }) }, 'invalid_output'],
    ];
    for (const [reply, reason] of attempts) {
      fake.reply(reply);
      const before = ada.fresh().aiCredits;
      const res = await runTool(ada, 'offer-grader', OFFER_INPUT);
      expect(res.events.map((event) => event.event), reason).toEqual(['start', 'error']);
      // The failure says what the attempt cost, so the member is not surprised by the charge.
      expect(res.error).toMatchObject({ code: 'ai_error', details: { reason, connection: 'platform', charged: 2, balance: before - 2 } });
    }
    expect((await ada.get<Page<AiToolRun>>('/api/ai/tools/offer-grader/runs')).data.items).toEqual([]);
    // The API billed for every attempt, so every attempt was charged and logged.
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ai_usage WHERE user_id = ?', ada.id)?.n).toBe(attempts.length);
    expect(ada.fresh().aiCredits).toBe(600 - attempts.length * 2);

    fake.reply({ error: fakeErrors.rateLimit() });
    const limited = await runTool(ada, 'offer-grader', OFFER_INPUT);
    expect(limited.error).toMatchObject({ code: 'rate_limited', details: { reason: 'provider', retryAfterSeconds: 7 } });
    // A failed request costs nothing and holds nothing back.
    expect(ada.fresh().aiCredits).toBe(600 - attempts.length * 2);
    fake.reply({ text: JSON.stringify(GOOD_OFFER) });
    expect((await toolResult(ada, 'offer-grader', OFFER_INPUT)).run.output).toEqual(GOOD_OFFER);
    expect(fake.calls.at(-1)?.body.max_tokens).toBe(16_000);
  });

  it('runs Hook Lab and Copy Critique with their own schemas and instructions', async () => {
    const ada = await t.signUp({ tier: 'pro' });
    const hooks = {
      groups: [{ angle: 'Mistake to avoid', whenItFits: 'When they already send one.', hooks: [{ text: 'Your welcome email is doing one job too few', note: 'Opens a gap.' }] }],
      bestBet: { text: 'Your welcome email is doing one job too few', reason: 'Specific.' },
      testingTip: 'Split the list in two.',
    };
    fake.reply({ text: JSON.stringify(hooks) });
    const hookRun = { data: await toolResult(ada, 'hook-lab', { topic: 'Why welcome emails waste attention', platform: 'email_subject' }) };
    expect(hookRun.data.run).toMatchObject({ toolId: 'hook-lab', output: hooks, input: { tone: 'plain', audience: '' } });
    expect(systemTexts(0)[1]).toMatch(/write hooks/i);
    expect(fake.calls[0]?.body.messages[0]?.content).toContain('Platform: Email subject line');

    const critique = {
      verdict: 'Clear offer, vague proof.',
      strengths: ['Plain language'],
      notes: [{ quote: 'the best coffee', issue: 'Unsupported claim', why: 'Readers discount it.', suggestion: 'Say what makes it fresh.', severity: 'high' }],
      rewrite: 'Fresh beans, roast date on every bag.',
      changes: ['Replaced the superlative with a fact to fill in.'],
    };
    fake.reply({ text: JSON.stringify(critique) });
    const critiqueRun = {
      data: await toolResult(ada, 'copy-critique', { copy: 'We sell the best coffee in the world. Sign up today and never run out again.', format: 'landing_page' }),
    };
    expect(critiqueRun.data.run.output).toEqual(critique);
    const format = fake.calls[1]?.body.output_config?.format as { schema: { properties: Record<string, unknown> } } | undefined;
    expect(Object.keys(format?.schema.properties ?? {})).toEqual(['verdict', 'strengths', 'notes', 'rewrite', 'changes']);
  });

  it('builds a lesson action plan from a lesson the member can open', async () => {
    const free = await t.signUp();
    await free.put('/api/ai/key', { apiKey: OWN_KEY });
    const pro = await t.signUp({ tier: 'pro' });
    const plan = {
      goal: 'Ship a guarantee.',
      successMetric: 'Refund requests per 100 orders.',
      steps: [{ title: 'Draft it', detail: 'Write the terms.', timeEstimate: '30 minutes', doneWhen: 'The terms fit in two sentences.' }],
      firstStep: 'List what you can afford to refund.',
      risks: [{ risk: 'Abuse', mitigation: 'Set a time limit.' }],
      assumptions: [],
    };

    const locked = await free.post('/api/ai/tools/lesson-action-plan/run', { lessonId: FIXTURE.proLesson });
    expect(locked.status).toBe(402);
    const missing = await pro.post('/api/ai/tools/lesson-action-plan/run', { lessonId: 'offers/not-written-yet' });
    expect(missing.status).toBe(400);
    expect(missing.error?.details).toMatchObject([{ path: ['lessonId'] }]);

    const options = (await free.get<AiLessonOption[]>('/api/ai/lessons', { query: { trackId: 'offers' } })).data;
    expect(options.map((option) => option.id)).toEqual(FIXTURE.lessons.filter((id) => id.startsWith('offers/')));
    expect(options.find((option) => option.id === FIXTURE.freeLesson)?.locked).toBe(false);
    expect(options.find((option) => option.id === FIXTURE.proLesson)?.locked).toBe(true);
    expect((await pro.get<AiLessonOption[]>('/api/ai/lessons', { query: { trackId: 'offers' } })).data.every((option) => !option.locked)).toBe(true);
    expect((await pro.get('/api/ai/lessons', { query: { trackId: 'nope' } })).status).toBe(404);
    expect((await t.anon.get('/api/ai/lessons', { query: { trackId: 'offers' } })).status).toBe(401);

    fake.reply({ text: JSON.stringify(plan) });
    const res = { data: await toolResult(pro, 'lesson-action-plan', { lessonId: FIXTURE.proLesson, timeframe: 'two_weeks' }) };
    const lesson = t.ctx.content.getLesson(FIXTURE.proLesson);
    expect(res.data.run).toMatchObject({ subject: lesson?.title, output: plan, input: { lessonId: FIXTURE.proLesson, timeframe: 'two_weeks', focus: '' } });
    const blocks = systemTexts(fake.calls.length - 1);
    expect(blocks).toHaveLength(4);
    expect(blocks[2]).toContain(lesson?.title);
  });
});

describe('rate limits', () => {
  it('slows down key checks and chat messages', async () => {
    await t.close();
    start({ rateLimits: true });
    const ada = await t.signUp({ tier: 'pro' });
    fake.rejectKey(BAD_KEY);
    // Every attempt makes a live call with a key the caller supplies, so attempts are limited.
    for (let attempt = 0; attempt < 8; attempt++) expect((await ada.put('/api/ai/key', { apiKey: BAD_KEY })).status).toBe(400);
    const blocked = await ada.put('/api/ai/key', { apiKey: BAD_KEY });
    expect(blocked.status).toBe(429);
    expect(blocked.error?.code).toBe('rate_limited');
    expect(blocked.headers.get('retry-after')).not.toBeNull();
    expect(fake.calls).toHaveLength(8);

    for (let message = 0; message < 20; message++) expect((await chat(ada, { message: `Question ${message}` })).status).toBe(200);
    expect((await chat(ada, { message: 'One too many' })).status).toBe(429);
    // Another member is not affected.
    const bo = await t.signUp({ tier: 'pro' });
    expect((await chat(bo, { message: 'Hello' })).status).toBe(200);
  });
});

describe('seed', () => {
  it('creates clearly marked demo data once', async () => {
    const module = createAiModule({ clientFactory: fake.factory });
    for (const [email, tier] of [['leo@demo.example.com', 'pro'], ['priya@demo.example.com', 'pro'], ['sam@demo.example.com', 'free']] as const) {
      await t.signUp({ email, tier });
    }
    const count = (table: string): number => t.ctx.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n ?? 0;

    await module.seed?.(t.ctx);
    const first = { conversations: count('ai_conversations'), messages: count('ai_messages'), runs: count('ai_tool_runs'), usage: count('ai_usage'), ledger: count('ai_credit_ledger') };
    expect(first).toEqual({ conversations: 3, messages: 8, runs: 2, usage: 6, ledger: 6 });
    expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ai_conversations WHERE demo = 0')?.n).toBe(0);
    expect(t.ctx.db.all<{ title: string }>('SELECT title FROM ai_conversations').every((row) => row.title.startsWith('Demo: '))).toBe(true);

    const leo = t.ctx.users.getByEmail('leo@demo.example.com');
    expect(leo?.aiCredits).toBe(600 - 2 - 3 - 4);
    const ledger = t.ctx.db.all<{ balance_after: number }>('SELECT balance_after FROM ai_credit_ledger WHERE user_id = ? ORDER BY id', leo?.id ?? '');
    expect(ledger.map((row) => row.balance_after)).toEqual([598, 595, 591]);

    await module.seed?.(t.ctx);
    expect({ conversations: count('ai_conversations'), messages: count('ai_messages'), runs: count('ai_tool_runs'), usage: count('ai_usage'), ledger: count('ai_credit_ledger') }).toEqual(first);
    expect(fake.calls).toHaveLength(0);
  });
});
