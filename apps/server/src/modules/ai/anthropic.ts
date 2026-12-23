import Anthropic from '@anthropic-ai/sdk';
import {
  type AiConnectionKind,
  type AiErrorDetails,
  type AiModelId,
  type AiTokenUsage,
  EMPTY_AI_USAGE,
  aiCostNanoUsd,
  aiModel,
  aiPriceFor,
} from '@guild/shared/ai';
import { AppError } from '../../core/index.ts';
import { type SystemBlock, estimateTokens } from './prompts.ts';

/**
 * The only place that talks to the Claude API. Every request:
 *   - goes through the official SDK's streaming helper (no request timeouts on long replies);
 *   - uses adaptive thinking with an explicit effort level, and no sampling parameters or prefill;
 *   - opts into server-side refusal fallbacks on the models that support them;
 *   - reports real token usage, per attempt, so credits are charged for what the API billed. A request that is
 *     cancelled never gets that report, so its reply tokens are estimated (see `cancelled` in `runModel`).
 */

type BetaMessage = Anthropic.Beta.BetaMessage;
type BetaStreamEvent = Anthropic.Beta.BetaRawMessageStreamEvent;
type BetaStreamParams = Parameters<Anthropic['beta']['messages']['stream']>[0];

/** The part of the SDK's message stream this module uses. */
export interface AiMessageStream extends AsyncIterable<BetaStreamEvent> {
  finalMessage(): Promise<BetaMessage>;
  abort(): void;
}

/** The part of the SDK client this module uses. Tests replace the factory with a fake that satisfies it. */
export interface AiClient {
  beta: { messages: { stream(body: BetaStreamParams, options?: { signal?: AbortSignal }): AiMessageStream } };
}

export type AiClientFactory = (apiKey: string) => AiClient;

export const createAnthropicClient: AiClientFactory = (apiKey) => {
  const client = new Anthropic({ apiKey });
  return { beta: { messages: { stream: (body, options) => client.beta.messages.stream(body, options) } } };
};

/** Opt-in beta for `fallbacks: "default"`: a declined request is retried by the API on the model it recommends. */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

export type Effort = 'low' | 'medium' | 'high';

/**
 * How fast a model is assumed to produce tokens (thinking included) when a request is cancelled before the API
 * has reported any. It is an assumption, not a measurement, and is set on the high side on purpose: stopping a
 * reply must never be a way to have the community's key pay for reasoning that no credits were charged for.
 */
export const CANCELLED_TOKENS_PER_SECOND = 100;

export interface ModelRequest {
  client: AiClient;
  model: AiModelId;
  maxTokens: number;
  effort: Effort;
  system: SystemBlock[];
  messages: Anthropic.Beta.BetaMessageParam[];
  /** a JSON schema the reply must match (structured outputs) */
  jsonSchema?: Record<string, unknown>;
  /** aborting it cancels the upstream request */
  signal?: AbortSignal;
  /** called for every piece of reply text as it arrives */
  onText?: (text: string) => void | Promise<void>;
  /** which connection is in use: only for wording errors */
  connection: AiConnectionKind;
}

export interface ModelResult {
  /** the reply text: every text block joined, or for structured outputs the last text block */
  text: string;
  /** the API's stop_reason, or "cancelled" when the request was aborted before the reply finished */
  stopReason: string;
  /** the model that produced the reply (a fallback model when the requested one declined) */
  model: string;
  /** token usage summed over every attempt the API made */
  usage: AiTokenUsage;
  /** list-price cost, each attempt priced at its own model's rate */
  costNanoUsd: number;
  cancelled: boolean;
}

interface RawUsage {
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_input_tokens: number | null;
  cache_creation_input_tokens: number | null;
}

/** Usage as a response reports it: top-level counters, plus one entry per attempt when there were several. */
type ReportedUsage = RawUsage & { iterations?: ReadonlyArray<RawUsage & { model?: string | null }> | null };

const toUsage = (raw: RawUsage): AiTokenUsage => ({
  inputTokens: raw.input_tokens ?? 0,
  outputTokens: raw.output_tokens ?? 0,
  cacheReadTokens: raw.cache_read_input_tokens ?? 0,
  cacheWriteTokens: raw.cache_creation_input_tokens ?? 0,
});

const addUsage = (a: AiTokenUsage, b: AiTokenUsage): AiTokenUsage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
});

/**
 * Turns a response's usage into totals and cost. With refusal fallbacks one response can cover several
 * attempts on different models: `usage.iterations` lists each one, while the top-level counters describe
 * only the attempt that produced the message. So the iterations are the source of truth when present.
 */
