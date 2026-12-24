/**
 * The contract between the browser and the local server. Both sides import these types, so a mismatch is a compile
 * error. Every route is under /api, speaks JSON unless noted, and answers errors as { error: ApiError }.
 */
import type { Chapter } from './chapters';
import type { Client } from './clients';
import type { Found } from './contents';
import type { AiShare } from './mark';
import type { ShelfContents, ShelfFacts, ShelfKind } from './shelf';
import type { Asset, AssetRole, Bin, Footprint, LabelColor, Lesson, Project, ProjectKind, SharedPage, Transcript } from './types';

/**
 * Asset fields a person or the AI edits in the project. After the import, the project's value wins for these; every other
 * field describes the file and is the server's to say.
 */
export const EDITABLE_ASSET_FIELDS = ['name', 'tags', 'role', 'description', 'favorite', 'label', 'binId', 'rights', 'syntheticPerson', 'subclips', 'filmedFor', 'inset', 'still'] as const satisfies readonly (keyof Asset)[];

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

/** GET /api/projects -> ProjectSummary[]   POST /api/projects CreateProjectBody -> OpenProject */
export interface CreateProjectBody {
  name: string;
  kind: ProjectKind;
  /** A template from the shelf to start from. It decides about the kind then. Without one, the standard brand kit comes along. */
  template?: string;
  /** For whom it is made. Their brand kit and their product come along. */
  client?: string;
  /** The product of that client it is about, from the shelf. Null: none yet. Left out: the only one there is. */
  product?: string | null;
}

/** GET /api/projects/:id   (also POST /api/projects/:id/duplicate { backup? }, POST /api/projects/:id/restore { backup }) */
export interface OpenProject {
  project: Project;
  /** Goes up by one with every save. */
  rev: number;
  jobs: Job[];
  /** For whom it is made. */
  client?: Client;
}

/** PUT /api/projects/:id -> { rev }.  409 with code "conflict" when someone saved in between. */
export interface SaveProjectBody {
  project: Project;
  rev: number;
}

/**
 * An earlier state of a project. The app keeps some by itself and thins them out; the ones with a name stay until a person deletes them.
 *
 * GET    /api/projects/:id/backups -> ProjectBackup[]           newest first
 * POST   /api/projects/:id/backups { name, note? }              keeps the project as it was last saved -> ProjectBackup
 * GET    /api/projects/:id/backups/:backup -> { project }       to look at; nothing changes
 * PUT    /api/projects/:id/backups/:backup { name, note? }      names one, or gives it another name -> ProjectBackup
 * DELETE /api/projects/:id/backups/:backup                      only for ones with a name
 */
