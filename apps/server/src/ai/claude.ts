/**
 * POST /ai/claude passes a Messages API request on with the person's own credentials and streams the reply back, one event
 * per line, the way MessageStream.fromReadableStream reads it. A reply that breaks off midway ends with a
 * ClaudeStreamError line. Messages, system and tools go through exactly as they came, because Claude refuses a
 * conversation whose earlier part was changed.
 */
import Anthropic, { APIConnectionError, APIError, BadRequestError, CredentialsError } from '@anthropic-ai/sdk';
import { loadConfigWithSource, loadCredentials } from '@anthropic-ai/sdk/core/credentials';
import type { BetaMessage, BetaUsage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { CLAUDE_MODELS, isId, type ClaudeStreamError, type ProviderStatus } from '@cutroom/core';
import type { Context } from 'hono';
import { z } from 'zod';
import { ServerError } from '../contracts';
import { toApiError } from '../errors';
import { readBody } from './body';
import { troubleOf, vendorError, vendorUrl } from './http';
import type { KeyStore } from './keys';
import type { Provider } from './model';
import type { SpendLedger } from './spend';

export const anthropic: Provider = {
  id: 'anthropic',
  name: 'Claude',
  unlocks: 'The copilot, hooks, scripts and everything else that writes or decides',
  keyUrl: 'https://platform.claude.com/settings/keys',
  keyHint: 'sk-ant-…',
  dashboard: 'https://platform.claude.com/settings/billing',
  env: ['ANTHROPIC_API_KEY'],
};

type Params = Parameters<Anthropic['beta']['messages']['stream']>[0];
type Stream = ReturnType<Anthropic['beta']['messages']['stream']>;

const MAX_TOKENS = 64_000;
/** Lets another model answer when the asked one declines. Anthropic offers that for Opus and Sonnet. */
const FALLBACK = 'server-side-fallback-2026-07-01';
const CAN_FALL_BACK = /^claude-(opus|sonnet)-/;

const settings = z.record(z.string(), z.unknown());
const Body = z.strictObject({
  model: z.string().regex(/^claude-[\w.-]{1,60}$/, 'only Claude models can be used here').optional(),
  max_tokens: z.int().min(1).default(MAX_TOKENS),
  system: z.unknown().optional(),
  messages: z.array(z.unknown()).min(1),
  tools: z.array(z.unknown()).optional(),
  thinking: settings.optional(),
  output_config: settings.optional(),
  cache_control: settings.optional(),
  betas: z.array(z.string().regex(/^[a-z0-9-]{3,60}$/)).max(20).default([]),
});

// ---------------------------------------------------------------------------------------------------------------------
// Cost

interface Price {
  input: number;
  output: number;
  /** Input read from the cache. */
  cached: number;
}

const CACHED: Record<(typeof CLAUDE_MODELS)[number]['id'], number> = { 'claude-opus-5-6': 0.2, 'claude-sonnet-5-6': 0.1, 'claude-haiku-5-5': 0.01 };
/** USD per million tokens. The ones after the app's own can answer too: after a refusal, or when a request names them. */
const PRICES: Record<string, Price> = {
  ...Object.fromEntries(CLAUDE_MODELS.map(({ id, input, output }) => [id, { input, output, cached: CACHED[id] }])),
  'claude-fable-5-2': { input: 8, output: 40, cached: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, cached: 0.25 },
  'claude-opus-5-5': { input: 4, output: 20, cached: 0.2 },
  'claude-opus-5': { input: 5, output: 25, cached: 0.5 },
  'claude-opus-4-8': { input: 5, output: 25, cached: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cached: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10, cached: 0.2 },
};
/** Writing to the cache, compared with plain input: for five minutes, and for an hour. */
const WRITE = 1.25;
const WRITE_HOUR = 2;
const WEB_SEARCH = 0.01;
const LONG_PROMPT = 100_000;

/** A model nobody listed yet costs what its family does, as far as this app can tell. */
const priceOf = (model: string): Price => PRICES[model] ?? Object.entries(PRICES).find(([id]) => model.startsWith(id.replace(/-\d.*$/, '')))?.[1] ?? PRICES[CLAUDE_MODELS[0].id]!;

type Tokens = Pick<BetaUsage, 'input_tokens' | 'output_tokens' | 'cache_read_input_tokens' | 'cache_creation_input_tokens' | 'cache_creation'>;

function tokenCost(model: string, tokens: Tokens): number {
  const { input, output, cached } = priceOf(model);
  const { input_tokens: fresh, output_tokens: written, cache_read_input_tokens: read, cache_creation_input_tokens: stored, cache_creation: kept } = tokens;
  const hour = kept?.ephemeral_1h_input_tokens ?? 0;
  const total = fresh * input + ((stored ?? 0) - hour) * input * WRITE + hour * input * WRITE_HOUR + (read ?? 0) * cached + written * output;
  // Haiku is five times as expensive when it has a lot to read.
  const factor = model.startsWith('claude-haiku-5') && fresh + (stored ?? 0) + (read ?? 0) > LONG_PROMPT ? 5 : 1;
  return (total * factor) / 1e6;
}

/** USD by list price. A reply can be the work of several models, each counted by itself in `iterations`. */
export function replyCost({ model, usage }: Pick<BetaMessage, 'model' | 'usage'>): number {
  const parts = usage.iterations?.length ? usage.iterations : [usage];
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  return parts.reduce((sum, part) => sum + tokenCost(('model' in part && part.model) || model, part), searches * WEB_SEARCH);
}

const LETTERS_PER_TOKEN = 4;
const TOKENS_PER_PICTURE = 1600;
const USUAL_REPLY = 1000;

/** Roughly, before anything is sent, to compare with what is left of the monthly limit. */
function expectedCost({ model, betas: _betas, ...body }: Params): number {
  let pictures = 0;
  const text = JSON.stringify(body, (key, value: unknown) => {
    // Most tools wait to be searched for. Until one is found it is not read, and not paid for.
    if ((value as { defer_loading?: boolean } | null)?.defer_loading) return undefined;
    if (key !== 'data' || typeof value !== 'string') return value;
    pictures++;
    return '';
  });
  return tokenCost(model, { input_tokens: text.length / LETTERS_PER_TOKEN + pictures * TOKENS_PER_PICTURE, output_tokens: USUAL_REPLY, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null });
}

// ---------------------------------------------------------------------------------------------------------------------
// Credentials

/** Whether the SDK finds a sign-in made with `ant auth login`, or a token service named in the environment. */
async function signedIn(): Promise<'login' | 'environment' | null> {
  try {
    const found = await loadConfigWithSource();
    if (!found) return null;
    if (!found.fromFile) return 'environment';
    // The profile stays behind after signing out, without its credentials.
    return found.config.authentication.type !== 'user_oauth' || (await loadCredentials()) ? 'login' : null;
  } catch {
    return null; // A profile that is named but missing or damaged.
  }
}

const notConnected = (message = 'Claude is not connected yet.'): ServerError => new ServerError('no_key', message, 'Open Settings and paste an Anthropic API key, or run “ant auth login” on this computer.', 401);

// ---------------------------------------------------------------------------------------------------------------------

interface Connection {
  key: string | null;
  client: Anthropic;
  /** Models that turned down the optional parts of a request on this account. They are not offered them again. */
  plain: Set<string>;
}

export interface ClaudeOptions {
  keys: KeyStore;
  spend: SpendLedger;
  /** Answers when a request names no model. */
  model(): string;
}

/** Without the parts an account or a model may not know yet. */
function plainly({ betas: _betas, fallbacks: _fallbacks, ...params }: Params): Params {
  if (!params.thinking) return params;
  const { display: _display, ...thinking } = params.thinking as { display?: unknown; type: 'adaptive' };
  return { ...params, thinking };
}

const isUnknownPart = (error: unknown): boolean => error instanceof BadRequestError && /\bbetas?\b|fallback|display/i.test(error.apiMessage ?? error.message);

export class Claude {
  private connection: Connection | undefined;

  constructor(private readonly options: ClaudeOptions) {}

  /** The saved key, then the environment, then a sign-in, which is the order the SDK follows as well. */
  async status(): Promise<Pick<ProviderStatus, 'hasKey' | 'source' | 'last4' | 'refused'>> {
    const own = this.options.keys.status('anthropic');
    if (own.hasKey) return own;
    const source = process.env.ANTHROPIC_AUTH_TOKEN ? 'environment' : await signedIn();
    return { hasKey: source !== null, source, last4: null };
  }

  async test(): Promise<string> {
    try {
      const { data } = await this.connect().client.models.list({ limit: 1 });
      return `Connected. The newest model on this account is ${data[0]?.display_name ?? 'not listed'}.`;
    } catch (error) {
      throw this.explain(error, false);
    }
  }

  async reply(c: Context): Promise<Response> {
    const { betas, model = this.options.model(), max_tokens, ...body } = await readBody(c, Body);
    const fallbacks = CAN_FALL_BACK.test(model);
    const wanted = [...new Set([...betas, ...(fallbacks ? [FALLBACK] : [])])];
    const params = { ...body, model, max_tokens: Math.min(max_tokens, MAX_TOKENS), ...(wanted.length && { betas: wanted }), ...(fallbacks && { fallbacks: 'default' }) } as Params;
    this.options.spend.check(expectedCost(params));

    const { stream, lines, bill } = await this.start(params, c.req.raw.signal).catch((error: unknown) => {
      throw this.explain(error, false);
    });
    this.options.keys.judged('anthropic', this.connection?.key ?? null, true);
    const projectId = c.req.header('x-cutroom-project') ?? null;
    const purpose = c.req.header('x-cutroom-purpose')?.replace(/[^\w -]/g, '').trim().slice(0, 40) || 'claude';
    stream.on('end', () => {
      const cost = bill();
      if (!cost) return;
      this.options.spend
        .record({ projectId: isId(projectId, 'prj') ? projectId : null, provider: 'anthropic', modelId: cost.model, purpose, usd: cost.usd, exact: false })
        .catch((error) => console.error('The cost of a reply could not be written down:', error));
    });
    return c.body(this.relay(stream, lines), 200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform' });
  }

  private connect(): Connection {
    const key = this.options.keys.get('anthropic');
    if (!this.connection || this.connection.key !== key) {
      const baseURL = vendorUrl('anthropic', '');
      this.connection = { key, client: new Anthropic({ ...(key && { apiKey: key }), ...(baseURL && { baseURL }) }), plain: new Set() };
    }
    return this.connection;
  }

  private async start(params: Params, signal: AbortSignal): Promise<Opened> {
    const { client, plain } = this.connect();
    if (plain.has(params.model)) return open(client, plainly(params), signal);
    try {
      return await open(client, params, signal);
    } catch (error) {
      if (!isUnknownPart(error)) throw error;
      const opened = await open(client, plainly(params), signal);
      plain.add(params.model);
      return opened;
    }
  }

  private relay(stream: Stream, lines: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
    const reader = lines.getReader();
    return new ReadableStream({
      pull: async (out) => {
        try {
          const { done, value } = await reader.read();
          if (!done) return out.enqueue(value);
        } catch (error) {
          const last: ClaudeStreamError = { type: 'cutroom-error', error: toApiError(this.explain(error, true)) };
          out.enqueue(new TextEncoder().encode(`${JSON.stringify(last)}\n`));
        }
        out.close();
      },
      // The window was closed or Stop was pressed. Whatever Claude writes from here on would be paid for and read by nobody.
      cancel: () => stream.abort(),
    });
  }

  private explain(error: unknown, started: boolean): ServerError {
    if (error instanceof ServerError) return error;
    if (error instanceof APIConnectionError) return new ServerError('vendor', 'Claude cannot be reached at the moment.', 'Check the internet connection and try again.', 502);
    if (error instanceof APIError) {
      const said = this.options.keys.redact(error.apiMessage ?? '');
      if (error.status === 413 || /prompt is too long|context (window|limit)/i.test(said)) return new ServerError('invalid', 'This is more than Claude can read at once.', 'Start a new conversation, or give it less to work with.', 413);
      const trouble = troubleOf(error.status ?? 0, error.type ?? '', said);
      if (trouble === 'key' && !this.connection?.key) return this.signInAgain();
      if (trouble === 'key') this.options.keys.judged('anthropic', this.connection!.key, false);
      const problem = vendorError(anthropic, trouble, said, error.status);
      const wait = Number(error.headers?.get('retry-after'));
      return trouble === 'busy' && wait > 0 ? new ServerError('busy', problem.message, `Try again in ${Math.ceil(wait)} seconds, or pick another model in Settings.`, 503) : problem;
    }
    if (error instanceof CredentialsError) {
      this.connection = undefined; // It would keep failing even after signing in.
      return notConnected();
    }
    // Before the reply starts, everything else the SDK reports is about a sign-in it could not use.
    if (!started && !this.connection?.key) return this.signInAgain();
    return new ServerError('vendor', 'The reply from Claude broke off.', 'Try again.', 502);
  }

  private signInAgain(): ServerError {
    this.connection = undefined;
    return notConnected('Your Anthropic sign-in on this computer does not work any more.');
  }
}

interface Opened {
  stream: Stream;
  lines: ReadableStream<Uint8Array>;
  /** What the reply cost so far, or null when Claude never began. */
  bill(): { model: string; usd: number } | null;
}

/** Resolves once Claude has accepted the request and starts to answer. */
async function open(client: Anthropic, params: Params, signal: AbortSignal): Promise<Opened> {
  const stream = client.beta.messages.stream(params, { signal });
  let reply: BetaMessage | undefined;
  let letters = 0;
  let complete = false;
  stream.on('streamEvent', (event, soFar) => {
    reply = soFar;
    if (event.type === 'message_delta') complete = true;
    if (event.type !== 'content_block_delta') return;
    const { delta } = event;
    letters += 'text' in delta ? delta.text.length : 'partial_json' in delta ? delta.partial_json.length : 'thinking' in delta ? delta.thinking.length : 0;
  });
  // Made before anything is awaited, because it only sees events from this moment on.
  const lines = stream.toReadableStream();
  await stream.withResponse();
  return {
    stream,
    lines,
    bill() {
      if (!reply) return null;
      const { model, usage } = reply;
      // Claude counts its words at the end. When the reply was broken off, its length has to do.
      return { model, usd: replyCost({ model, usage: complete ? usage : { ...usage, output_tokens: Math.max(usage.output_tokens, letters / LETTERS_PER_TOKEN) } }) };
    },
  };
}
