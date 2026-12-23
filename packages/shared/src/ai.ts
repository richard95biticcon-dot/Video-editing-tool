import { z } from 'zod';
import type { Tier } from './core.ts';

/**
 * Contracts of the AI coach, the AI tools and "connect your API credits".
 *
 *   GET    /api/ai/status                         -> AiStatus
 *   PUT    /api/ai/key            SaveAiKeyInput   -> AiStatus          (validated with a live call)
 *   POST   /api/ai/key/test                        -> AiKeyTestResult
 *   PUT    /api/ai/key/model      SetOwnModelInput -> AiStatus
 *   DELETE /api/ai/key                             -> AiStatus
 *   GET    /api/ai/credits/ledger                  -> Page<CreditLedgerEntry>
 *   GET    /api/ai/usage?days=30                   -> AiUsageSummary
 *
 *   GET    /api/ai/conversations?lessonId=         -> Page<CoachConversation>
 *   GET    /api/ai/conversations/:id               -> CoachConversationDetail
 *   PATCH  /api/ai/conversations/:id  RenameConversationInput -> CoachConversation
 *   DELETE /api/ai/conversations/:id               -> {}
 *   POST   /api/ai/chat           CoachChatInput   -> text/event-stream of CoachStreamEvent
 *
 *   POST   /api/ai/tools/:toolId/run  (the tool's input) -> text/event-stream of ToolStreamEvent
 *   GET    /api/ai/lessons?trackId=                -> AiLessonOption[]   (lesson picker of the action plan tool)
 *   GET    /api/ai/tools/:toolId/runs              -> Page<AiToolRun>
 *   GET    /api/ai/tools/runs/:id                  -> AiToolRun
 *   DELETE /api/ai/tools/runs/:id                  -> {}
 *
 *   GET    /api/ai/admin/connection                -> AiAdminConnection   (admins)
 *   PUT    /api/ai/admin/connection  SaveAiKeyInput -> AiAdminConnection
 *   POST   /api/ai/admin/connection/test           -> AiKeyTestResult
 *   DELETE /api/ai/admin/connection                -> AiAdminConnection
 *   PUT    /api/ai/admin/model    SetModelInput    -> AiAdminConnection
 *   POST   /api/ai/admin/credits  GrantCreditsInput -> GrantCreditsResult
 */

// ---------------------------------------------------------------------------
// Models and list prices
// ---------------------------------------------------------------------------

export const AI_MODEL_IDS = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2'] as const;
export type AiModelId = (typeof AI_MODEL_IDS)[number];

export const DEFAULT_AI_MODEL: AiModelId = 'claude-opus-5-6';

/** List prices in US dollars per million tokens. Cache writes use the 5-minute rate (1.25 x input). */
export interface AiModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
  cacheReadPerMTok: number;
  cacheWritePerMTok: number;
  /** Some models bill a higher rate card once the prompt passes a size threshold. */
  longPrompt?: { aboveTokens: number; inputPerMTok: number; outputPerMTok: number; cacheReadPerMTok: number; cacheWritePerMTok: number };
}

export interface AiModel extends AiModelPrice {
  id: AiModelId;
  name: string;
  /** one line for the model picker */
  description: string;
  /** whether a declined request can be retried on another model by the API itself */
  refusalFallback: boolean;
}

export const AI_MODELS: readonly AiModel[] = [
  {
    id: 'claude-opus-5-6',
    name: 'Claude Opus 5.6',
    description: 'The default. Strong reasoning for coaching and critiques. Needs 30-day data retention on the API account.',
    inputPerMTok: 4,
    outputPerMTok: 20,
    cacheReadPerMTok: 0.2,
    cacheWritePerMTok: 5,
    refusalFallback: true,
  },
  {
    id: 'claude-sonnet-5-6',
    name: 'Claude Sonnet 5.6',
    description: 'Half the price of Opus and quicker. A good balance for busy communities.',
    inputPerMTok: 2,
    outputPerMTok: 10,
    cacheReadPerMTok: 0.1,
    cacheWritePerMTok: 2.5,
    refusalFallback: true,
  },
  {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    description: 'The fastest and cheapest. Fine for quick questions; less depth on hard critiques.',
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    cacheReadPerMTok: 0.01,
    cacheWritePerMTok: 0.125,
    longPrompt: { aboveTokens: 100_000, inputPerMTok: 0.5, outputPerMTok: 2.5, cacheReadPerMTok: 0.05, cacheWritePerMTok: 0.625 },
    refusalFallback: false,
  },
  {
    id: 'claude-fable-5-2',
    name: 'Claude Fable 5.2',
    description: 'The most capable model, at twice the price of Opus. Replies take longer. Needs 30-day data retention.',
    inputPerMTok: 8,
    outputPerMTok: 40,
    cacheReadPerMTok: 0.2,
    cacheWritePerMTok: 10,
    refusalFallback: true,
  },
];

