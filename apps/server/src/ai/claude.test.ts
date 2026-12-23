import Anthropic from '@anthropic-ai/sdk';
import { BetaMessageStream } from '@anthropic-ai/sdk/lib/BetaMessageStream';
import type { ApiError, Settings } from '@cutroom/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { until } from '../testing';
import { replyCost } from './claude';
import type { Reply } from './mock';
import { KEYS, openLab, type Lab } from './testing';

const replies: Reply[] = [
  { when: 'trim it', tools: [{ name: 'trim_clip', input: { clipId: 'clp_1', seconds: 2.5 } }], thinking: 'The clip is too long.' },
  { when: 'something bad', refusal: 'cyber', text: 'I can help in another way.' },
  { when: 'overloaded at once', times: 1, error: { status: 529, type: 'overloaded_error', message: 'Overloaded', retryAfter: 7 } },
  { when: 'break off', text: 'This is the beginning of a long reply that never ends', error: { status: 529, type: 'overloaded_error', message: 'Overloaded' }, after: 5 },
  { when: 'line goes dead', text: 'This is the beginning of a long reply that never ends', error: 'cut', after: 5 },
  { when: 'essay', text: 'word '.repeat(4000) },
  { text: 'Hello from Claude.' },
];

let lab: Lab;
beforeAll(async () => void (lab = await openLab({ replies, delayMs: 500 })));
afterAll(() => lab.close());
afterEach(() => void (lab.mock.seen.length = 0));

const CLAUDE = /^POST \/anthropic\/v1\/messages/;
const ask = (text: string, more: object = {}) => ({ messages: [{ role: 'user', content: text }], max_tokens: 1000, ...more });
const post = (body: object, headers = {}) => lab.request('POST', '/ai/claude', body, headers);
const read = async (response: Response) => BetaMessageStream.fromReadableStream(response.body!).finalMessage();
const refused = async (body: object): Promise<ApiError> => ((await (await post(body)).json()) as { error: ApiError }).error;
const sent = () => lab.mock.seen.filter((s) => CLAUDE.test(s.what));

describe('a reply', () => {
  it('streams through, is read by the SDK, and is counted', async () => {
    const response = await post(ask('Hi'), { 'x-cutroom-purpose': 'hooks', 'x-cutroom-project': lab.projectId });
    expect(response.status).toBe(200);
    const message = await read(response);
    expect(message.content.at(-1)).toMatchObject({ type: 'text', text: 'Hello from Claude.' });
    const { entries } = await until(async () => { const s = await lab.spend(); return s.entries.length ? s : null; }, 'the charge');
    expect(entries[0]).toMatchObject({ provider: 'anthropic', purpose: 'hooks', projectId: lab.projectId, modelId: 'claude-opus-5-6', exact: false });
    expect(entries[0]!.usd).toBeCloseTo(replyCost(message), 10);
    expect(entries[0]!.usd).toBeGreaterThan(0);
  });

  it('carries tool calls and thinking', async () => {
    const tools = [{ name: 'trim_clip', description: 'Trims', input_schema: { type: 'object', properties: { clipId: { type: 'string' }, seconds: { type: 'number' } }, required: ['clipId', 'seconds'] } }];
    const message = await read(await post(ask('Please trim it', { tools, thinking: { type: 'adaptive', display: 'updates' }, betas: ['thinking-display-updates-2026-08-18'] })));
    expect(message.stop_reason).toBe('tool_use');
    expect(message.content.at(-1)).toMatchObject({ type: 'tool_use', name: 'trim_clip', input: { clipId: 'clp_1', seconds: 2.5 } });
  });

  it('sends everything on exactly as it came, with the model from the settings and the betas side by side', async () => {
    const body = ask('Hi', { system: [{ type: 'text', text: 'You edit.', cache_control: { type: 'ephemeral' } }], cache_control: { type: 'ephemeral' }, output_config: { effort: 'low' }, thinking: { type: 'adaptive', display: 'updates' }, betas: ['thinking-display-updates-2026-08-18', 'server-side-fallback-2026-07-01'] });
    await read(await post(body));
    const [{ headers, body: received }] = sent() as [(typeof lab.mock.seen)[number]];
    const { betas: _betas, ...rest } = body as Record<string, unknown>;
    expect(received).toEqual({ ...rest, model: 'claude-opus-5-6', fallbacks: 'default', stream: true });
    expect(headers.get('anthropic-beta')!.split(',').sort()).toEqual(['server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18']);
    await lab.api<Settings>('PUT', '/settings', { claudeModel: 'claude-haiku-5-5' });
    await read(await post(ask('Hi')));
    expect(sent()[1]!.body).toMatchObject({ model: 'claude-haiku-5-5' });
    expect(sent()[1]!.body).not.toHaveProperty('fallbacks');
    await lab.api('PUT', '/settings', { claudeModel: 'claude-opus-5-6' });
  });

  it('comes from another model when the first declines', async () => {
    const message = await read(await post(ask('Do something bad')));
    expect(message.stop_reason).toBe('end_turn');
    expect(message.model).toBe('claude-opus-4-8');
    // Both had their share, each at its own price.
    expect(message.usage.iterations).toHaveLength(2);
  });

  it('caps max_tokens and refuses what is not for Claude', async () => {
    await read(await post(ask('Hi', { max_tokens: 900_000 })));
    expect(sent()[0]!.body).toMatchObject({ max_tokens: 64_000 });
    expect(await refused(ask('Hi', { model: 'gpt-7' }))).toMatchObject({ code: 'invalid' });
    expect(await refused(ask('Hi', { temperature: 1 }))).toMatchObject({ code: 'invalid' });
    expect(await refused(ask('Hi', { betas: ['No Spaces!'] }))).toMatchObject({ code: 'invalid' });
    expect(sent()).toHaveLength(1);
  });
});