export interface ProjectBackup {
  id: string;
  savedAt: number;
  sizeBytes: number;
  name?: string;
  note?: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Clients: for whom projects are made. Their brand kits, products and pieces are on the shelf, marked with their id
//
// GET    /api/clients -> Client[]                    by name
// POST   /api/clients  ClientBody -> Client
// PUT    /api/clients/:id  Partial<ClientBody> -> Client
// DELETE /api/clients/:id                            only when nothing belongs to it any more
// PUT    /api/projects/:id/place  PlaceBody -> ProjectSummary
// GET    /api/search?q= -> ProjectFound[]            looks at everything that is written or said in the projects

export interface ClientBody {
  name: string;
  color: LabelColor;
  note?: string;
  away?: boolean;
  /** The whole list, as it should be. */
  learned?: Lesson[];
}

/** Where a project stands in the list of projects. Only what is named changes. */
export interface PlaceBody {
  name?: string;
  away?: boolean;
  /** Null: for nobody in particular. */
  clientId?: string | null;
  /** Puts the brand kit and the product of the new client in the place of those that are in the project. */
  dress?: boolean;
}

export interface ProjectFound {
  id: string;
  /** Empty when its name says it already. */
  found: Found[];
}

// ---------------------------------------------------------------------------------------------------------------------
// A whole project as one file, to keep it or to take it to another computer
//
// GET  /api/projects/:id/pack -> PackFacts
// GET  /api/projects/:id/pack/file?small=1 -> the file, put together while it is sent
// POST /api/projects/open  the bytes of such a file -> OpenProject

/** Ordinary tar archives. The first thing in one is a file with this name, so a project can be told from its first bytes. */
export const PACK_MARK = 'cutroom.json';
export const PACK_ENDING = '.cutroom';

export interface PackFacts {
  /** How the file is called. */
  name: string;
  sizeBytes: number;
  /** Without what can be made from the originals again. */
  smallBytes: number;
  files: number;
  versions: number;
  /** Media whose file is not on this computer any more, and media that is not ready yet. Neither is in the file. */
  lost: string[];
  unfinished: string[];
}

// ---------------------------------------------------------------------------------------------------------------------
// The shelf: styles, looks, effects, pieces, brand kits, products and templates, kept on this computer for every project
//
// GET    /api/shelf -> ShelfItem[]                 newest first; pieces and templates without their content and media
//        ?project=<id>: only what may be seen in that project, which is nothing of another client
// GET    /api/shelf/:id -> ShelfItem
// POST   /api/shelf  SaveToShelfBody -> ShelfItem  the media it needs is copied from the project
// PUT    /api/shelf/:id  ShelfChange -> ShelfItem
// DELETE /api/shelf/:id
// POST   /api/shelf/:id/use { projectId } -> ShelfUse
// GET    /api/shelf/:id/picture      GET /api/shelf/:id/media/:assetId/:file

export interface ShelfItemOf<K extends ShelfKind> {
  id: string;
  kind: K;
  name: string;
  note?: string;
  /** The client it is kept for. Without one it is there for every project: see clients.ts. */
  clientId?: string;
  createdAt: number;
  updatedAt: number;
  /** Null for things that are drawn from their content. */
  pictureUrl: string | null;
  /** How many files come with it, and how large the originals are together. */
  files: number;
  sizeBytes: number;
  /** Those files. The addresses work without a project. Empty in a list when the content is left out. */
  assets: Asset[];
  /** The brand kit new projects start with: those of its client, or those without one. */
  standard?: boolean;
  /** Of pieces and templates. */
  facts?: ShelfFacts;
  /** Null where it was left out of a list because it can be large. */
  content: ShelfContents[K] | null;
}
export type ShelfItem = { [K in ShelfKind]: ShelfItemOf<K> }[ShelfKind];

export type SaveToShelfBody = {
  projectId: string;
  name: string;
  note?: string;
  /** A small JPEG, PNG or WebP as a data address. */
  picture?: string;
  /** Takes the place of this one. */
  replaces?: string;
  /** Whose it is. Left out: that of the project. Null: it is kept for every project. */
  clientId?: string | null;
} & ({ [K in Exclude<ShelfKind, 'template'>]: { kind: K; content: ShelfContents[K] } }[Exclude<ShelfKind, 'template'>]
  /** Made by the server from the project as it was last saved. */
  | { kind: 'template'; withMedia: boolean });

export interface ShelfChange {
  name?: string;
  note?: string;
  standard?: boolean;
  /** Null: for every project. */
  clientId?: string | null;
}

/** The item with its content, and its media as it is in the project now. */
export interface ShelfUse {
  item: ShelfItem;
  assets: Asset[];
}

// ---------------------------------------------------------------------------------------------------------------------
// Media
//
// POST   /api/projects/:id/assets?name=&path=&role=&binId=   raw file body -> ImportResult
//        "path" is the relative folder path of a dropped folder; bins are created to match it.
//        &cutOf=&model=&points=: the picture that this one was cut out of in the browser, what did it, and where somebody clicked
// POST   /api/projects/:id/assets/url    { url, name?, role?, binId? } -> ImportResult       a file, a sharing link, or the feed of a podcast
// POST   /api/projects/:id/assets/link   { path, into? } -> ImportResult links a file or folder on this computer without copying it.
//        "into" names a folder of the library, which is made when there is none
// POST   /api/projects/:id/assets/look   LookBody -> FilesThere          which files that somebody misses are on this computer. Imports nothing
// GET    /media/:projectId/:assetId/:file                               Range requests supported
// POST   /api/projects/:id/assets/:assetId/analyze { what: AnalysisKind[] } -> { job }
// PUT    /api/projects/:id/assets/:assetId/faces   FaceTrack -> { asset }     located in the browser
// GET    /api/projects/:id/assets/:assetId/transcript -> Transcript
// PUT    /api/projects/:id/assets/:assetId/transcript   Transcript -> { asset }
// POST   /api/projects/:id/assets/:assetId/transcript   raw .srt or .vtt -> { asset }   for this recording, whatever the file is called
// POST   /api/projects/:id/assets/:assetId/retry -> { asset }            runs the import steps again
// POST   /api/projects/:id/assets/:assetId/relink { path } -> { asset }  a linked file lies somewhere else now. What is known about it stays
// POST   /api/projects/:id/assets/:assetId/cutout?name=   raw mp4 body   a grayscale H.264 matte made in the browser, same
//        size, length and frame times as the picture -> ImportResult: a new asset with the same picture, now see-through.
//        &from=&to= (seconds): only this part was cut out, and one empty frame stands for all before it, one for the rest
//        &model=&points=: what made it, and where somebody clicked, so that it can be made again
// GET    /api/projects/:id/assets/:assetId/layers -> LayersOfFile        what a Photoshop file is made of
// GET    /api/projects/:id/assets/:assetId/layers/:layer                 a small PNG of one layer or group, for lists
// POST   /api/projects/:id/assets/:assetId/layers/:layer -> ImportResult one layer or group as a PNG of its own, in a folder named after the file

/** "board" is an artboard: one design of several in the same file. "smart" is what Photoshop calls a smart object. */
export type LayerKind = 'group' | 'board' | 'picture' | 'text' | 'shape' | 'smart' | 'fill' | 'adjustment' | 'empty';

export interface LayerInfo {
  /** Its number in the file. A higher one lies further up. */
  id: number;
  name: string;
  kind: LayerKind;
  /** It can be seen in the file: its eye is open, and so are those of its groups. */
  shown: boolean;
  /** 0 to 1. */
  opacity: number;
  /** How it is mixed with what is below, in Photoshop's words. Missing when it simply covers. */
  blend?: string;
  /** Points of its rectangle in the design. */
  width: number;
  height: number;
  /** What Photoshop shows of it and a picture of it does not have. */
  lacks: string[];
  /** Filters of a smart object. Its picture has them as they were when the file was saved. */
  filters?: string[];
  /** Why there can be no picture of it. */
  reason?: string;
  /** What is in a group, from the top down. */
  layers?: LayerInfo[];
}

export interface LayersOfFile {
  width: number;
  height: number;
  /** From the top down, as Photoshop lists them. */
  layers: LayerInfo[];
  /** What is good to know about the file as a whole. */
  notes: string[];
}

/** One recording that a podcast offers. */
export interface Episode {
  title: string;
  /** The address of the file. */
  url: string;
  /** When it came out, in milliseconds. This and the rest are missing when the feed does not say. */
  at?: number;
  seconds?: number;
  sizeBytes?: number;
}

export interface Feed {
  title: string;
  /** The newest first, or in the order of the feed where dates are missing. */
  episodes: Episode[];
}

export interface ImportResult {
  assets: Asset[];
  bins: Bin[];
  /** Files that were left out, with a reason a person can act on. */
  skipped: { name: string; reason: string }[];
  /** The address was the feed of a podcast. Nothing is imported before somebody chooses from it. */
  feed?: Feed;
  /** Timelines of other programs that were among the files. The browser opens them. */
  timelines?: TimelineFile[];
}

export interface TimelineFile {
  name: string;
  text: string;
  /** Where it lies, when it was found by a path. */
  path?: string;
}

export interface LookBody {
  /** Where another program had files. Addresses of other computers are passed over. */
  paths?: string[];
  /** A folder to look through, with everything that lies in it, for files with these names. */
  folder?: string;
  names?: string[];
}

export interface FilesThere {
  files: { name: string; path: string }[];
  /** The folder holds so much that not all of it was looked through. */
  cutShort?: true;
}

export type AnalysisKind = 'silence' | 'scenes' | 'worth' | 'loudness' | 'levels' | 'beats' | 'repeats' | 'voice';

export const MEDIA_FILES = ['original', 'proxy', 'mezzanine', 'audio', 'peaks', 'thumbs', 'poster', 'matte'] as const;
export type MediaFile = (typeof MEDIA_FILES)[number];

// ---------------------------------------------------------------------------------------------------------------------
// Jobs: anything slow

/** "split" takes a recording apart. It works on a file that is there, and what comes of it are new ones. */
export type JobKind = 'import' | 'analyze' | 'generate' | 'split' | 'transcribe' | 'export' | 'download' | 'page';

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
  /** The parts of a recording that was taken apart, once they are there. */
  assetIds?: string[];
  provider?: ProviderId;
  modelId?: string;
  estimateUsd?: number;
  costUsd?: number;
  request?: GenerateRequest;
  /** For exports. `sequenceId`: the timeline that was exported. */
  sequenceId?: string;
  downloadUrl?: string;
  fileName?: string;
  sizeBytes?: number;
  /** The chapters in a finished export. */
  chapters?: Chapter[];
  /** An export that waits for a window to draw it. Whoever has the project open can carry on with it. */
  idle?: boolean;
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
  /** A window has saved the project, or the server has changed it. Whoever has it open too takes that over. */
  | { type: 'saved'; projectId: string; rev: number }
  | { type: 'spend'; spend: SpendSummary }
  | { type: 'settings' }
  /** Something on the shelf was added, changed or deleted. */
  | { type: 'shelf' }
  /** A project got another place, and `client` is for whom it is now. Without a project: that client was added or changed, or one was deleted. */
  | { type: 'clients'; projectId?: string; client?: Client | null }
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
  | 'outpaint-video'
  | 'erase-from-video'
  | 'upscale-video'
  | 'remove-video-background'
  | 'repair-video'
  | 'lipsync'
  | 'avatar'
  | 'voiceover'
  | 'transcribe'
  | 'sound-effect'
  | 'music'
  | 'clean-voice'
  | 'change-voice'
  | 'split-sound'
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
  /** Tells the voices of several people in a recording apart. */
  voicesApart?: boolean;
  inputs: { required: ModelInput[]; optional: ModelInput[]; maxReferences?: number };
  limits?: {
    /** Characters. */
    prompt?: number;
    /** Shortest and longest video or sound that may go in, in seconds. */
    length?: [min: number, max: number];
  };
  params: ModelParam[];
  /** `usd` per unit. null when the vendor does not publish it. "minute and part": each file that comes out is paid for by its length. */
  price: { unit: 'image' | 'second' | 'minute' | 'minute and part' | 'hour' | 'thousand characters' | 'item' | 'megapixel'; usd: number; note?: string } | null;
  /** False when its key is missing. */
  available: boolean;
  /** Runs without any key. */
  free?: boolean;
  /** Runs inside the browser instead of through POST /api/ai/generate; the app uploads the result as a normal file. */
  inBrowser?: boolean;
  /** Its service would refuse it as things stand, by the last ModelCheck. It is only used when somebody chooses it. */
  trouble?: string;
}