/**
 * Prices of the models the API may hand a declined request to (server-side refusal fallback).
 * They are never selectable; they exist so that a fallback attempt is costed at its own rate.
 */
export const AI_FALLBACK_MODEL_PRICES: Readonly<Record<string, AiModelPrice>> = {
  'claude-opus-5-5': { inputPerMTok: 4, outputPerMTok: 20, cacheReadPerMTok: 0.2, cacheWritePerMTok: 5 },
  'claude-opus-5': { inputPerMTok: 5, outputPerMTok: 25, cacheReadPerMTok: 0.5, cacheWritePerMTok: 6.25 },
  'claude-opus-4-8': { inputPerMTok: 5, outputPerMTok: 25, cacheReadPerMTok: 0.5, cacheWritePerMTok: 6.25 },
  'claude-sonnet-5-5': { inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.1, cacheWritePerMTok: 2.5 },
  'claude-sonnet-5': { inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.2, cacheWritePerMTok: 2.5 },
  'claude-fable-5-1': { inputPerMTok: 10, outputPerMTok: 50, cacheReadPerMTok: 0.25, cacheWritePerMTok: 12.5 },
};

export const isAiModelId = (value: unknown): value is AiModelId => AI_MODEL_IDS.includes(value as AiModelId);

export const aiModel = (id: AiModelId): AiModel => AI_MODELS.find((model) => model.id === id) ?? (AI_MODELS[0] as AiModel);

/** The price of any model that can serve a request; an unknown id is costed as `fallback`. */
export function aiPriceFor(modelId: string | null | undefined, fallback: AiModelId): AiModelPrice {
  if (isAiModelId(modelId)) return aiModel(modelId);
  if (modelId && Object.hasOwn(AI_FALLBACK_MODEL_PRICES, modelId)) return AI_FALLBACK_MODEL_PRICES[modelId] as AiModelPrice;
  return aiModel(fallback);
}

// ---------------------------------------------------------------------------
// Credits: one credit is one US cent of list-price API cost
// ---------------------------------------------------------------------------

