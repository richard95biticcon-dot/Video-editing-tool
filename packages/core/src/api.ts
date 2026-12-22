/**
 * The contract between the browser and the local server. Both sides import these types, so a mismatch is a compile
 * error. Every route is under /api, speaks JSON unless noted, and answers errors as { error: ApiError }.
 */
import type { AiShare } from './mark';
import type { Asset, AssetRole, Bin, Project, ProjectKind, Transcript } from './types';

/**
 * Asset fields a person or the AI edits in the project. After the import, the project's value wins for these; every other
 * field describes the file and is the server's to say.
 */
export const EDITABLE_ASSET_FIELDS = ['name', 'tags', 'role', 'description', 'favorite', 'binId', 'rights', 'syntheticPerson'] as const satisfies readonly (keyof Asset)[];

export interface ApiError {
  /** Stable, for code: "not_found", "conflict", "no_key", "budget", "vendor", "invalid", "busy", "unsupported". */
  code: string;
  /** For people: what happened. */
  message: string;
  /** What to do about it. */
  hint?: string;
}

/** Sent on every request that changes something. A page on another site cannot add it, which blocks cross-site requests. */
export const CLIENT_HEADER = 'x-cutroom';

// ---------------------------------------------------------------------------------------------------------------------
// Projects

/** GET /api/projects -> ProjectSummary[]   POST /api/projects { name, kind } -> OpenProject */
export interface CreateProjectBody {
  name: string;
  kind: ProjectKind;
}

/** GET /api/projects/:id   (also POST /api/projects/:id/duplicate, POST /api/projects/:id/restore { backup }) */
export interface OpenProject {
  project: Project;
  /** Goes up by one with every save. */
  rev: number;
  jobs: Job[];
}

/** PUT /api/projects/:id -> { rev }.  409 with code "conflict" when someone saved in between. */
export interface SaveProjectBody {
  project: Project;
  rev: number;
}