/** GET /api/ai/models?capability= -> ModelInfo[] */

/** Something that Cutroom would send for a model and that does not fit what its service publishes. */
export interface ModelFinding {
  modelId: string;
  name: string;
  /** "refused": the service would turn the request down, or the result could not be read. "look": it runs, but not as meant. */
  level: 'refused' | 'look';
  /** The choices with which it happens, in the words of the app: "Resolution: 4k". Empty when it happens with the usual ones too. */
  when: string[];
  text: string;
  /** For whoever mends it: the address, the field in the request, and what was sent and is wanted there. */
  where: { path: string; field?: string; sent?: string; wanted?: string };
}

export interface ServiceCheck {
  id: ProviderId;
  name: string;
  /** "names": the service only says which models it has, not what they take. "nothing": it says nothing at all, or not without a key. */
  depth: 'whole' | 'names' | 'nothing';
  /** How many models were compared, and in how many ways of asking for something. */
  models: number;
  requests: number;
  /** Why not everything could be compared. */
  note?: string;
  findings: ModelFinding[];
}

export interface ModelCheck {
  at: number;
  services: ServiceCheck[];
}

/**
 * Compares what Cutroom would send with what the services publish today. It costs nothing and starts nothing.
 * GET /api/ai/models/check -> ModelCheck | null, the last one
 * POST /api/ai/models/check { provider?: ProviderId } -> ModelCheck, asked anew, for all services or for one
 */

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