export interface AiTokenUsage {
  /** prompt tokens billed at the full input rate (not cached) */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export const EMPTY_AI_USAGE: AiTokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** One credit, in billionths of a US dollar (a cent). All cost arithmetic is done in whole nano-dollars. */
export const NANO_USD_PER_CREDIT = 10_000_000;

const nanoPerToken = (usdPerMTok: number): number => Math.round(usdPerMTok * 1000);

/** List-price cost of one model call, in nano-dollars (exact integer arithmetic). */
export function aiCostNanoUsd(usage: AiTokenUsage, price: AiModelPrice): number {
  const promptTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const card = price.longPrompt && promptTokens > price.longPrompt.aboveTokens ? price.longPrompt : price;
  return (
    usage.inputTokens * nanoPerToken(card.inputPerMTok) +
    usage.outputTokens * nanoPerToken(card.outputPerMTok) +
    usage.cacheReadTokens * nanoPerToken(card.cacheReadPerMTok) +
    usage.cacheWriteTokens * nanoPerToken(card.cacheWritePerMTok)
  );
}

/** Credits for a cost: rounded up to the next whole cent, and at least 1 for any call that used tokens. */
export function creditsForCost(nanoUsd: number): number {
  if (nanoUsd <= 0) return 0;
  return Math.max(1, Math.ceil(nanoUsd / NANO_USD_PER_CREDIT));
}

export const creditsForUsage = (usage: AiTokenUsage, price: AiModelPrice): number => creditsForCost(aiCostNanoUsd(usage, price));

/**
 * When credits come back, in the words every screen uses. It describes what the server does: a top-up to the
 * plan's allowance on the first AI request of each calendar month (UTC), and on a move to a higher plan only
 * the part of the new allowance the member has not been given yet that month, so changing plans back and forth
 * never adds credits twice.
 */
export const AI_CREDITS_RULE =
  "AI credits are topped up to your plan's allowance at the start of every calendar month (UTC). When you move to a higher plan, the part of its allowance you have not been given yet that month is added right away.";

/** The most a call can cost: the whole prompt written to the cache, plus `outputTokens` of reply. */
export function worstCaseNanoUsd(promptTokens: number, outputTokens: number, price: AiModelPrice): number {
  return aiCostNanoUsd({ inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: promptTokens, outputTokens }, price);
}

/**
 * How many reply tokens a credit balance can pay for after a prompt of `promptTokens`, priced at the worst
 * case. Used to cap `max_tokens`, so that one reply cannot cost more than the member has.
 */
export function affordableOutputTokens(balance: number, promptTokens: number, price: AiModelPrice): number {
  const card = price.longPrompt && promptTokens > price.longPrompt.aboveTokens ? price.longPrompt : price;
  const left = balance * NANO_USD_PER_CREDIT - worstCaseNanoUsd(promptTokens, 0, price);
  return Math.max(0, Math.floor(left / nanoPerToken(card.outputPerMTok)));
}

// ---------------------------------------------------------------------------
// Connections
// ---------------------------------------------------------------------------

/** "platform" spends the member's AI credits; "own" is the member's own API key and spends none. */
export type AiConnectionKind = 'platform' | 'own';

export const AiApiKeySchema = z
  .string({ error: 'Paste your API key' })
  .trim()
  .min(1, 'Paste your API key')
  .max(300, 'That is too long to be an API key')
  .regex(/^sk-ant-[A-Za-z0-9_-]{16,}$/, 'That does not look like an Anthropic API key. Keys start with "sk-ant-".');

export const SaveAiKeySchema = z.object({ apiKey: AiApiKeySchema });
export type SaveAiKeyInput = z.infer<typeof SaveAiKeySchema>;

export const AiModelIdSchema = z.enum(AI_MODEL_IDS, { error: 'Choose one of the available models' });

export const SetModelSchema = z.object({ model: AiModelIdSchema });
export type SetModelInput = z.infer<typeof SetModelSchema>;

/** `null` follows the community's model. */
export const SetOwnModelSchema = z.object({ model: AiModelIdSchema.nullable() });
export type SetOwnModelInput = z.infer<typeof SetOwnModelSchema>;

export interface AiOwnKey {
  /** display form only, e.g. "sk-ant-…a1b2"; the key itself is never returned */
  maskedKey: string;
  /** "invalid" after the API rejected the key; requests fail until it is replaced, tested again or removed */
  status: 'active' | 'invalid';
  /** the model this member chose for their own key; null follows the community's model */
  model: AiModelId | null;
  savedAt: string;
  lastUsedAt: string | null;
}

export interface AiCreditsSummary {
  balance: number;
  /** what the member's plan tops the balance up to every month */
  monthlyAllowance: number;
  /** start of the next calendar month (UTC), when the next top-up is due */
  nextTopUpAt: string;
}

export interface AiStatus {
  /** the connection the next request will use; null when AI is not set up for this member */
  connection: AiConnectionKind | null;
  platformConnected: boolean;
  /** the model the next request will use */
  model: AiModelId;
  ownKey: AiOwnKey | null;
  credits: AiCreditsSummary;
  /** AI tools need the Pro plan or an own key */
  toolsAccess: boolean;
  tier: Tier;
}

export interface AiKeyTestResult {
  ok: boolean;
  /** a sentence a member can read */
  message: string;
  model: AiModelId;
  latencyMs: number;
}

export interface AiAdminConnection {
  connected: boolean;
  /** where the active platform key comes from */
  source: 'saved' | 'environment' | null;
  maskedKey: string | null;
  /** a key saved here wins over ANTHROPIC_API_KEY; removing it falls back to the environment key */
  savedKey: { maskedKey: string; savedAt: string } | null;
  environmentKey: boolean;
  model: AiModelId;
  /** members with their own key connected */
  ownKeys: number;
}

export const GrantCreditsSchema = z.object({
  /** a member's handle or email address */
  member: z.string().trim().min(1, 'Enter a handle or an email address').max(254),
  amount: z.coerce
    .number({ error: 'Enter a number of credits' })
    .int('Use a whole number')
    .min(1, 'Grant at least 1 credit')
    .max(100_000, 'Grant 100,000 credits or fewer at a time'),
  note: z.string().trim().max(200, 'Use 200 characters or fewer').default(''),
});
export type GrantCreditsInput = z.input<typeof GrantCreditsSchema>;

export interface GrantCreditsResult {
  handle: string;
  name: string;
  granted: number;
  balance: number;
}

export const CREDIT_LEDGER_KINDS = ['usage', 'monthly_topup', 'plan_change', 'admin_grant'] as const;
export type CreditLedgerKind = (typeof CREDIT_LEDGER_KINDS)[number];

export interface CreditLedgerEntry {
  id: string;
  kind: CreditLedgerKind;
  /** negative when credits were spent */
  delta: number;
  balanceAfter: number;
  /** what it was for, e.g. "Coach reply" or "Monthly top-up to 600 (Pro)" */
  note: string;
  createdAt: string;
}

export const AI_FEATURES = ['coach', 'lesson_coach', 'offer-grader', 'hook-lab', 'copy-critique', 'lesson-action-plan'] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export interface AiUsageDay {
  /** UTC date, YYYY-MM-DD */
  date: string;
  requests: number;
  credits: number;
  inputTokens: number;
  outputTokens: number;
}

export interface AiUsageSummary {
  /** one entry per day of the window, oldest first, including days without use */
  days: AiUsageDay[];
  totals: { requests: number; credits: number; inputTokens: number; outputTokens: number; ownKeyRequests: number };
  byFeature: { feature: string; requests: number; credits: number }[];
}

export const UsageQuerySchema = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) });