/** GET /api/projects/:id/backups */
export interface ProjectBackup {
  id: string;
  savedAt: number;
  sizeBytes: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Media
//
// POST   /api/projects/:id/assets?name=&path=&role=&binId=   raw file body -> ImportResult
//        "path" is the relative folder path of a dropped folder; bins are created to match it.
// POST   /api/projects/:id/assets/url    { url, name?, role?, binId? } -> ImportResult
// POST   /api/projects/:id/assets/link   { path } -> ImportResult       links a file or folder on this computer without copying it
// GET    /media/:projectId/:assetId/:file                               Range requests supported
// POST   /api/projects/:id/assets/:assetId/analyze { what: AnalysisKind[] } -> { job }
// PUT    /api/projects/:id/assets/:assetId/faces   FaceTrack -> { asset }     located in the browser
// GET    /api/projects/:id/assets/:assetId/transcript -> Transcript
// PUT    /api/projects/:id/assets/:assetId/transcript   Transcript -> { asset }
// POST   /api/projects/:id/assets/:assetId/retry -> { asset }            runs the import steps again
// POST   /api/projects/:id/assets/:assetId/cutout?name=   raw mp4 body   a grayscale H.264 matte made in the browser, same
//        size, length and frame times as the picture -> ImportResult: a new asset with the same picture, now see-through

export interface ImportResult {
  assets: Asset[];
  bins: Bin[];
  /** Files that were left out, with a reason a person can act on. */
  skipped: { name: string; reason: string }[];
}

export type AnalysisKind = 'silence' | 'scenes' | 'loudness' | 'beats';

export type MediaFile = 'original' | 'proxy' | 'mezzanine' | 'audio' | 'peaks' | 'thumbs' | 'poster' | 'matte';

// ---------------------------------------------------------------------------------------------------------------------
// Jobs: anything slow

export type JobKind = 'import' | 'analyze' | 'generate' | 'transcribe' | 'export' | 'download';

/**
 * "unknown" is deliberate. When the connection drops while a paid request is being sent, the vendor may or may not have
 * charged for it. The app never sends such a request again by itself; it asks.
 */
export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'unknown';

export interface Job {
  id: string;
  projectId: string;
  kind: JobKind;
  title: string;
  status: JobStatus;
  /** 0..1, or null when it cannot be measured. */
  progress: number | null;
  message?: string;
  error?: ApiError;
  createdAt: number;
  updatedAt: number;
  /** The media being made or worked on. */
  assetId?: string;
  provider?: ProviderId;
  modelId?: string;
  estimateUsd?: number;
  costUsd?: number;
  request?: GenerateRequest;
  /** For exports. */
  downloadUrl?: string;
  fileName?: string;
  sizeBytes?: number;
}

// POST /api/jobs/:id/cancel -> { job }      POST /api/jobs/:id/retry -> { job }       DELETE /api/jobs/:id (dismiss)

/** WebSocket /api/events. The server pushes these for every project. */
export type ServerEvent =
  | { type: 'hello'; version: string }
  /** Added or changed. Always the complete record. */
  | { type: 'asset'; projectId: string; asset: Asset; bins?: Bin[] }
  | { type: 'job'; job: Job }
  | { type: 'job-removed'; jobId: string }
  | { type: 'transcript'; projectId: string; assetId: string }
  | { type: 'spend'; spend: SpendSummary }
  | { type: 'settings' }
  /** Something on the shelf was added, changed or deleted. */
  | { type: 'shelf' }
  | { type: 'outside'; status: OutsideStatus }
  /** Only to the window that is asked to do it. */
  | { type: 'outside-call'; callId: string; client: string; name: string; input: unknown }
  | { type: 'outside-stop'; callId: string };

// ---------------------------------------------------------------------------------------------------------------------
// Other assistants on this computer
//
// Claude Code, the Claude app and others start "scripts/mcp.mjs", which passes their calls to the server. The server hands them
// to the window in front, where the copilot's tools do the work, and sends the answer back.
//
// GET /api/outside -> OutsideStatus      PUT /api/outside { on } -> OutsideStatus

export interface OutsideStatus {
  on: boolean;
  /** What another assistant has to start to be connected. */
  command: { program: string; args: string[]; env: Record<string, string> };
  /** Who called last, and when. */
  last: { client: string; at: number } | null;
}

/** A tool as the window offers it to assistants outside of it. */
export interface OfferedTool {
  name: string;
  title: string;
  description: string;
  input_schema: Record<string, unknown>;
  /** It only looks. */
  reads?: boolean;
}

export interface OutsideAnswer {
  text: string;
  failed?: boolean;
  /** In base64. */
  pictures?: { type: string; data: string }[];
}

/** What a window tells the server, over the socket that brings it the events. */
export type WindowMessage =
  /** Sent when it opens, and whenever the project changes or the window comes to the front. `projectId` is null until a project can be worked on. */
  | { type: 'window'; projectId: string | null; tools?: OfferedTool[] }
  | { type: 'answer'; callId: string; answer: OutsideAnswer }
  /** The call waits for something, such as a yes to a price. Null when it goes on. */
  | { type: 'waiting'; callId: string; what: string | null };

// ---------------------------------------------------------------------------------------------------------------------
// AI

export type ProviderId = 'anthropic' | 'fal' | 'elevenlabs' | 'openai' | 'google' | 'heygen' | 'hedra' | 'pexels' | 'pixabay' | 'local';

export type Capability =
  | 'text-to-image'
  | 'edit-image'
  | 'remove-background'
  | 'upscale-image'
  | 'text-to-video'
  | 'image-to-video'
  | 'edit-video'
  | 'upscale-video'
  | 'remove-video-background'
  | 'lipsync'
  | 'avatar'
  | 'voiceover'
  | 'transcribe'
  | 'sound-effect'
  | 'music'
  | 'clean-voice'
  | 'clone-voice';

export interface ModelParam {
  key: string;
  label: string;
  type: 'number' | 'select' | 'toggle' | 'text';
  default: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string | number; label: string }[];
  about?: string;
}

export type ModelInput = 'image' | 'endImage' | 'video' | 'audio' | 'references' | 'mask';

export interface ModelInfo {
  /** "<provider>/<name>", e.g. "elevenlabs/eleven_multilingual_v2". */
  id: string;
  provider: ProviderId;
  capability: Capability;
  name: string;
  /** What it is good at, for the picker and for the AI choosing between models. */
  about: string;
  tier: 'fast' | 'standard' | 'best';
  /** Used when nobody picks a model; the first default with a working key wins. */
  isDefault?: boolean;
  needsPrompt: boolean;
  /** The prompt is what will be said, word for word. True for every voiceover model and for presenters that read a text. */
  script?: boolean;
  inputs: { required: ModelInput[]; optional: ModelInput[]; maxReferences?: number };
  params: ModelParam[];
  /** `usd` per unit. null when the vendor does not publish it. */
  price: { unit: 'image' | 'second' | 'minute' | 'hour' | 'thousand characters' | 'item' | 'megapixel'; usd: number; note?: string } | null;
  /** False when its key is missing. */
  available: boolean;
  /** Runs without any key. */
  free?: boolean;
  /** Runs inside the browser instead of through POST /api/ai/generate; the app uploads the result as a normal file. */
  inBrowser?: boolean;
}

