/**
 * What the two halves of the server promise each other: the media half (projects, files, jobs, exports) and the AI half
 * (src/ai: keys, vendors, spend). Routes and payloads shared with the browser are in @cutroom/core api.ts.
 */
import type { ApiError, Asset, Job, JobKind, MediaFile, Project, ProviderId, ServerEvent, SpendEntry, Transcript, Voice } from '@cutroom/core';
import type { Hono } from 'hono';

/** Throw this anywhere. The web layer answers with { error } and this status; a job records it. */
export class ServerError extends Error implements ApiError {
  constructor(
    readonly code: string,
    message: string,
    readonly hint?: string,
    readonly status: 400 | 401 | 402 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 500 | 502 | 503 = 400,
  ) {
    super(message);
    this.name = 'ServerError';
  }
}

/** A copy that runs on the web, for every computer that knows the password. */
export interface Hosted {
  /** Addresses it answers under, e.g. "https://cutroom.example.com". The first is the one it calls its own. */
  origins: string[];
  password: string;
}

export interface Config {
  host: string;
  port: number;
  /** Everything the app stores lives under this folder. */
  dataDir: string;
  /** Built web app, or null when there is none yet. */
  webDir: string | null;
  /** Started by "npm run dev", so the page may come from Vite. */
  dev?: boolean;
  ffmpeg: string;
  ffprobe: string;
  version: string;
  /** Left out on the own computer, where nobody else can reach it. */
  hosted?: Hosted;
}

export interface Events {
  publish(event: ServerEvent): void;
}

// ---------------------------------------------------------------------------------------------------------------------
// Jobs

export interface JobContext<S> {
  /** Live record; read it, change it only through the methods below. */
  readonly job: Job;
  readonly signal: AbortSignal;
  /** Small JSON kept with the job so it can carry on after a restart, e.g. the vendor's request id. */
  readonly state: S;
  /** On disk before it resolves. Call it the moment a vendor returns an id, before polling. */
  save(state: S): Promise<void>;
  progress(value: number | null, message?: string): void;
  /** Says whether the job waits for somebody to carry on with it. That stays with a job that has failed. */
  idle(waits: boolean): void;
}

export interface JobHandler<S> {
  /** How many of this kind may run at once. */
  concurrency: number;
  /** Resolving marks the job done with these fields added. Throwing marks it failed, or "unknown" for code "unknown". */
  run(ctx: JobContext<S>): Promise<Partial<Job> | void>;
  /** The server stopped while this job was running. "resume" calls run() again with the saved state. */
  onRestart(job: Job, state: S): 'resume' | 'fail' | 'unknown';
}

export interface Jobs {
  register<S>(kind: JobKind, handler: JobHandler<S>): void;
  start<S>(fields: Pick<Job, 'projectId' | 'kind' | 'title'> & Partial<Job>, state: S): Promise<Job>;
  get(id: string): Job | undefined;
  list(projectId?: string): Job[];
}

// ---------------------------------------------------------------------------------------------------------------------
// Media

export type NewMedia =
  | { path: string; move?: boolean }
  | { bytes: Uint8Array; ext: string }
  /** Vendor CDN link. Fetched by the server with size and time limits; private addresses are refused. `soundOf`: path of a film whose sound takes the place of its own. */
  | { url: string; headers?: Record<string, string>; soundOf?: string };

export interface PreparedFile {
  path: string;
  mime: string;
  sizeBytes: number;
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
}

export interface Media {
  project(projectId: string): Promise<Project>;
  /** Adds a library entry for something still being made: status "processing", pushed to the browser at once. */
  reserve(projectId: string, fields: Partial<Asset> & Pick<Asset, 'kind' | 'name'>): Promise<Asset>;
  /** Puts the finished file into a reserved entry and runs the normal import: probe, proxy, waveform, thumbnails. */
  fulfil(projectId: string, assetId: string, media: NewMedia, patch?: Partial<Asset>): Promise<Asset>;
  fail(projectId: string, assetId: string, message: string): Promise<Asset>;
  /** Keeps something that was found out about a file. */
  note(projectId: string, assetId: string, facts: Partial<Asset>): Promise<Asset>;
  asset(projectId: string, assetId: string): Promise<Asset>;
  /** Absolute path of a stored file. Throws not_found when it does not exist. */
  file(projectId: string, assetId: string, file: MediaFile): Promise<string>;
  /**
   * A copy made for sending to a vendor, cached and deleted later.
   * image: at most `maxSide` pixels, re-encoded to `type` and squeezed under `maxBytes`; keeps transparency for png.
   * audio: mono 16 kHz mp3 (`type` "mp3") or wav, optionally only from..to seconds.
   * video: h264 mp4 at most `maxSide`, optionally only from..to seconds. `fine` is for work on the picture itself: hardly any loss, and pictures at even times.
   */
  prepare(projectId: string, assetId: string, as: 'image' | 'audio' | 'video', options?: { maxSide?: number; maxBytes?: number; type?: 'jpg' | 'png' | 'mp3' | 'wav' | 'mp4'; from?: number; to?: number; fine?: boolean }): Promise<PreparedFile>;
  transcript(projectId: string, assetId: string): Promise<Transcript | null>;
  setTranscript(projectId: string, assetId: string, transcript: Transcript): Promise<Asset>;
}

// ---------------------------------------------------------------------------------------------------------------------
// The AI half

export interface Keys {
  /** Saved key first, then environment variables. */
  get(provider: ProviderId): string | null;
}

export interface Spend {
  record(entry: Omit<SpendEntry, 'id' | 'at'>): Promise<void>;
  /** Throws code "budget" (402) when this much more would pass the monthly limit. */
  check(usd: number): void;
}

/** For whom voices were copied. They carry the names of people, so a project never sees those of another client. */
export interface VoiceOwners {
  voicesFor(projectId: string, voices: Voice[]): Promise<Voice[]>;
  keepVoice(projectId: string, voice: Voice): Promise<Voice>;
}

export interface Services {
  config: Config;
  events: Events;
  jobs: Jobs;
  media: Media;
  clients?: VoiceOwners;
}

/** src/ai/index.ts exports this. It registers the "generate" and "transcribe" jobs and returns routes to mount at /api. */
export type CreateAi = (services: Services) => Promise<{ routes: Hono; keys: Keys; spend: Spend }>;

/**
 * src/net.ts exports this for anything a user or a web page supplied. It refuses private, loopback, link-local and
 * metadata addresses (IPv4, IPv6, mapped and NAT64), re-checks every redirect, connects only to the address it checked,
 * and stops at the size and time limits.
 */
export type SafeFetch = (url: string, options?: { headers?: Record<string, string>; maxBytes?: number; timeoutMs?: number; signal?: AbortSignal }) => Promise<{ url: string; status: number; headers: Headers; body: AsyncIterable<Uint8Array>; bytes(): Promise<Uint8Array> }>;