export function accountUsage(
  usage: ReportedUsage,
  servingModel: string | null,
  requested: AiModelId,
): { usage: AiTokenUsage; costNanoUsd: number } {
  const attempts =
    usage.iterations && usage.iterations.length > 0
      ? usage.iterations.map((entry) => ({ usage: toUsage(entry), model: entry.model ?? servingModel }))
      : [{ usage: toUsage(usage), model: servingModel }];
  let total = EMPTY_AI_USAGE;
  let costNanoUsd = 0;
  for (const attempt of attempts) {
    total = addUsage(total, attempt.usage);
    costNanoUsd += aiCostNanoUsd(attempt.usage, aiPriceFor(attempt.model, requested));
  }
  return { usage: total, costNanoUsd };
}

/** Sends one request and streams the reply. Throws an AppError for every failure a member can be told about. */
export async function runModel(request: ModelRequest): Promise<ModelResult> {
  const { client, model, signal } = request;
  const body: BetaStreamParams = {
    model,
    max_tokens: request.maxTokens,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: request.effort,
      ...(request.jsonSchema ? { format: { type: 'json_schema' as const, schema: request.jsonSchema } } : {}),
    },
    system: request.system,
    messages: request.messages,
    // Claude Haiku 5.5 has no server-side fallback, so the parameter is only sent where it does something.
    ...(aiModel(model).refusalFallback ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const } : {}),
  };

  // What the stream has told us so far; it is what a cancelled request is settled with.
  const seen: { text: string; model: string | null; usage: ReportedUsage | null; generatingSince: number | null } = { text: '', model: null, usage: null, generatingSince: null };

  /**
   * What is known when the request is cut short. The prompt tokens are real: `message_start` reported them.
   * The reply tokens are not: the API only reports them at the end, and they include thinking, which arrives
   * without text. So they are estimated as the larger of the text received and the time the model spent
   * generating at `CANCELLED_TOKENS_PER_SECOND`, and never more than the request allowed.
   */
  const cancelled = (): ModelResult => {
    const base = { text: seen.text, stopReason: 'cancelled', model: seen.model ?? model, cancelled: true };
    if (!seen.usage) return { ...base, usage: EMPTY_AI_USAGE, costNanoUsd: 0 };
    const known = toUsage(seen.usage);
    const seconds = seen.generatingSince === null ? 0 : Math.max(0, performance.now() - seen.generatingSince) / 1000;
    const estimated = Math.max(estimateTokens(seen.text), Math.ceil(seconds * CANCELLED_TOKENS_PER_SECOND));
    const usage = { ...known, outputTokens: Math.max(known.outputTokens, Math.min(request.maxTokens, estimated)) };
    return { ...base, usage, costNanoUsd: aiCostNanoUsd(usage, aiPriceFor(seen.model, model)) };
  };

  if (signal?.aborted) return cancelled();

  let final: BetaMessage;
  try {
    const stream = client.beta.messages.stream(body, { signal });
    for await (const event of stream) {
      if (event.type === 'message_start') {
        seen.model = event.message.model;
        seen.usage = event.message.usage;
        // A fallback attempt starts a new message: the clock keeps running from the first one.
        seen.generatingSince ??= performance.now();
      } else if (event.type === 'message_delta') {
        // Cumulative counters; a null field means "unchanged since message_start".
        const before: ReportedUsage | null = seen.usage;
        seen.usage = {
          input_tokens: event.usage.input_tokens ?? before?.input_tokens ?? 0,
          output_tokens: event.usage.output_tokens,
          cache_read_input_tokens: event.usage.cache_read_input_tokens ?? before?.cache_read_input_tokens ?? 0,
          cache_creation_input_tokens: event.usage.cache_creation_input_tokens ?? before?.cache_creation_input_tokens ?? 0,
          iterations: event.usage.iterations,
        };
      } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        seen.text += event.delta.text;
        await request.onText?.(event.delta.text);
      }
      if (signal?.aborted) {
        stream.abort();
        return cancelled();
      }
    }
    final = await stream.finalMessage();
  } catch (error) {
    if (signal?.aborted || error instanceof Anthropic.APIUserAbortError) return cancelled();
    throw toAppError(error, request.connection);
  }

  const textBlocks = final.content.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text');
  const text = request.jsonSchema ? (textBlocks.at(-1)?.text ?? '') : textBlocks.map((block) => block.text).join('');
  const accounted = accountUsage(final.usage, final.model, model);
  return { text, stopReason: final.stop_reason ?? 'end_turn', model: final.model, ...accounted, cancelled: false };
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