// ---------------------------------------------------------------------------
// Coach
// ---------------------------------------------------------------------------

/** How an assistant message ended. Only "complete", "stopped" and "truncated" carry usable text. */
export type CoachMessageStatus = 'complete' | 'stopped' | 'truncated' | 'refused';

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  /** Markdown */
  content: string;
  status: CoachMessageStatus;
  /** credits charged for this reply (0 on an own key, and always 0 for member messages) */
  credits: number;
  createdAt: string;
}

export interface CoachConversation {
  id: string;
  title: string;
  /** the lesson this conversation is grounded in, if any */
  lessonId: string | null;
  /** null when there is no lesson, or it is no longer in the library */
  lessonTitle: string | null;
  messageCount: number;
  /** a short plain-text excerpt of the latest message */
  preview: string;
  /** sample data created by the seed command */
  demo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CoachConversationDetail {
  conversation: CoachConversation;
  messages: CoachMessage[];
}

export const COACH_MESSAGE_MAX = 6000;

export const CoachChatSchema = z.object({
  /** omit to start a new conversation */
  conversationId: z.string().min(1).max(40).optional(),
  message: z.string().trim().min(1, 'Write a message first').max(COACH_MESSAGE_MAX, `Keep messages under ${COACH_MESSAGE_MAX.toLocaleString('en-US')} characters`),
  /** grounds a new conversation in one lesson; ignored for an existing conversation */
  lessonId: z.string().min(3).max(200).optional(),
});
export type CoachChatInput = z.infer<typeof CoachChatSchema>;

export const RenameConversationSchema = z.object({
  title: z.string().trim().min(1, 'Give the conversation a title').max(120, 'Use 120 characters or fewer'),
});
export type RenameConversationInput = z.infer<typeof RenameConversationSchema>;

export const ConversationListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(500).optional(),
  lessonId: z.string().min(3).max(200).optional(),
});

