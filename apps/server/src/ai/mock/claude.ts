/**
 * The Messages API of Claude. What it says comes from a list of replies; without a fitting one it fills in the JSON shape it
 * was asked for, or repeats what it was told. It is as strict as the real one about the things that go wrong in long
 * conversations: a changed history, a tool call without its result, a schema with parts that are not supported.
 */
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { No, newId, readJson, type Answer, type Call, type Host, type StandIn } from './kit';

/** One scripted reply. The first one that fits is given. */
export interface Reply {
  /** A pattern to look for in the newest message, tool results included. A reply without one always fits. */
  when?: string;
  /** How often it can be given. Without a limit when left out. */
  times?: number;
  thinking?: string;
  text?: string;
  /** Sent as JSON text, for a request that asks for a fixed shape. */
  json?: unknown;
  tools?: { name: string; input: Record<string, unknown> }[];
  /** For example "max_tokens". Otherwise it follows from the rest. */
  stop?: string;
  /** Declined for this reason, for example "cyber". With a text beside it, another model answers when the request allows that. */
  refusal?: string;
  /** An HTTP error in place of a reply, or one that comes after `after` events. "cut" breaks off without a word. */
  error?: { status: number; type: string; message: string; retryAfter?: number } | 'cut';
  after?: number;
}

const OPUS_OR_SONNET = /^claude-(opus|sonnet)-/;
const MODELS = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5'];
const FALLBACK = 'server-side-fallback-2026-07-01';
const UPDATES = 'thinking-display-updates-2026-08-18';
const BINDING = 'thinking-binding-controls-2026-08-01';
const BETAS = new Set([FALLBACK, UPDATES, BINDING, 'mid-conversation-system-clear-at-2026-08-21', 'mid-conversation-output-config-2026-07-01', 'compact-2026-01-12']);

const cache = z.strictObject({ type: z.literal('ephemeral'), ttl: z.enum(['5m', '1h']).optional() }).nullable().optional();
const TextBlock = z.strictObject({ type: z.literal('text'), text: z.string().min(1, 'text content blocks must be non-empty'), cache_control: cache });
const Source = z.discriminatedUnion('type', [z.strictObject({ type: z.literal('base64'), media_type: z.enum(['image/jpeg', 'image/png', 'image/gif', 'image/webp']), data: z.string().min(1) }), z.strictObject({ type: z.literal('url'), url: z.url() })]);
const Picture = z.strictObject({ type: z.literal('image'), source: Source, cache_control: cache });
const Result = z.strictObject({ type: z.literal('tool_result'), tool_use_id: z.string(), content: z.string().or(z.array(TextBlock.or(Picture))).optional(), is_error: z.boolean().optional(), cache_control: cache });
const Use = z.strictObject({ type: z.literal('tool_use'), id: z.string(), name: z.string(), input: z.record(z.string(), z.unknown()), caller: z.unknown().optional(), cache_control: cache });
const Thought = z.strictObject({ type: z.literal('thinking'), thinking: z.string(), signature: z.string() });
const model = z.strictObject({ model: z.string() });
const Switch = z.strictObject({ type: z.literal('fallback'), from: model, to: model, trigger: z.unknown().optional() });
const Block = z.discriminatedUnion('type', [TextBlock, Picture, Result, Use, Thought, Switch]);
type Block = z.infer<typeof Block>;
const Message = z.strictObject({ role: z.enum(['user', 'assistant', 'system']), content: z.string().or(z.array(Block)), clear_at: z.literal('next_user_message').optional() });
type Message = z.infer<typeof Message>;
const Tool = z.looseObject({ type: z.string().optional(), name: z.string().regex(/^[\w-]{1,128}$/), description: z.string().optional(), input_schema: z.looseObject({ type: z.literal('object') }).optional(), strict: z.boolean().optional(), cache_control: cache });
const Request = z.strictObject({
  model: z.string(), max_tokens: z.int().min(1).max(128_000), messages: z.array(Message).min(1), system: z.string().or(z.array(TextBlock)).optional(), tools: z.array(Tool).optional(), cache_control: cache, stream: z.boolean().optional(),
  thinking: z.strictObject({ type: z.enum(['adaptive', 'disabled', 'enabled']), budget_tokens: z.int().optional(), display: z.enum(['omitted', 'summarized', 'updates']).optional(), block_binding: z.strictObject({ prefix_mismatch_behavior: z.enum(['error', 'drop_block']) }).optional() }).optional(),
  output_config: z.strictObject({ effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional(), format: z.strictObject({ type: z.literal('json_schema'), schema: z.record(z.string(), z.unknown()) }).optional() }).optional(),
  fallbacks: z.literal('default').or(z.array(model).min(1).max(3)).optional(),
});
type Request = z.infer<typeof Request>;