const details = (reason: AiErrorDetails['reason'], connection: AiConnectionKind): AiErrorDetails => ({ reason, connection });

const whose = (connection: AiConnectionKind, own: string, platform: string): string => (connection === 'own' ? own : platform);

function invalidKey(connection: AiConnectionKind): AppError {
  return new AppError(
    'ai_not_configured',
    whose(
      connection,
      'Anthropic rejected your API key. Replace it or remove it in your AI settings.',
      'The AI connection of this community was rejected by Anthropic. An admin needs to update the API key.',
    ),
    details('invalid_key', connection),
  );
}

function billingProblem(connection: AiConnectionKind): AppError {
  return new AppError(
    'ai_error',
    whose(
      connection,
      'Your Anthropic account cannot be billed right now. Check the credit balance and billing details of the account your key belongs to.',
      'The AI account of this community has a billing problem. An admin needs to check it.',
    ),
    details('billing', connection),
  );
}

function busy(connection: AiConnectionKind, retryAfterSeconds: number, reason: AiErrorDetails['reason'] = 'provider'): AppError {
  return new AppError(
    'rate_limited',
    reason === 'overloaded' ? 'The AI service is very busy right now. Try again in a moment.' : 'The AI connection has reached its rate limit. Try again in a moment.',
    { ...details(reason, connection), retryAfterSeconds },
    { 'Retry-After': String(retryAfterSeconds) },
  );
}

function retryAfterOf(error: InstanceType<typeof Anthropic.APIError>, fallback: number): number {
  const header = Number(error.headers?.get('retry-after'));
  return Number.isFinite(header) && header > 0 ? Math.min(600, Math.ceil(header)) : fallback;
}

/**
 * Maps SDK errors to the API's error codes, most specific class first. Nothing here reads error messages:
 * the class (or, for an error delivered inside a stream, the API's error type) decides.
 */
export function toAppError(error: unknown, connection: AiConnectionKind): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof Anthropic.AuthenticationError) return invalidKey(connection);
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new AppError('ai_error', 'The API key is not allowed to use this model or feature. Check the workspace and model access of the key.', details('model_unavailable', connection));
  }
  if (error instanceof Anthropic.PaymentRequiredError) return billingProblem(connection);
  if (error instanceof Anthropic.NotFoundError) {
    return new AppError('ai_error', 'The selected AI model is not available to this API key. An admin can choose another model.', details('model_unavailable', connection));
  }
  if (error instanceof Anthropic.EnforcedSpendLimitReachedError) {
    return new AppError(
      'ai_error',
      whose(
        connection,
        'Your Anthropic account has reached its monthly spend limit.',
        'The AI account of this community has reached its monthly spend limit. An admin needs to raise it.',
      ),
      details('spend_limit', connection),
    );
  }
  if (error instanceof Anthropic.RateLimitError) return busy(connection, retryAfterOf(error, 30));
  if (error instanceof Anthropic.OverloadedError) return busy(connection, retryAfterOf(error, 20), 'overloaded');
  if (error instanceof Anthropic.ContentTooLargeError) {
    return new AppError('ai_error', 'That request is too large for the AI model. Shorten it and try again.', details('provider', connection));
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new AppError('ai_error', 'The AI model could not accept this request. If it keeps happening, an admin can try another model.', details('model_unavailable', connection));
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new AppError('ai_error', 'The AI service had a problem. Try again in a moment.', details('provider', connection));
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new AppError('ai_error', 'The AI service took too long to answer. Try again.', details('timeout', connection));
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AppError('ai_error', 'The AI service could not be reached. Try again in a moment.', details('connection', connection));
  }
  if (error instanceof Anthropic.APIError) {
    // An error event inside an open stream arrives as a plain APIError without a useful status: use its type.
    switch (error.type) {
      case 'authentication_error':
        return invalidKey(connection);
      case 'billing_error':
        return billingProblem(connection);
      case 'rate_limit_error':
        return busy(connection, 30);
      case 'overloaded_error':
        return busy(connection, 20, 'overloaded');
      default:
        return new AppError('ai_error', 'The AI service had a problem. Try again in a moment.', details('provider', connection));
    }
  }
  if (error instanceof Anthropic.AnthropicError) {
    return new AppError('ai_error', 'The AI service returned a reply that could not be read. Try again.', details('provider', connection));
  }
  // Not an API failure: a bug on our side. Let the app's error handler log it and answer `internal`.
  throw error;
}