/** First event of a chat stream: the turn was accepted and persisted. */
export interface CoachStartEvent {
  conversation: CoachConversation;
  userMessage: CoachMessage;
  /** the id the reply will be stored under */
  assistantMessageId: string;
  /** true when this request created the conversation */
  created: boolean;
  connection: AiConnectionKind;
  model: AiModelId;
}

export interface CoachDeltaEvent {
  text: string;
}

/** Last event of a successful chat stream. */
export interface CoachDoneEvent {
  conversation: CoachConversation;
  /** The stored reply. When `status` is "refused" the text streamed so far must be discarded. */
  message: CoachMessage;
  stopReason: string;
  /** set when the reply hit its length limit: "credits" means the limit was lowered to fit the balance */
  truncatedBy: 'credits' | 'length' | null;
  usage: AiTokenUsage;
  credits: { charged: number; balance: number };
  connection: AiConnectionKind;
  /** the model that produced the reply (a fallback model when the selected one declined) */
  model: string;
}

export type CoachStreamEvent =
  | { event: 'start'; data: CoachStartEvent }
  | { event: 'delta'; data: CoachDeltaEvent }
  | { event: 'done'; data: CoachDoneEvent };

/**
 * `details` of an `ai_not_configured` or `ai_error` failure, so clients can show the right state.
 * `connection` says whose credentials failed: "own" is the member's key, "platform" the community's, which only
 * an admin can repair.
 */
export interface AiErrorDetails {
  reason:
    | 'not_connected'
    | 'invalid_key'
    | 'billing'
    | 'model_unavailable'
    | 'overloaded'
    | 'spend_limit'
    | 'timeout'
    | 'connection'
    | 'refused'
    | 'invalid_output'
    | 'truncated'
    | 'provider';
  connection: AiConnectionKind | null;
  /** set when the failed attempt was still billed: the credits it cost and the balance after it */
  charged?: number;
  balance?: number;
}

// ---------------------------------------------------------------------------
// Tools: single-shot, structured results
// ---------------------------------------------------------------------------

export const AI_TOOL_IDS = ['offer-grader', 'hook-lab', 'copy-critique', 'lesson-action-plan'] as const;
export type AiToolId = (typeof AI_TOOL_IDS)[number];
export const isAiToolId = (value: unknown): value is AiToolId => AI_TOOL_IDS.includes(value as AiToolId);

/** The lowest plan that includes the tools. Members with their own key can use them on any plan. */
export const AI_TOOLS_TIER: Tier = 'pro';

export interface AiToolInfo {
  id: AiToolId;
  name: string;
  tagline: string;
  description: string;
  /** whose idea the tool applies; shown with the result */
  attribution: string;
}

export const AI_TOOLS: readonly AiToolInfo[] = [
  {
    id: 'offer-grader',
    name: 'Offer Grader',
    tagline: 'Score your offer on the four value levers and find the bottleneck.',
    description: 'Paste an offer. Get a score for each lever of the value equation, the one lever holding the offer back, and specific fixes.',
    attribution: "Uses the value equation from Alex Hormozi's $100M Offers: dream outcome, perceived likelihood, time delay, and effort and sacrifice.",
  },
  {
    id: 'hook-lab',
    name: 'Hook Lab',
    tagline: 'Opening lines for a topic, audience and platform, grouped by angle.',
    description: 'Describe what you are publishing and who it is for. Get hooks grouped by the angle they take, with a note on when each angle fits.',
    attribution: 'Angles follow common direct-response and editorial practice; no single originator.',
  },
  {
    id: 'copy-critique',
    name: 'Copy Critique',
    tagline: 'Line-level notes on your copy, then a rewrite.',
    description: 'Paste a page, an email or an ad. Get notes tied to the exact lines they are about, ordered by how much they matter, and a rewrite that applies them.',
    attribution: 'Notes follow established copy-editing and direct-response practice; no single originator.',
  },
  {
    id: 'lesson-action-plan',
    name: 'Lesson Action Plan',
    tagline: 'Turn one lesson into a plan for your business.',
    description: 'Pick a lesson you can open. Get a short, ordered plan that applies it to your business profile, with a measure of success.',
    attribution: 'Built from the lesson you choose and the sources it credits.',
  },
];