describe('trouble', () => {
  it('is told before the reply starts, with a status', async () => {
    const stop = lab.mock.fail(CLAUDE, 'busy', 10);
    const busy = await post(ask('Hi'));
    stop();
    expect(busy.status).toBe(503);
    expect(((await busy.json()) as { error: ApiError }).error).toMatchObject({ code: 'busy', hint: expect.stringMatching(/Try again in \d+ seconds/) });
    const empty = lab.mock.fail(CLAUDE, 'credit', 1);
    expect(await refused(ask('Hi'))).toMatchObject({ code: 'vendor', message: expect.stringContaining('out of credit') });
    empty();
  });

  it.each(['break off', 'line goes dead'])('midway ends the stream with a line the browser looks for: %s', async (text) => {
    const response = await post(ask(`Please ${text}`));
    expect(response.status).toBe(200);
    const lines = (await response.text()).trim().split('\n');
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.at(-1)!.startsWith('{"type":"cutroom-error"')).toBe(true);
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({ type: 'cutroom-error', error: { code: expect.stringMatching(/^(busy|vendor)$/), message: expect.any(String), hint: expect.any(String) } });
    expect(lines.slice(0, -1).every((line) => !line.includes('cutroom-error'))).toBe(true);
  });

  it('with an unknown beta is solved by one try without it, and remembered', async () => {
    lab.mock.fail(CLAUDE, { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'Unexpected value(s) `server-side-fallback-2026-07-01` for the `anthropic-beta` header.' } } }, 1);
    const more = { model: 'claude-sonnet-5-6', thinking: { type: 'adaptive', display: 'updates' }, betas: ['thinking-display-updates-2026-08-18'] };
    expect((await read(await post(ask('Hi', more)))).stop_reason).toBe('end_turn');
    await read(await post(ask('Hi', more)));
    expect(sent().map((s) => [s.status, s.headers.has('anthropic-beta'), (s.body as { thinking: unknown }).thinking, 'fallbacks' in (s.body as object)])).toEqual([
      [400, true, { type: 'adaptive', display: 'updates' }, true],
      [200, false, { type: 'adaptive' }, false],
      [200, false, { type: 'adaptive' }, false],
    ]);
  });

  it('stops Claude when the browser goes away, and counts what was written', async () => {
    const before = (await lab.spend()).entries.length;
    const reader = (await post(ask('Write an essay'))).body!.getReader();
    await reader.read();
    await reader.cancel();
    await until(() => sent()[0]?.left, 'the connection to Claude to be closed');
    await until(async () => (await lab.spend()).entries.length > before, 'the charge');
  });

  it('with the monthly limit costs nothing', async () => {
    await lab.api('PUT', '/settings', { monthlyBudget: 0 });
    expect(await refused(ask('Hi'))).toMatchObject({ code: 'budget' });
    expect(sent()).toHaveLength(0);
    await lab.api('PUT', '/settings', { monthlyBudget: 50 });
  });

  it('is compared with that limit without the tools that Claude has to search for first', async () => {
    const { month } = await lab.spend();
    await lab.api('PUT', '/settings', { monthlyBudget: month + 0.1 });
    const asked = (more: object) => ask('Hi', { tools: [{ type: 'tool_search_tool_bm25_20251119', name: 'tool_search_tool_bm25' }, { name: 'trim_clip', description: 'word '.repeat(40_000), input_schema: { type: 'object' }, ...more }] });
    expect(await refused(asked({}))).toMatchObject({ code: 'budget' });
    expect((await read(await post(asked({ defer_loading: true })))).stop_reason).toBe('end_turn');
    await lab.api('PUT', '/settings', { monthlyBudget: 50 });
  });
});