const sha = (text: string): string => createHash('sha256').update(text).digest('base64url').slice(0, 22);
const blocksOf = ({ content }: Pick<Message, 'content'>): Block[] => (typeof content === 'string' ? [{ type: 'text', text: content }] : content);
/** The same for the same meaning: the order of keys and the marks for the cache do not count. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (key, v: unknown) => (key === 'cache_control' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

// ---------------------------------------------------------------------------------------------------------------------
// What it refuses

const bad = (message: string, field = ''): No => new No('input', message, field);

/** Thinking belongs to the conversation in which it was written: the instructions, the tools and every message before it. */
const history = ({ system = [], tools = [] }: Request, before: Message[]): string =>
  sha(canonical([typeof system === 'string' ? [{ type: 'text', text: system }] : system, tools.toSorted((a, b) => (a.name < b.name ? -1 : 1)), before.map((m) => [m.role, blocksOf(m).filter((b) => b.type !== 'thinking')])]));
const sign = (writer: string, past: string, thought: string): string => Buffer.from([writer, past, sha(thought)].join(' ')).toString('base64');

function checkHistory(request: Request, betas: Set<string>): void {
  const binding = request.thinking?.block_binding;
  if (binding && !betas.has(BINDING)) throw bad('Extra inputs are not permitted', 'thinking.block_binding');
  request.messages.forEach((message, m) =>
    blocksOf(message).forEach((block, b) => {
      if (block.type !== 'thinking') return;
      const at = `messages.${m}.content.${b}`;
      const [writer, past, thought] = Buffer.from(block.signature, 'base64').toString().split(' ');
      if (thought !== sha(block.thinking)) throw bad(`${at}: Invalid \`signature\` in \`thinking\` block`);
      // Another model does not read it, so nothing depends on it.
      if (writer !== request.model || binding?.prefix_mismatch_behavior === 'drop_block' || past === history(request, request.messages.slice(0, m))) return;
      throw bad(
        `${at}: Invalid \`signature\` in \`thinking\` block. The block is bound to a different conversation. Remove the block, or set \`thinking.block_binding.prefix_mismatch_behavior\` to "drop_block". That setting requires the \`${BINDING}\` value in the \`anthropic-beta\` header.`,
      );
    }),
  );
}

function checkMessages({ messages }: Request): void {
  const at = (i: number) => messages[i]?.role;
  if (at(0) !== 'user') throw bad(at(0) === 'system' ? 'messages.0: a `system` message cannot be the first message' : 'messages: first message must use the "user" role');
  if (messages.at(-1)!.role === 'assistant') throw bad('This model does not support assistant message prefill. The conversation must end with a user message.');
  messages.forEach((message, i) => {
    const blocks = blocksOf(message);
    if (!blocks.length) throw bad(`messages.${i}: all messages must have non-empty content`);
    if (message.role === 'system') {
      if (blocks.some((b) => b.type !== 'text')) throw bad(`messages.${i}: \`system\` messages can only hold text`);
      if (at(i - 1) !== 'user' || (i < messages.length - 1 && at(i + 1) !== 'assistant')) throw bad(`messages.${i}: a \`system\` message must follow a user message, and be the last one or come before an assistant message`);
    }
    const uses = message.role === 'assistant' ? blocks.flatMap((b) => (b.type === 'tool_use' ? [b.id] : [])) : [];
    const next = messages[i + 1];
    const answered = next ? blocksOf(next).flatMap((b) => (b.type === 'tool_result' ? [b.tool_use_id] : [])) : [];
    const open = uses.filter((id) => !answered.includes(id));
    if (open.length) throw bad(`messages.${i}: \`tool_use\` ids were found without \`tool_result\` blocks immediately after: ${open.join(', ')}. Each \`tool_use\` block must have a corresponding \`tool_result\` block in the next message.`);
    const stray = message.role === 'user' && blocks.findIndex((b) => b.type === 'tool_result' && !(i > 0 && blocksOf(messages[i - 1]!).some((u) => u.type === 'tool_use' && u.id === b.tool_use_id)));
    if (typeof stray === 'number' && stray >= 0) throw bad(`messages.${i}.content.${stray}: unexpected \`tool_use_id\` found in \`tool_result\` blocks. Each \`tool_result\` block must have a corresponding \`tool_use\` block in the previous message.`);
    blocks.forEach((block, b) => {
      for (const picture of block.type === 'image' ? [block] : block.type === 'tool_result' && Array.isArray(block.content) ? block.content.filter((c) => c.type === 'image') : []) checkPicture(picture, `messages.${i}.content.${b}`);
    });
  });
}