export const aiTool = (id: AiToolId): AiToolInfo => AI_TOOLS.find((tool) => tool.id === id) ?? (AI_TOOLS[0] as AiToolInfo);

// --- Offer Grader -------------------------------------------------------------------------------------------

export const VALUE_LEVERS = ['dream_outcome', 'perceived_likelihood', 'time_delay', 'effort_sacrifice'] as const;
export type ValueLever = (typeof VALUE_LEVERS)[number];

export const VALUE_LEVER_LABELS: Record<ValueLever, { name: string; question: string; direction: 'raise' | 'lower' }> = {
  dream_outcome: { name: 'Dream outcome', question: 'How much does the buyer want the result?', direction: 'raise' },
  perceived_likelihood: { name: 'Perceived likelihood', question: 'How sure is the buyer that it will work for them?', direction: 'raise' },
  time_delay: { name: 'Time delay', question: 'How long until the buyer sees a result?', direction: 'lower' },
  effort_sacrifice: { name: 'Effort and sacrifice', question: 'How much work and risk does the buyer take on?', direction: 'lower' },
};

export const OfferGraderInputSchema = z.object({
  offer: z.string().trim().min(40, 'Describe the offer in a few sentences (at least 40 characters)').max(4000, 'Keep the offer under 4,000 characters'),
  audience: z.string().trim().max(400, 'Use 400 characters or fewer').default(''),
  price: z.string().trim().max(120, 'Use 120 characters or fewer').default(''),
});
export type OfferGraderInput = z.infer<typeof OfferGraderInputSchema>;

const Score = z.number().int().min(1).max(10);

export const OfferGraderOutputSchema = z.object({
  summary: z.string().describe('Two or three plain sentences on how strong the offer is and why.'),
  levers: z
    .array(
      z.object({
        lever: z.enum(VALUE_LEVERS),
        score: Score.describe('1 (weak) to 10 (strong). For time_delay and effort_sacrifice a high score means little delay and little effort for the buyer.'),
        assessment: z.string().describe('One or two sentences explaining the score.'),
        evidence: z.string().describe('The words from the offer this is based on, quoted exactly, or "" if the offer says nothing about it.'),
      }),
    )
    .describe('Exactly one entry per lever, in the order dream_outcome, perceived_likelihood, time_delay, effort_sacrifice.'),
  bottleneck: z.object({
    lever: z.enum(VALUE_LEVERS),
    why: z.string().describe('Why improving this lever would raise the perceived value the most.'),
  }),
  fixes: z
    .array(
      z.object({
        title: z.string(),
        lever: z.enum(VALUE_LEVERS),
        change: z.string().describe('What to change, concretely.'),
        example: z.string().describe('Example wording or structure the member could use.'),
        effort: z.enum(['low', 'medium', 'high']).describe('How much work the change is for the seller.'),
      }),
    )
    .describe('Three to five fixes, the bottleneck lever first.'),
  rewrittenOffer: z.string().describe('The offer restated in two to four sentences with the fixes applied. No invented numbers or guarantees.'),
  caveats: z.array(z.string()).describe('What you could not judge from the text, and assumptions you made. Empty if none.'),
});
export type OfferGraderOutput = z.infer<typeof OfferGraderOutputSchema>;

// --- Hook Lab -----------------------------------------------------------------------------------------------

export const HOOK_PLATFORMS = [
  { id: 'short_video', label: 'Short video (first line spoken)' },
  { id: 'linkedin', label: 'LinkedIn post' },
  { id: 'x', label: 'X post' },
  { id: 'email_subject', label: 'Email subject line' },
  { id: 'ad_headline', label: 'Ad headline' },
  { id: 'youtube_title', label: 'YouTube title' },
  { id: 'blog_headline', label: 'Article headline' },
  { id: 'landing_page', label: 'Landing page headline' },
] as const;
export type HookPlatform = (typeof HOOK_PLATFORMS)[number]['id'];
const HOOK_PLATFORM_IDS = HOOK_PLATFORMS.map((platform) => platform.id) as [HookPlatform, ...HookPlatform[]];

export const HOOK_TONES = ['plain', 'bold', 'warm', 'playful', 'expert'] as const;
export type HookTone = (typeof HOOK_TONES)[number];