/** What would this cost? */
export interface EstimateRequest extends GenerateRequest {
  /** What is only made once the price is agreed: pictures of this size, or a voice of so many seconds. */
  later?: { inputs: ('image' | 'endImage')[]; width: number; height: number } | { audio: number };
}

/** POST /api/ai/estimate  EstimateRequest -> Estimate */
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

/** GET /api/ai/voices?provider=&project= -> Voice[]   for a project without the copied voices of other clients. Those of the computer itself only when asked for */
/** GET /api/ai/voices/sample?voice= -> a few words from one of this computer's voices, as a wav file */

/** POST /api/ai/voices  CloneVoiceBody -> Voice */
export interface CloneVoiceBody {
  projectId: string;
  name: string;
  /** Recordings or videos in which this person speaks. One or two minutes together are enough. */
  assetIds: string[];
  /** The seconds to use of a recording in which others speak as well. */
  parts?: Record<string, [start: number, end: number][]>;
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

/** Music or a sound whose maker lets everybody use it, also in ads and cut to length. */
export interface FreeSound {
  id: string;
  title: string;
  /** Empty when nobody is named. */
  author: string;
  /** Where it was published: "Jamendo", "Freesound". */
  source: string;
  /** 0 when it is not known. */
  seconds: number;
  /** To hear it before it is taken. */
  previewUrl: string;
  pageUrl: string;
  /** "CC BY 4.0", "CC0 1.0", "Public domain". */
  license: string;
  /** The licence asks for the name of its maker beside the video. */
  credit: boolean;
  genres: string[];
}

/** GET /api/sounds?q=&use=music|sfx&credit=any|none&page= -> { items, page, more }     POST /api/projects/:id/assets/sound { id, use } -> ImportResult */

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
  /** Who wrote a review, by its words. Only where a name stands beside it. */
  reviewers?: Record<string, string>;
  /** Readable text of the page, at most 20 000 characters, for the AI to work from. */
  text: string;
  /** Lines of the text that are headings, such as "What people say". They say nothing about the product. */
  headings?: string[];
  look?: PageLook;
}