const MAGIC: [string, RegExp][] = [['image/jpeg', /^\xff\xd8\xff/], ['image/png', /^\x89PNG/], ['image/gif', /^GIF8/], ['image/webp', /^RIFF.{4}WEBP/s]];

function checkPicture({ source }: z.infer<typeof Picture>, at: string): void {
  if (source.type === 'url') return;
  const start = Buffer.from(source.data.slice(0, 32), 'base64').toString('latin1');
  const found = MAGIC.find(([, magic]) => magic.test(start))?.[0];
  if (found !== source.media_type) throw bad(found ? `${at}.image.source.base64: The image was specified using the ${source.media_type} media type, but the image appears to be a ${found} image` : `${at}.image.source.base64.data: Could not process image`);
}

const SCHEMA_WORDS = new Set(['$schema', '$defs', '$ref', 'type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const', 'anyOf', 'allOf', 'format', 'pattern', 'title', 'description', 'default', 'examples', 'minItems']);
type Shape = Record<string, unknown>;

/** What a schema may hold when its answers are guaranteed to follow it. */
function checkSchema(schema: Shape, at: string): void {
  const type = String(Array.isArray(schema.type) ? schema.type[0] : (schema.type ?? ''));
  for (const word of Object.keys(schema)) if (!SCHEMA_WORDS.has(word)) throw bad(`For '${type}' type, property '${word}' is not supported`, at);
  if (Number(schema.minItems ?? 0) > 1) throw bad("For 'array' type, 'minItems' values other than 0 or 1 are not supported", at);
  if (type === 'object' && schema.additionalProperties !== false) throw bad("For 'object' type, 'additionalProperties' must be explicitly set to false", at);
  const inner = [schema.items, ...Object.values((schema.properties ?? {}) as Shape), ...Object.values((schema.$defs ?? {}) as Shape), ...((schema.anyOf ?? schema.allOf ?? []) as unknown[])];
  for (const part of inner) if (part && typeof part === 'object') checkSchema(part as Shape, at);
}