describe('the credentials', () => {
  it('are the saved key first, and are missed clearly when there are none', async () => {
    process.env.ANTHROPIC_AUTH_TOKEN = 'token-from-the-environment';
    await read(await post(ask('Hi')));
    const { headers } = sent()[0]!;
    expect([headers.get('x-api-key'), headers.get('authorization')].filter(Boolean).join(' ')).toContain(KEYS.anthropic);
    expect(JSON.stringify([...headers])).not.toContain('token-from-the-environment');
    delete process.env.ANTHROPIC_AUTH_TOKEN;
    await lab.api('PUT', '/settings/keys/anthropic', { key: null });
    const { providers } = await lab.api<Settings>('GET', '/settings');
    expect(providers.find((p) => p.id === 'anthropic')).toMatchObject({ hasKey: false, source: null });
    expect(await refused(ask('Hi'))).toMatchObject({ code: 'no_key', message: 'Claude is not connected yet.' });
    await lab.api('PUT', '/settings/keys/anthropic', { key: 'a-bad-key-for-claude' });
    expect(await refused(ask('Hi'))).toMatchObject({ code: 'no_key', message: expect.stringContaining('did not accept the key') });
    await lab.api('PUT', '/settings/keys/anthropic', { key: KEYS.anthropic });
  });
});

it('prices cache reads, cache writes and long prompts for Haiku', () => {
  const usage = (more: Partial<Anthropic.Beta.BetaUsage>) => ({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null, iterations: null, server_tool_use: null, ...more }) as Anthropic.Beta.BetaUsage;
  const million = 1e6;
  expect(replyCost({ model: 'claude-opus-5-6', usage: usage({ input_tokens: million, output_tokens: million }) })).toBeCloseTo(24);
  expect(replyCost({ model: 'claude-opus-5-6', usage: usage({ cache_read_input_tokens: million }) })).toBeCloseTo(0.2);
  expect(replyCost({ model: 'claude-opus-5-6', usage: usage({ cache_creation_input_tokens: million }) })).toBeCloseTo(5);
  expect(replyCost({ model: 'claude-opus-5-6', usage: usage({ cache_creation_input_tokens: million, cache_creation: { ephemeral_1h_input_tokens: million, ephemeral_5m_input_tokens: 0 } }) })).toBeCloseTo(8);
  expect(replyCost({ model: 'claude-haiku-5-5', usage: usage({ input_tokens: 50_000 }) })).toBeCloseTo(0.005);
  expect(replyCost({ model: 'claude-haiku-5-5', usage: usage({ input_tokens: 200_000 }) })).toBeCloseTo(0.1);
  expect(replyCost({ model: 'claude-sonnet-5-6', usage: usage({ output_tokens: million }) })).toBeCloseTo(10);
});