export const HookLabInputSchema = z.object({
  topic: z.string().trim().min(10, 'Say what the piece is about (at least 10 characters)').max(600, 'Keep the topic under 600 characters'),
  audience: z.string().trim().max(400, 'Use 400 characters or fewer').default(''),
  platform: z.enum(HOOK_PLATFORM_IDS, { error: 'Choose where this will be published' }),
  tone: z.enum(HOOK_TONES).default('plain'),
});
export type HookLabInput = z.infer<typeof HookLabInputSchema>;

export const HookLabOutputSchema = z.object({
  groups: z
    .array(
      z.object({
        angle: z.string().describe('A short name for the angle, e.g. "Contrarian", "Specific result", "Mistake to avoid", "Story".'),
        whenItFits: z.string().describe('One sentence on when this angle works for this audience and platform.'),
        hooks: z
          .array(
            z.object({
              text: z.string().describe('The hook itself, ready to use, sized for the platform.'),
              note: z.string().describe('What it promises or the tension it opens, in a few words.'),
            }),
          )
          .describe('Two or three hooks.'),
      }),
    )
    .describe('Four or five groups, each a different angle.'),
  bestBet: z.object({
    text: z.string().describe('The one hook to test first, copied exactly from the groups.'),
    reason: z.string(),
  }),
  testingTip: z.string().describe('One concrete way to test two of these hooks against each other on this platform.'),
});
export type HookLabOutput = z.infer<typeof HookLabOutputSchema>;

// --- Copy Critique ------------------------------------------------------------------------------------------

export const COPY_FORMATS = [
  { id: 'sales_page', label: 'Sales page' },
  { id: 'landing_page', label: 'Landing page' },
  { id: 'email', label: 'Email' },
  { id: 'ad', label: 'Ad' },
  { id: 'social_post', label: 'Social post' },
  { id: 'other', label: 'Something else' },
] as const;
export type CopyFormat = (typeof COPY_FORMATS)[number]['id'];
const COPY_FORMAT_IDS = COPY_FORMATS.map((format) => format.id) as [CopyFormat, ...CopyFormat[]];

export const CopyCritiqueInputSchema = z.object({
  copy: z.string().trim().min(40, 'Paste the copy you want reviewed (at least 40 characters)').max(6000, 'Keep the copy under 6,000 characters'),
  goal: z.string().trim().max(300, 'Use 300 characters or fewer').default(''),
  audience: z.string().trim().max(400, 'Use 400 characters or fewer').default(''),
  format: z.enum(COPY_FORMAT_IDS, { error: 'Choose what kind of copy this is' }),
});
export type CopyCritiqueInput = z.infer<typeof CopyCritiqueInputSchema>;

export const CopyCritiqueOutputSchema = z.object({
  verdict: z.string().describe('Two or three plain sentences: what works, and the single biggest problem.'),
  strengths: z.array(z.string()).describe('One to three things worth keeping. Empty if nothing stands out.'),
  notes: z
    .array(
      z.object({
        quote: z.string().describe('The exact line or phrase from the copy this note is about, copied character for character.'),
        issue: z.string().describe('What is wrong, in a few words.'),
        why: z.string().describe('Why it costs clarity, belief or action for this reader.'),
        suggestion: z.string().describe('Replacement wording, or the specific change to make.'),
        severity: z.enum(['high', 'medium', 'low']),
      }),
    )
    .describe('Four to eight notes in the order the lines appear in the copy.'),
  rewrite: z.string().describe('The full copy rewritten with the notes applied, in Markdown. Keep the facts; do not invent proof, numbers or testimonials.'),
  changes: z.array(z.string()).describe('Three to five bullet points summarising what the rewrite changed.'),
});
export type CopyCritiqueOutput = z.infer<typeof CopyCritiqueOutputSchema>;

// --- Lesson Action Plan -------------------------------------------------------------------------------------

export const PLAN_TIMEFRAMES = [
  { id: 'this_week', label: 'This week' },
  { id: 'two_weeks', label: 'Two weeks' },
  { id: 'thirty_days', label: '30 days' },
] as const;
export type PlanTimeframe = (typeof PLAN_TIMEFRAMES)[number]['id'];
const PLAN_TIMEFRAME_IDS = PLAN_TIMEFRAMES.map((timeframe) => timeframe.id) as [PlanTimeframe, ...PlanTimeframe[]];