function checkRequest(call: Call): { request: Request; betas: Set<string> } {
  const betas = new Set(call.headers.get('anthropic-beta')?.split(',').map((b) => b.trim()).filter(Boolean));
  const unknown = [...betas].filter((b) => !BETAS.has(b));
  if (!call.headers.has('anthropic-version')) throw bad('anthropic-version: header is required');
  if (unknown.length) throw bad(`Unexpected value(s) \`${unknown.join('`, `')}\` for the \`anthropic-beta\` header. Please consult our documentation at docs.claude.com or try again without the header.`);
  const request = readJson(call, Request);
  const { model: name, thinking, output_config: { format } = {}, tools = [], fallbacks } = request;
  if (!MODELS.includes(name)) throw new No('gone', `model: ${name}`);
  if (thinking?.type === 'enabled' || (thinking?.type === 'disabled' && !name.startsWith('claude-haiku'))) throw bad(`\`thinking.type.${thinking.type}\` is not supported for this model. Use \`thinking.type.adaptive\` and \`output_config.effort\` to control thinking behavior.`);
  if (thinking?.display === 'updates' && !betas.has(UPDATES)) throw bad(`thinking.display: \`updates\` requires the \`${UPDATES}\` value in the \`anthropic-beta\` header.`);
  if (fallbacks && !betas.has(FALLBACK)) throw bad('Extra inputs are not permitted', 'fallbacks');
  if (fallbacks && !OPUS_OR_SONNET.test(name)) throw bad(`fallbacks: not supported for ${name}`);
  const marks = (canonicalMarks(request).match(/"cache_control":\{/g)?.length ?? 0);
  if (marks > 4) throw bad(`A maximum of 4 blocks with cache_control may be provided. Found ${marks}.`);
  if (new Set(tools.map((t) => t.name)).size < tools.length) throw bad('tools: Tool names must be unique.');
  tools.forEach((tool, i) => {
    if (!tool.type && !tool.input_schema) throw bad('Field required', `tools.${i}.input_schema`);
    if (tool.strict) checkSchema(tool.input_schema!, `tools.${i}.custom.input_schema`);
  });
  if (format) checkSchema(format.schema, 'output_config.format.schema');
  checkMessages(request);
  checkHistory(request, betas);
  return { request, betas };
}

/** Without what the person or a tool wrote, where the same words could stand by chance. */
const canonicalMarks = (request: Request): string => JSON.stringify(request, (key, v: unknown) => (typeof v === 'string' && key !== 'type' && key !== 'ttl' ? '' : v));

// ---------------------------------------------------------------------------------------------------------------------
// What it says

const PRICED_AS_PICTURE = 1600;
const SMALLEST_CACHED = 512;

interface Tokens {
  input_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
  cache_creation: { ephemeral_5m_input_tokens: number; ephemeral_1h_input_tokens: number };
}

/** What it costs to read a block: its words, and a price for every picture, which may also stand in what a tool has answered. */
function sizeOf(part: unknown): number {
  let pictures = 0;
  const words = JSON.stringify(part, (key, value: unknown) => (key === 'cache_control' ? undefined : (value as { type?: unknown } | null)?.type === 'image' ? void pictures++ : value)) ?? '';
  return pictures * PRICED_AS_PICTURE + Math.ceil(words.length / 4);
}

/** Counts what was read before under the same beginning, the way the real cache does. */
class Memory {
  private readonly seen = new Set<string>();

  read({ model: name, tools = [], system = [], messages, cache_control: automatic }: Request): Tokens {
    const parts = [...tools, ...(typeof system === 'string' ? [{ type: 'text', text: system }] : system), ...messages.flatMap(blocksOf)] as { type?: string; defer_loading?: boolean; cache_control?: { ttl?: string } | null }[];
    let beginning = name;
    let tokens = 0;
    const points = parts.map((part, i) => {
      beginning = sha(beginning + canonical(part));
      // A tool that waits to be searched for is not read, and not paid for, until it is found.
      tokens += part.defer_loading ? 0 : sizeOf(part);
      const mark = part.cache_control ?? (i === parts.length - 1 ? automatic : null);
      return { beginning, tokens, ttl: mark && (mark.ttl ?? '5m') };
    });
    const marked = points.filter((p) => p.ttl && p.tokens >= SMALLEST_CACHED);
    const read = points.findLast((p) => this.seen.has(p.beginning) && p.tokens <= (marked.at(-1)?.tokens ?? 0))?.tokens ?? 0;
    const hour = Math.max(0, (marked.findLast((p) => p.ttl === '1h')?.tokens ?? 0) - read);
    const stored = Math.max(0, (marked.at(-1)?.tokens ?? 0) - read);
    for (const p of marked) this.seen.add(p.beginning);
    return { input_tokens: tokens - read - stored, cache_read_input_tokens: read, cache_creation_input_tokens: stored, cache_creation: { ephemeral_5m_input_tokens: stored - hour, ephemeral_1h_input_tokens: hour } };
  }
}

type Said =
  | { type: 'fallback'; from: { model: string }; to: { model: string }; trigger: object }
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };

/** Something that fits the schema. Texts say what they stand for. */
function sample(schema: Shape, root: Shape, name = 'answer', nth = 1): unknown {
  if (typeof schema.$ref === 'string') return sample(((root.$defs ?? {}) as Record<string, Shape>)[schema.$ref.split('/').at(-1)!] ?? {}, root, name, nth);
  if ('const' in schema) return schema.const;
  if (Array.isArray(schema.enum)) return schema.enum[(nth - 1) % schema.enum.length];
  const choices = (schema.anyOf ?? schema.allOf) as Shape[] | undefined;
  if (choices) return sample(choices.find((c) => c.type !== 'null') ?? {}, root, name, nth);
  switch (Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type) {
    case 'object':
      return Object.fromEntries(Object.entries((schema.properties ?? {}) as Record<string, Shape>).map(([key, value]) => [key, sample(value, root, key, nth)]));
    case 'array':
      return [1, 2, 3].map((i) => sample((schema.items ?? {}) as Shape, root, name.replace(/s$/, ''), i));
    case 'number':
    case 'integer':
      return nth;
    case 'boolean':
      return true;
    default:
      return `Sample ${name.replace(/([A-Z])/g, ' $1').toLowerCase()} ${nth}`;
  }
}

/** The words of the newest message, with what tools answered. */
const newest = ({ messages }: Request): string => blocksOf(messages.at(-1)!).map((b) => (b.type === 'text' ? b.text : b.type === 'tool_result' ? canonical(b.content ?? '') : '')).join('\n');

const LETTERS = 24;
const pieces = (text: string): string[] => text.match(new RegExp(`[^]{1,${LETTERS}}`, 'g')) ?? [];

/** A block as it is announced, and what is then added to it bit by bit. */
function inPieces(block: Said): [start: object, deltas: object[]] {
  switch (block.type) {
    case 'text':
      return [{ ...block, text: '' }, pieces(block.text).map((text) => ({ type: 'text_delta', text }))];
    case 'tool_use':
      return [{ ...block, input: {} }, pieces(JSON.stringify(block.input)).map((partial_json) => ({ type: 'input_json_delta', partial_json }))];
    case 'thinking':
      return [{ ...block, thinking: '', signature: '' }, [...pieces(block.thinking).map((thinking) => ({ type: 'thinking_delta', thinking })), { type: 'signature_delta', signature: block.signature }]];
    case 'fallback':
      return [block, []];
  }
}