/** How a shop looks, as far as its page says so. Colours are #rrggbb. Typefaces are written as in a style sheet: the first choice, then what stands in for it. */
export interface PageLook {
  text?: string;
  ground?: string;
  /** Of its buttons. */
  accent?: string;
  headingFont?: string;
  bodyFont?: string;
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
  /** The company turned this key down when it was last used. */
  refused?: boolean;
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
// 1. POST /api/projects/:id/exports StartExportBody -> { job }
// 2. WebSocket /api/exports/:jobId/frames   one binary message per frame, in order, answered with ExportAck so memory stays flat.
//                                           The call itself is answered as well, once the line belongs to this window
// 3. PUT  /api/exports/:jobId/audio         WAV body (skipped when hasAudio is false)
//    PUT  /api/exports/:jobId/cover         JPG body (only when cover is true)
// 4. POST /api/exports/:jobId/finish -> { job }   the job turns "done" and gets downloadUrl
//
// One that came with an `order` outlives the window that draws it: a reload, a crash, a restart of the server. A window begins with it, or goes
// on with it, by asking what is left to do. `hand` says who draws, because another version of the app or another browser may draw a little
// differently: what one hand has begun, another begins anew.
//    POST /api/exports/:jobId/carry-on { hand } -> ExportLeft             also after a failure
//    WebSocket /api/exports/:jobId/frames?from=<kept>&hand=<hand>         without "from" everything is drawn anew
//    POST /api/exports/:jobId/give-up { message, hint? } -> { job }       the window could not draw it. What has arrived stays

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
  /** Also put the cover next to the video, or into an MP3. It is on its way as a finished JPG. */
  cover?: boolean;
  /** Go into an MP3. */
  notes?: SoundNotes;
  /** Go into MP4, MOV, WebM and MP3 files, where players offer them for jumping. */
  chapters?: Chapter[];
  /** Says inside an MP4 or MOV file that AI made all or some of it. */
  madeWithAi?: AiShare;
  /** The cut that is in the file. Notes that somebody writes on it find their place by it when the timeline has changed. */
  footprint?: Footprint;
}

