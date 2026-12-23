/**
 * Test support: a stand-in for the Anthropic client that speaks the same streaming protocol as the SDK
 * (message_start, content deltas, message_delta with the stop reason and usage, a final message), so the
 * module's real request and accounting code runs in tests without any network.
 *
 *   const fake = createFakeAnthropic();
 *   const t = createTestApp({ modules: [createAiModule({ clientFactory: fake.factory })], anthropicApiKey: 'sk-ant-platform-key-000000000000' });
 *   fake.reply({ text: ['Hello ', 'there'], usage: { input: 1200, output: 300 } });
 */
import Anthropic from '@anthropic-ai/sdk';
import type { AiClientFactory, AiMessageStream } from './anthropic.ts';

type StreamEvent = Anthropic.Beta.BetaRawMessageStreamEvent;
type StreamBody = Parameters<Anthropic['beta']['messages']['stream']>[0];

export interface FakeUsage {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
}

export interface FakeReply {
  /** the reply text, delivered as one delta per array entry */
  text?: string | string[];
  stopReason?: string;
  usage?: FakeUsage;
  /** the model that "served" the reply; defaults to the requested model */
  model?: string;
  /** per-attempt usage, as a refusal fallback reports it */
  iterations?: (FakeUsage & { model: string; type: 'message' | 'fallback_message' })[];
  /** thrown instead of answering (for example an SDK error instance) */
  error?: unknown;
  /** after the text has been sent, wait until the request is aborted instead of finishing */
  hang?: boolean;
  /** after the text has been sent, wait for this before finishing (to hold a request open while others arrive) */
  until?: Promise<unknown>;
}

export interface FakeCall {
  apiKey: string;
  body: StreamBody;
  /** true once the caller aborted the request */
  aborted: boolean;
}

export interface FakeAnthropic {
  factory: AiClientFactory;
  /** every request made, in order */
  calls: FakeCall[];
  /** Queues the answer to the next request. Without a queued answer the fake replies "OK". */
  reply(reply: FakeReply | ((call: FakeCall) => FakeReply)): void;
  /** Every request made with this key fails the way the API fails for a bad key. */
  rejectKey(apiKey: string): void;
  /** Resolves when some request has been aborted by its caller. */
  untilAborted(): Promise<void>;
}

const headers = (): Headers => new Headers({ 'request-id': 'req_fake' });

/** SDK error instances, built the way the SDK builds them from a response. */
export const fakeErrors = {
  authentication: () => new Anthropic.AuthenticationError(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 'invalid x-api-key', headers()),
  rateLimit: () => new Anthropic.RateLimitError(429, { type: 'error', error: { type: 'rate_limit_error', message: 'rate limited' } }, 'rate limited', new Headers({ 'retry-after': '7' })),
  overloaded: () => new Anthropic.OverloadedError(529, { type: 'error', error: { type: 'overloaded_error', message: 'overloaded' } }, 'overloaded', headers()),
  notFound: () => new Anthropic.NotFoundError(404, { type: 'error', error: { type: 'not_found_error', message: 'model: nope' } }, 'model: nope', headers()),
  server: () => new Anthropic.InternalServerError(500, { type: 'error', error: { type: 'api_error', message: 'boom' } }, 'boom', headers()),
  connection: () => new Anthropic.APIConnectionError({ message: 'socket hang up' }),
};