const ERRORS = {
  key: [401, 'authentication_error', 'invalid x-api-key'], plan: [403, 'permission_error', 'Your API key does not have permission to use the specified resource.'], credit: [400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'],
  busy: [529, 'overloaded_error', 'Overloaded'], refused: [400, 'invalid_request_error', 'Output blocked by content filtering policy'], input: [400, 'invalid_request_error', ''], gone: [404, 'not_found_error', 'Not found'], broken: [500, 'api_error', 'Internal server error'],
} as const;

export function claude({ delayMs }: Host, replies: Reply[]): StandIn {
  const memory = new Memory();
  const given = new Map<Reply, number>();
  const pick = (words: string): Reply | undefined => {
    const reply = replies.find((r) => (r.times === undefined || (given.get(r) ?? 0) < r.times) && (!r.when || new RegExp(r.when, 'i').test(words)));
    if (reply) given.set(reply, (given.get(reply) ?? 0) + 1);
    return reply;
  };

  function write(request: Request, script: Reply) {
    const { model: asked, output_config: { format } = {}, thinking, fallbacks, messages } = request;
    const tokens = memory.read(request);
    const saved = script.refusal && script.text !== undefined && fallbacks ? (fallbacks === 'default' ? 'claude-opus-4-8' : fallbacks[0]!.model) : null;
    const declined = script.refusal && !saved;
    const shown = thinking?.display === 'summarized' || (thinking?.display === 'updates' && !!script.tools?.length);
    const thought = shown ? (script.thinking ?? '') : '';
    const text = script.json !== undefined ? JSON.stringify(script.json) : (script.text ?? (format ? JSON.stringify(sample(format.schema, format.schema)) : ''));
    const content: Said[] = [];
    if (saved) content.push({ type: 'fallback', from: { model: asked }, to: { model: saved }, trigger: { type: 'refusal', category: script.refusal } });
    if (!declined) {
      if (thinking?.type !== 'disabled' && OPUS_OR_SONNET.test(saved ?? asked)) content.push({ type: 'thinking', thinking: thought, signature: sign(saved ?? asked, history(request, messages), thought) });
      if (text) content.push({ type: 'text', text });
      for (const { name, input } of script.tools ?? []) content.push({ type: 'tool_use', id: `toolu_${newId(9)}`, name, input });
    }
    const output = Math.ceil((canonical(content).length + (script.thinking ?? '').length) / 4);
    const usage = { ...tokens, output_tokens: declined ? 0 : output, service_tier: 'standard' };
    const attempt = (type: string, writer: string, out: number) => ({ type, model: writer, ...tokens, output_tokens: out });
    return {
      message: {
        id: `msg_${newId(9)}`, type: 'message', role: 'assistant', model: saved ?? asked, content,
        stop_reason: script.stop ?? (declined ? 'refusal' : script.tools?.length ? 'tool_use' : 'end_turn'), stop_sequence: null, stop_details: declined ? { type: 'refusal', category: script.refusal, explanation: 'The request was declined by a safety classifier.' } : null,
        usage: { ...usage, iterations: saved ? [attempt('message', asked, 0), attempt('fallback_message', saved, output)] : [attempt('message', asked, usage.output_tokens)] },
      },
    };
  }

  async function* events({ message }: ReturnType<typeof write>, { error, after = 0 }: Reply): AsyncIterable<string> {
    let left = error ? after : Infinity;
    const { content, usage, stop_reason, stop_details, ...head } = message;
    function* all(): Iterable<{ type: string; [key: string]: unknown }> {
      yield { type: 'message_start', message: { ...head, content: [], stop_reason: null, stop_details: null, usage: { ...usage, output_tokens: 1 } } };
      yield { type: 'ping' };
      for (const [index, block] of content.entries()) {
        const [empty, deltas] = inPieces(block);
        yield { type: 'content_block_start', index, content_block: empty };
        for (const delta of deltas) yield { type: 'content_block_delta', index, delta };
        yield { type: 'content_block_stop', index };
      }
      yield { type: 'message_delta', delta: { stop_reason, stop_sequence: null, stop_details }, usage };
      yield { type: 'message_stop' };
    }
    for (const event of all()) {
      if (left-- <= 0) break;
      yield `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
      if (delayMs) await sleep(Math.min(40, delayMs / 100));
    }
    if (error === 'cut') throw new Error('The reply was cut off on purpose.');
    if (error) yield `event: error\ndata: ${JSON.stringify({ type: 'error', error: { type: error.type, message: error.message } })}\n\n`;
  }

  const problem = (status: number, type: string, message: string, retryAfter?: number): Answer => {
    const id = `req_${newId(9)}`;
    return { status, headers: { 'request-id': id, ...(retryAfter !== undefined && { 'retry-after': String(retryAfter) }) }, body: { type: 'error', error: { type, message }, request_id: id } };
  };

  return {
    key: ({ headers }) => headers.get('x-api-key') ?? /^Bearer (\S+)$/.exec(headers.get('authorization') ?? '')?.[1] ?? null,
    say({ trouble, message, field }) {
      const [status, type, words] = ERRORS[trouble];
      return problem(status, type, [field, message || words].filter(Boolean).join(': '));
    },
    routes: [
      { on: 'GET', path: /^\/v1\/models$/, answer: () => ({ body: { data: MODELS.map((id) => ({ type: 'model', id, display_name: id.replace(/^claude-(\w)(\w+)-(\d)-(\d)$/, (_, a: string, b: string, c: string, d: string) => `Claude ${a.toUpperCase()}${b} ${c}.${d}`), created_at: '2026-12-01T00:00:00Z' })), has_more: false, first_id: MODELS[0], last_id: MODELS.at(-1) } }) },
      {
        on: 'POST', path: /^\/v1\/messages$/, paid: 'now',
        answer(call) {
          const { request } = checkRequest(call);
          const words = newest(request);
          const reply = pick(words) ?? (request.output_config?.format ? {} : { text: `This is the stand-in for Claude. It was told: ${words.slice(0, 400) || 'a picture, without words'}` });
          if (reply.error && reply.error !== 'cut' && reply.after === undefined) return problem(reply.error.status, reply.error.type, reply.error.message, reply.error.retryAfter);
          const made = write(request, reply);
          return request.stream ? { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'request-id': `req_${newId(9)}` }, events: events(made, reply) } : { headers: { 'request-id': `req_${newId(9)}` }, body: made.message };
        },
      },
    ],
  };
}