/** What players show for a sound file. */
export interface SoundNotes {
  title: string;
  show?: string;
  by?: string;
  number?: number;
  season?: number;
  /** What it is about. */
  about?: string;
}

export interface StartExportBody extends ExportRequest {
  /** All that a window needs to draw it, such as the project as it is now. It is kept with the job, and only windows read it. */
  order?: unknown;
}

export interface ExportLeft {
  /** Done already when another window was faster. */
  job: Job;
  request: ExportRequest;
  order: unknown;
  /** Frames that are written for good. The next one is the first to send. */
  kept: number;
  /** How many windows have begun at that frame and got no further. */
  tries: number;
  /** Whether they have arrived. */
  sound: boolean;
  cover: boolean;
}

export interface ExportAck {
  /** Frames written so far. The browser keeps at most a few messages in flight. */
  received: number;
  error?: ApiError;
}

/**
 * GET /api/projects/:id/exports -> Job[]  (finished exports, newest first)      GET /api/exports/:jobId/{file,subtitles,cover}
 * POST /api/exports/:jobId/show        picks out the file of an export or a page in the file manager of this computer
 * POST /api/projects/:id/exports/show  opens the folder there
 */

/**
 * POST /api/projects/:id/exports/remove { jobIds } -> RemovedExports       finished exports and pages, with their files. A file that somebody
 * has changed since, or that a project plays as footage, stays.
 */
export interface RemovedExports {
  removed: string[];
  /** What is still there, and why. Captions and covers are listed by themselves when only they stay. */
  left: { jobId: string; fileName: string; reason: string }[];
  /** Bytes. */
  freed: number;
}

// Small films of sections that take longer to draw than to play, see sections.ts. A window draws one once and plays that from then on. They
// have limited room: what nobody has used for longest goes first.
//
// POST /api/projects/:id/films { keys } -> { ready: string[] }              those of them that are there. Asking counts as using them
// GET  /api/projects/:id/films/:key                                         one of them, as MP4 without sound
// WebSocket /api/projects/:id/films/:key?width=&height=&frames=&num=&den=   one NV12 frame per message, answered with ExportAck like those of an
//                                                                           export. After the last answer the film is there

// ---------------------------------------------------------------------------------------------------------------------
// A page to show to somebody: finished exports in one HTML file that needs neither internet nor this server
//
// GET  /api/projects/:id/pages -> ProjectPages
// POST /api/projects/:id/pages PageOrder -> { job, page: SharedPage }       the job turns "done" and gets downloadUrl
// GET  /api/pages/:jobId/file      with ?show=1 to look at it instead of saving it

export interface PageChoice {
  /** The export. */
  jobId: string;
  sequenceId: string;
  fileName: string;
  /** To look at it. */
  url: string;
  /** When it was exported. */
  at: number;
  seconds: number;
  width: number;
  height: number;
  sizeBytes: number;
  /** What a small copy of it takes at most. */
  smallBytes: number;
  /** Every browser plays the file as it is. Of the others only a small copy can go in. */
  plays: boolean;
}

export interface PageOrder {
  title: string;
  /** What the people who open it read first. */
  words: string;
  videos: { jobId: string; name: string; small: boolean }[];
}

export interface PageMade {
  job: Job;
  /** What the project has to remember of it. */
  page: SharedPage;
}

export interface ProjectPages {
  /** What can go into one, newest first. */
  videos: PageChoice[];
  /** Finished pages, newest first. */
  made: Job[];
  /** By job, what each was made from: also for a project that went back to an earlier version and does not know them any more. */
  pages: Record<string, SharedPage>;
}

/** Bytes of a whole page. More takes phones too long to open, and most browsers give up on far more. */
export const PAGE_LIMIT = 200 * 2 ** 20;
export const PAGE_VIDEOS = 40;
/** What a page with these videos in it takes. It is text, so three bytes become four, and each comes with a picture. */
export const pageBytes = (sizes: readonly number[]): number => sizes.reduce((sum, size) => sum + Math.ceil(size / 3) * 4 + 120_000, 40_000);

export type { Transcript };