/** GET /api/ai/models?capability= -> ModelInfo[] */

export interface GenerateRequest {
  projectId: string;
  capability: Capability;
  modelId?: string;
  prompt?: string;
  /** Asset ids. */
  inputs?: { image?: string; endImage?: string; video?: string; audio?: string; references?: string[]; mask?: string };
  /** Model settings by ModelParam.key, plus the shared ones: aspect ("9:16"), seconds, voiceId, speed, language, seed. */
  params?: Record<string, string | number | boolean>;
  /** Names the resulting media. */
  name?: string;
  role?: AssetRole;
  tags?: string[];
  binId?: string | null;
  /** The estimate the user saw and accepted. The server refuses to start a paid job that costs noticeably more. */
  approvedUsd?: number;
}

/** POST /api/ai/estimate  GenerateRequest -> Estimate */
export interface Estimate {
  model: ModelInfo;
  usd: number | null;
  /** e.g. "8 s at $0.07 per second". */
  explain: string;
  /** Set when a budget would block it. */
  blocked?: ApiError;
}

/** POST /api/ai/generate  GenerateRequest -> GenerateResponse. The asset exists at once with status "processing". */
export interface GenerateResponse {
  job: Job;
  asset: Asset;
}

export interface Voice {
  id: string;
  provider: ProviderId;
  name: string;
  /** e.g. "warm American woman, 30s". */
  about: string;
  labels: Record<string, string>;
  previewUrl?: string;
  languages?: string[];
}

/** GET /api/ai/voices?provider= -> Voice[] */

/** POST /api/ai/voices  CloneVoiceBody -> Voice */
export interface CloneVoiceBody {
  projectId: string;
  name: string;
  /** Recordings or videos in which only this person speaks. One or two minutes together are enough. */
  assetIds: string[];
  description?: string;
  /** The person to whom the voice belongs has agreed. Refused without it. */
  consent: boolean;
  removeNoise?: boolean;
}

/** Somebody ready-made who can read a script on camera. GET /api/ai/avatars -> Presenter[] */
export interface Presenter {
  /** For the `avatarId` setting. */
  id: string;
  name: string;
  about: string;
  orientation: string | null;
  /** Speaks when no other voice is picked. */
  voiceId: string | null;
  previewUrl?: string;
  previewVideoUrl?: string;
}

export interface StockItem {
  id: string;
  provider: ProviderId;
  kind: 'video' | 'image';
  title: string;
  previewUrl: string;
  /** Short looping preview for video. */
  previewVideoUrl?: string;
  width: number;
  height: number;
  duration: number;
  author: string;
  authorUrl: string;
  pageUrl: string;
  /** Passed back unchanged to import it. */
  downloadUrl: string;
}

/** GET /api/stock?q=&kind=&aspect=&page= -> { items, page, more }     POST /api/projects/:id/assets/stock { item } -> ImportResult */

/**
 * POST /api/ai/product-page { url } -> ProductPage. Read from the page's own metadata, no AI involved.
 * Pictures are imported afterwards with POST /api/projects/:id/assets/url.
 */
export interface ProductPage {
  url: string;
  title: string;
  description: string;
  brand: string;
  price: string;
  images: string[];
  rating: string;
  reviews: string[];
  /** Readable text of the page, at most 20 000 characters, for the AI to work from. */
  text: string;
}

/**
 * POST /api/ai/claude
 * Body: a Messages API request (model, system, messages, tools, output_config…). The server adds the credentials, checks
 * the budget, streams the reply back as newline-delimited events for MessageStream.fromReadableStream, and records the cost.
 * Extra header x-cutroom-purpose labels the spend ("copilot", "hooks", …); x-cutroom-project ties it to a project.
 * A reply that breaks off midway ends with one ClaudeStreamError line.
 */
