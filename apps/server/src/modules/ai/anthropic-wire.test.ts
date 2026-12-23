/**
 * The real SDK client against a local stand-in for the API: no fake client here. It checks what actually goes
 * over the wire (path, headers, body) and that the SDK's streaming helper, as this module drives it, turns the
 * documented event stream into text, a stop reason and usage. It is not a test against the live API.
 */
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../../core/index.ts';
import { createAnthropicClient, runModel } from './anthropic.ts';

interface Captured {
  url: string;
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}

let server: Server;
let baseUrl = '';
let previousBaseUrl: string | undefined;
const requests: Captured[] = [];
let respond: (req: IncomingMessage, res: ServerResponse) => void = () => undefined;

const frame = (event: string, data: Record<string, unknown>): string => `event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`;

function streamReply(res: ServerResponse, options: { text: string[]; stopReason: string; model?: string; hang?: boolean }): void {
  const model = options.model ?? 'claude-opus-5-6';
  res.writeHead(200, { 'content-type': 'text/event-stream', 'request-id': 'req_wire' });
  const usage = { input_tokens: 1200, output_tokens: 1, cache_read_input_tokens: 300, cache_creation_input_tokens: 40 };
  res.write(frame('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage } }));
  res.write(frame('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }));
  res.write(frame('content_block_stop', { index: 0 }));
  res.write(frame('content_block_start', { index: 1, content_block: { type: 'text', text: '' } }));
  for (const text of options.text) res.write(frame('content_block_delta', { index: 1, delta: { type: 'text_delta', text } }));
  if (options.hang) return;
  res.write(frame('content_block_stop', { index: 1 }));
  res.write(frame('message_delta', { delta: { stop_reason: options.stopReason, stop_sequence: null }, usage: { output_tokens: 250 } }));
  res.write(frame('message_stop', {}));
  res.end();
}

beforeAll(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ url: req.url ?? '', headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown> });
      respond(req, res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  // The SDK reads its base URL from the environment when a client is constructed.
  previousBaseUrl = process.env.ANTHROPIC_BASE_URL;
  process.env.ANTHROPIC_BASE_URL = baseUrl;
});

afterEach(() => {
  requests.length = 0;
});

afterAll(async () => {
  if (previousBaseUrl === undefined) delete process.env.ANTHROPIC_BASE_URL;
  else process.env.ANTHROPIC_BASE_URL = previousBaseUrl;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const request = (overrides: Partial<Parameters<typeof runModel>[0]> = {}): Parameters<typeof runModel>[0] => ({
  client: createAnthropicClient('sk-ant-api03-wire-test-key-0000000000000000WIRE'),
  model: 'claude-opus-5-6',
  maxTokens: 4000,
  effort: 'medium',
  system: [{ type: 'text', text: 'You are a coach.', cache_control: { type: 'ephemeral' } }],
  messages: [{ role: 'user', content: 'Hello' }],
  connection: 'platform',
  ...overrides,
});

describe('the official SDK client on the wire', () => {
  it('streams a reply and reports its usage', async () => {
    respond = (_req, res) => streamReply(res, { text: ['Lead with ', 'the result.'], stopReason: 'end_turn' });
    const deltas: string[] = [];
    const result = await runModel(request({ onText: (text) => void deltas.push(text) }));

    expect(deltas).toEqual(['Lead with ', 'the result.']);
    expect(result).toMatchObject({
      text: 'Lead with the result.',
      stopReason: 'end_turn',
      model: 'claude-opus-5-6',
      cancelled: false,
      usage: { inputTokens: 1200, outputTokens: 250, cacheReadTokens: 300, cacheWriteTokens: 40 },
    });
    // 1,200 x $4 + 250 x $20 + 300 x $0.20 + 40 x $5 per million tokens, in nano-dollars.
    expect(result.costNanoUsd).toBe(1200 * 4000 + 250 * 20_000 + 300 * 200 + 40 * 5000);

    const sent = requests[0];
    expect(sent?.url).toMatch(/^\/v1\/messages/);
    expect(sent?.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
    const credential = `${sent?.headers['x-api-key'] ?? ''} ${sent?.headers.authorization ?? ''}`;
    expect(credential).toContain('sk-ant-api03-wire-test-key-0000000000000000WIRE');
    expect(sent?.body).toMatchObject({
      model: 'claude-opus-5-6',
      max_tokens: 4000,
      stream: true,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      fallbacks: 'default',
      messages: [{ role: 'user', content: 'Hello' }],
    });
    expect(sent?.body).not.toHaveProperty('betas');
    for (const banned of ['temperature', 'top_p', 'top_k']) expect(sent?.body).not.toHaveProperty(banned);
  });

  it('sends a JSON schema for structured output and no fallback to Claude Haiku 5.5', async () => {
    respond = (_req, res) => streamReply(res, { text: ['{"ok":true}'], stopReason: 'end_turn', model: 'claude-haiku-5-5' });
    const result = await runModel(request({ model: 'claude-haiku-5-5', jsonSchema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false } }));
    expect(result.text).toBe('{"ok":true}');
    expect(requests[0]?.body).toMatchObject({ output_config: { effort: 'medium', format: { type: 'json_schema', schema: { type: 'object' } } } });
    expect(requests[0]?.body).not.toHaveProperty('fallbacks');
    expect(requests[0]?.headers['anthropic-beta'] ?? '').not.toContain('server-side-fallback');
  });

  it('returns a refusal as a stop reason, not as an answer', async () => {
    respond = (_req, res) => streamReply(res, { text: ['Partial'], stopReason: 'refusal' });
    const result = await runModel(request());
    expect(result).toMatchObject({ stopReason: 'refusal', cancelled: false });
  });

  it('maps a rejected key and a rate limit through the typed error classes', async () => {
    respond = (_req, res) => {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
    };
    const rejected = await runModel(request({ connection: 'own' })).catch((error: unknown) => error);
    expect(rejected).toBeInstanceOf(AppError);
    expect(rejected).toMatchObject({ code: 'ai_not_configured', details: { reason: 'invalid_key', connection: 'own' } });

    respond = (_req, res) => {
      res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '12', 'x-should-retry': 'false' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } }));
    };
    const limited = await runModel(request()).catch((error: unknown) => error);
    expect(limited).toMatchObject({ code: 'rate_limited', status: 429, headers: { 'Retry-After': '12' } });

    respond = (_req, res) => {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'not_found_error', message: 'model: claude-opus-5-6' } }));
    };
    expect(await runModel(request()).catch((error: unknown) => error)).toMatchObject({ code: 'ai_error', details: { reason: 'model_unavailable' } });
  });

  it('cancels the HTTP request when the caller aborts, and reports what it had', async () => {
    let closed = false;
    respond = (req, res) => {
      res.on('close', () => {
        closed = true;
      });
      streamReply(res, { text: ['Half an answer'], stopReason: 'end_turn', hang: true });
      void req;
    };
    const controller = new AbortController();
    const result = await runModel(
      request({
        signal: controller.signal,
        onText: () => controller.abort(),
      }),
    );
    expect(result).toMatchObject({ cancelled: true, stopReason: 'cancelled', text: 'Half an answer', usage: { inputTokens: 1200, cacheReadTokens: 300 } });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(closed).toBe(true);
  });
});