export function createFakeAnthropic(): FakeAnthropic {
  const calls: FakeCall[] = [];
  const queue: (FakeReply | ((call: FakeCall) => FakeReply))[] = [];
  const rejected = new Set<string>();
  const abortWaiters: (() => void)[] = [];

  const open = (call: FakeCall, signal: AbortSignal | undefined): AiMessageStream => {
    const next = queue.shift();
    const reply: FakeReply = rejected.has(call.apiKey) ? { error: fakeErrors.authentication() } : typeof next === 'function' ? next(call) : (next ?? { text: 'OK' });
    const model = reply.model ?? call.body.model;
    const chunks = reply.text === undefined ? [] : Array.isArray(reply.text) ? reply.text : [reply.text];
    const usage = {
      input_tokens: reply.usage?.input ?? 1000,
      output_tokens: reply.usage?.output ?? 500,
      cache_read_input_tokens: reply.usage?.cacheRead ?? 0,
      cache_creation_input_tokens: reply.usage?.cacheWrite ?? 0,
      iterations:
        reply.iterations?.map((entry) => ({
          type: entry.type,
          model: entry.model,
          input_tokens: entry.input ?? 0,
          output_tokens: entry.output ?? 0,
          cache_read_input_tokens: entry.cacheRead ?? 0,
          cache_creation_input_tokens: entry.cacheWrite ?? 0,
        })) ?? null,
    };
    const stopReason = reply.stopReason ?? 'end_turn';
    const message = {
      id: 'msg_fake',
      type: 'message',
      role: 'assistant',
      model,
      content: chunks.length > 0 ? [{ type: 'text', text: chunks.join(''), citations: null }] : [],
      stop_reason: stopReason,
      stop_sequence: null,
      stop_details: stopReason === 'refusal' ? { type: 'refusal', category: null, explanation: null } : null,
      usage,
    };
    let done = false;

    const abortController = new AbortController();
    const markAborted = (): void => {
      if (call.aborted) return;
      call.aborted = true;
      for (const wake of abortWaiters.splice(0)) wake();
    };
    signal?.addEventListener('abort', () => abortController.abort(), { once: true });
    abortController.signal.addEventListener('abort', markAborted, { once: true });
    if (signal?.aborted) abortController.abort();

    async function* events(): AsyncGenerator<StreamEvent> {
      const emit = (event: object): StreamEvent => event as unknown as StreamEvent;
      if (reply.error !== undefined) throw reply.error;
      yield emit({ type: 'message_start', message: { ...message, content: [], stop_reason: null, usage: { ...usage, output_tokens: 1, iterations: null } } });
      if (chunks.length > 0) {
        yield emit({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: null } });
        for (const text of chunks) yield emit({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });
      }
      if (reply.hang) {
        await new Promise<void>((resolve) => {
          if (abortController.signal.aborted) resolve();
          else abortController.signal.addEventListener('abort', () => resolve(), { once: true });
        });
        throw new Anthropic.APIUserAbortError();
      }
      if (reply.until) {
        await Promise.race([reply.until, new Promise<void>((resolve) => abortController.signal.addEventListener('abort', () => resolve(), { once: true }))]);
        if (abortController.signal.aborted) throw new Anthropic.APIUserAbortError();
      }
      if (chunks.length > 0) yield emit({ type: 'content_block_stop', index: 0 });
      yield emit({ type: 'message_delta', delta: { stop_reason: stopReason, stop_sequence: null, stop_details: message.stop_details }, usage: { ...usage, input_tokens: null, cache_read_input_tokens: null, cache_creation_input_tokens: null } });
      yield emit({ type: 'message_stop' });
      done = true;
    }

    return {
      [Symbol.asyncIterator]: () => events(),
      finalMessage: () => (done ? Promise.resolve(message as unknown as Anthropic.Beta.BetaMessage) : Promise.reject(new Anthropic.AnthropicError('stream ended without a message'))),
      abort: () => abortController.abort(),
    };
  };

  return {
    calls,
    factory: (apiKey) => ({
      beta: {
        messages: {
          stream(body, options) {
            const call: FakeCall = { apiKey, body, aborted: false };
            calls.push(call);
            return open(call, options?.signal);
          },
        },
      },
    }),
    reply(reply) {
      queue.push(reply);
    },
    rejectKey(apiKey) {
      rejected.add(apiKey);
    },
    untilAborted() {
      if (calls.some((call) => call.aborted)) return Promise.resolve();
      return new Promise((resolve) => abortWaiters.push(resolve));
    },
  };
}