export interface ClaudeStreamError {
  type: 'cutroom-error';
  error: ApiError;
}

/** Which Claude writes and edits. The first one is the default. */
export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-6', name: 'Opus 5.6', about: 'Best judgement for scripts and edits', input: 4, output: 20 },
  { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', about: 'Half the price, nearly as good', input: 2, output: 10 },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', about: 'Very cheap, for simple edits', input: 0.1, output: 0.5 },
] as const;

// ---------------------------------------------------------------------------------------------------------------------
// Settings, keys and spend

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  /** What a key unlocks, in the user's terms. */
  unlocks: string;
  keyUrl: string;
  /** Placeholder that shows what the key looks like. */
  keyHint: string;
  hasKey: boolean;
  /** Where the key came from. Keys themselves never leave the server. */
  source: 'saved' | 'environment' | 'login' | null;
  last4: string | null;
}

export interface Settings {
  providers: ProviderStatus[];
  /** USD. null = no limit. */
  monthlyBudget: number | null;
  /** Generations at or below this start without asking. 0 = always ask. */
  askAbove: number;
  /** Preferred model per capability. */
  defaults: Partial<Record<Capability, string>>;
  /** How hard the copilot thinks. */
  copilotEffort: 'low' | 'medium' | 'high';
  /** One of CLAUDE_MODELS. */
  claudeModel: string;
  /** Where projects are stored on this computer. */
  dataDir: string;
  ffmpeg: { version: string; encoders: string[] } | null;
}

/**
 * GET /api/settings -> Settings                      PUT /api/settings  Partial<…> -> Settings
 * PUT /api/settings/keys/:provider { key: string | null } -> Settings
 * POST /api/settings/keys/:provider/test -> { ok, message }
 */
export type SettingsPatch = Partial<Pick<Settings, 'monthlyBudget' | 'askAbove' | 'defaults' | 'copilotEffort' | 'claudeModel'>>;

export interface SpendEntry {
  id: string;
  at: number;
  projectId: string | null;
  provider: ProviderId;
  modelId: string;
  /** "copilot", "hooks", or the capability. */
  purpose: string;
  usd: number;
  /** False when the amount is worked out from list prices instead of reported by the vendor. */
  exact: boolean;
  jobId?: string;
}

/** GET /api/spend -> SpendSummary & { entries: SpendEntry[] } (newest 200) */
export interface SpendSummary {
  today: number;
  month: number;
  byProvider: Partial<Record<ProviderId, number>>;
  byProject: Record<string, number>;
  monthlyBudget: number | null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Export
//
// 1. POST /api/projects/:id/exports ExportRequest -> { job }
// 2. WebSocket /api/exports/:jobId/frames   binary messages in order, answered with ExportAck so memory stays flat
// 3. PUT  /api/exports/:jobId/audio         WAV body (skipped when hasAudio is false)
// 4. POST /api/exports/:jobId/finish -> { job }   the job turns "done" and gets downloadUrl

export type ExportFormat = 'mp4' | 'mov' | 'webm' | 'gif' | 'png' | 'wav' | 'mp3';

export interface ExportRequest {
  sequenceId: string;
  /** Without extension. The server makes it safe and unique. */
  name: string;
  format: ExportFormat;
  /** h264 and h265 for mp4, prores for mov, vp9 for webm. */
  codec?: 'h264' | 'h265' | 'prores' | 'vp9';
  quality: 'draft' | 'standard' | 'high';
  width: number;
  height: number;
  /** As a fraction, because 29.97 is really 30000/1001. */
  fps: [num: number, den: number];
  frames: number;
  hasAudio: boolean;
  /**
   * What the frame socket carries. "nv12": raw BT.709 limited-range frames, one per message. "rgba": raw frames, for
   * alpha and stills. "h264": an Annex B stream already encoded in the browser, which the server only packages.
   */
  transport: 'nv12' | 'rgba' | 'h264';
  /** Also write captions next to the video. */
  subtitles?: string;
  /** Says inside an MP4 or MOV file that AI made all or some of it. */
  madeWithAi?: AiShare;
}

export interface ExportAck {
  /** Frames (or bytes for h264) written so far. The browser keeps at most a few messages in flight. */
  received: number;
  error?: ApiError;
}

/** GET /api/projects/:id/exports -> Job[]  (finished exports, newest first)      GET /api/exports/:jobId/file */

export type { Transcript };