export const LessonActionPlanInputSchema = z.object({
  lessonId: z.string({ error: 'Choose a lesson' }).min(3, 'Choose a lesson').max(200),
  focus: z.string().trim().max(500, 'Use 500 characters or fewer').default(''),
  timeframe: z.enum(PLAN_TIMEFRAME_IDS).default('this_week'),
});
export type LessonActionPlanInput = z.infer<typeof LessonActionPlanInputSchema>;

export const LessonActionPlanOutputSchema = z.object({
  goal: z.string().describe('One sentence: what the member will have done by the end of the timeframe.'),
  successMetric: z.string().describe('The one number or observable result that shows it worked, and how to read it.'),
  steps: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string().describe('What to do, specific to this business. Two to four sentences.'),
        timeEstimate: z.string().describe('A rough, honest estimate such as "30 minutes" or "half a day".'),
        doneWhen: z.string().describe('How the member knows this step is finished.'),
      }),
    )
    .describe('Three to six steps in the order to do them.'),
  firstStep: z.string().describe('What to do in the next 15 minutes to get started.'),
  risks: z
    .array(z.object({ risk: z.string(), mitigation: z.string() }))
    .describe('One to three things likely to go wrong, each with a way to handle it.'),
  assumptions: z.array(z.string()).describe('What you assumed about the business because the profile did not say. Empty if none.'),
});
export type LessonActionPlanOutput = z.infer<typeof LessonActionPlanOutputSchema>;

/** One row of the lesson picker: every published lesson of a track, with whether this member can open it. */
export interface AiLessonOption {
  id: string;
  title: string;
  module: number;
  order: number;
  locked: boolean;
}

export const LessonOptionsQuerySchema = z.object({ trackId: z.string().min(1).max(80) });

// --- Tool runs ----------------------------------------------------------------------------------------------

export interface AiToolIo {
  'offer-grader': { input: OfferGraderInput; output: OfferGraderOutput };
  'hook-lab': { input: HookLabInput; output: HookLabOutput };
  'copy-critique': { input: CopyCritiqueInput; output: CopyCritiqueOutput };
  'lesson-action-plan': { input: LessonActionPlanInput; output: LessonActionPlanOutput };
}

export const AI_TOOL_SCHEMAS = {
  'offer-grader': { input: OfferGraderInputSchema, output: OfferGraderOutputSchema },
  'hook-lab': { input: HookLabInputSchema, output: HookLabOutputSchema },
  'copy-critique': { input: CopyCritiqueInputSchema, output: CopyCritiqueOutputSchema },
  'lesson-action-plan': { input: LessonActionPlanInputSchema, output: LessonActionPlanOutputSchema },
} as const;

export type AiToolRun<T extends AiToolId = AiToolId> = {
  [K in T]: {
    id: string;
    toolId: K;
    input: AiToolIo[K]['input'];
    output: AiToolIo[K]['output'];
    /** for a lesson action plan: the title of the lesson at the time of the run */
    subject: string;
    credits: number;
    /** sample data created by the seed command */
    demo: boolean;
    createdAt: string;
  };
}[T];

export interface AiToolRunResult<T extends AiToolId = AiToolId> {
  run: AiToolRun<T>;
  usage: AiTokenUsage;
  credits: { charged: number; balance: number };
  connection: AiConnectionKind;
  model: string;
}

/** First event of a tool run: the input was accepted and the model is working on it. */
export interface ToolStartEvent {
  toolId: AiToolId;
  connection: AiConnectionKind;
  model: AiModelId;
}

/**
 * A tool run answers as a stream, because a structured result can take minutes and a silent connection is cut
 * by proxies: `start`, keep-alive comments while the model works, then one `done` with the stored result. A
 * failure after `start` arrives as an `error` event carrying `{ code, message, details }`.
 */
export type ToolStreamEvent<T extends AiToolId = AiToolId> = { event: 'start'; data: ToolStartEvent } | { event: 'done'; data: AiToolRunResult<T> };
