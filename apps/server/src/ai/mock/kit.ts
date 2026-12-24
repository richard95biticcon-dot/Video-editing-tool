/** What the stand-ins are built from: requests, answers, strict checks, and work that takes a while. */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Studio } from './media';

export interface Call {
  method: string;
  /** What follows the vendor's name in the address. */
  path: string;
  query: URLSearchParams;
  headers: Headers;
  body: Buffer;
  /** What the round brackets of the route matched. */
  found: string[];
  /** The word behind "mock:" in the request, or nothing. See mock.ts. */
  word: string;
}

export interface Answer {
  status?: number;
  headers?: Record<string, string>;
  /** Sent as JSON, unless it is a Buffer. */
  body?: unknown;
  /** Written piece by piece instead of `body`. */
  events?: AsyncIterable<string>;
}

export type Trouble = 'key' | 'plan' | 'credit' | 'refused' | 'busy' | 'input' | 'gone' | 'broken';

/** A clear no. Every vendor has its own form for it. */
export class No extends Error {
  constructor(
    readonly trouble: Trouble,
    message: string,
    /** Where in the request the mistake is, for example "voice_settings.speed". */
    readonly field = '',
  ) {
    super(message);
  }
}

export interface Route {
  on: string;
  path: RegExp;
  /** Costs money. "later" is for work that is only accepted here, and may still go wrong afterwards. */
  paid?: 'now' | 'later';
  /** An address that was signed for one file. The key must not be sent there. */
  signed?: boolean;
  /** Answers anybody, also without a key. */
  open?: boolean;
  answer(call: Call): Promise<Answer> | Answer;
}

export interface StandIn {
  /** The key, from where this vendor wants it. */
  key(call: Call): string | null;
  /** The vendor's own way to say no. */
  say(no: No): Answer;
  /** What a paid request to this address has to look like. Files in a form count as words. */
  takes?(path: string, body: Record<string, unknown>): z.ZodType | undefined;
  routes: Route[];
}

/** The way services publish the form of a request. Rules between two settings do not show there. */
export const published = (schema: z.ZodType): object => z.toJSONSchema(schema, { target: 'openapi-3.0', unrepresentable: 'any' });
/** With the files that go along. */
export const withFiles = (schema: z.ZodObject, files: string[]): z.ZodObject => schema.extend(Object.fromEntries(files.map((name) => [name, z.string()])));

export interface Host {
  /** Address of the stand-in server. */
  url: string;
  studio: Studio;
  /** Shortest time a job takes. */
  delayMs: number;
  /**
   * Address of a file, which may be made only when somebody asks for it. It needs no key. A dead one answers like a link
   * that has expired.
   */
  link(file: string | (() => Promise<string>), dead?: boolean): string;
  /** Keeps something that was uploaded and returns its path. */
  keep(data: Buffer, type: string): Promise<string>;
}

export const FLAGGED = 'This was flagged by the safety system.';

export const newId = (bytes = 12): string => randomBytes(bytes).toString('hex');

export function check<T>(schema: z.ZodType<T>, value: unknown): T {
  const { success, data, error } = schema.safeParse(value);
  if (success) return data;
  const { path, message } = error.issues[0]!;
  throw new No('input', message, path.join('.'));
}

export function readJson<T>(call: Call, schema: z.ZodType<T>): T {
  if (!call.headers.get('content-type')?.startsWith('application/json')) throw new No('input', 'The content type must be application/json.');
  let value: unknown;
  try {
    value = JSON.parse(call.body.toString());
  } catch {
    throw new No('input', 'The body is not valid JSON.');
  }
  return check(schema, value);
}

export interface Part {
  name: string;
  /** Empty for a plain field. */
  filename: string;
  type: string;
  data: Buffer;
}

export function readParts({ headers, body }: Pick<Call, 'headers' | 'body'>): Part[] {
  const boundary = /^multipart\/form-data; boundary=(\S+)$/.exec(headers.get('content-type') ?? '')?.[1];
  if (!boundary) throw new No('input', 'The content type must be multipart/form-data.');
  const line = Buffer.from(`--${boundary}`);
  const parts: Part[] = [];
  for (let at = body.indexOf(line); at >= 0; ) {
    const next = body.indexOf(line, at + line.length);
    if (next < 0) break;
    const part = body.subarray(at + line.length + 2, next - 2);
    const split = part.indexOf('\r\n\r\n');
    const head = part.subarray(0, split).toString();
    const data = part.subarray(split + 4);
    parts.push({ name: / name="([^"]*)"/.exec(head)?.[1] ?? '', filename: /filename="([^"]*)"/.exec(head)?.[1] ?? '', type: /content-type: (\S+)/i.exec(head)?.[1] ?? 'text/plain', data });
    at = next;
  }
  return parts;
}

/** The plain fields as one object, checked, and the files. A field that is sent more than once becomes a list. */
export function readForm<T>(call: Call, schema: z.ZodType<T>, files: string[]): { fields: T; files: Part[] } {
  const parts = readParts(call);
  const sent = parts.filter((p) => p.filename);
  const stray = sent.find((p) => !files.includes(p.name));
  if (stray) throw new No('input', 'Unexpected file', stray.name);
  const missing = files.find((name) => !sent.some((p) => p.name === name));
  if (missing) throw new No('input', 'Field required', missing);
  const fields: Record<string, string | string[]> = {};
  for (const { name, data } of parts.filter((p) => !p.filename)) {
    const before = fields[name];
    fields[name] = before === undefined ? data.toString() : [before, data.toString()].flat();
  }
  return { fields: check(schema, fields), files: sent };
}

interface Job<T> {
  word: string;
  since: number;
  looks: number;
  /** How often the result was handed out. */
  given: number;
  stopped: boolean;
  value?: T;
  no?: No;
}

export type Look<T> = { stage: 'waiting' | 'running' | 'stopped' } | { stage: 'failed'; no: No } | { stage: 'done'; value: T; dead: boolean };

/**
 * Jobs that are asked about again and again. The first look finds one waiting and the second finds it running, whatever
 * the time, so that every state is seen.
 */
export class Queue<T> {
  private readonly jobs = new Map<string, Job<T>>();

  constructor(private readonly host: Host) {}

  start({ word }: Pick<Call, 'word'>, make: () => Promise<T>, id = newId()): string {
    const job: Job<T> = { word, since: Date.now(), looks: 0, given: 0, stopped: false };
    this.jobs.set(id, job);
    const outcome =
      word === 'fail' ? Promise.reject(new No('broken', 'The model stopped unexpectedly.')) : word === 'refused' ? Promise.reject(new No('refused', FLAGGED)) : make();
    outcome.then((value) => (job.value = value), (error: Error) => (job.no = error instanceof No ? error : new No('broken', error.message)));
    return id;
  }

  /** `handOut` counts as fetching the result, after which an expired first link is replaced by a good one. */
  look(id: string, handOut = true): Look<T> {
    const job = this.jobs.get(id);
    if (!job) throw new No('gone', `No job with the id ${id} was found.`);
    if (job.stopped) return { stage: 'stopped' };
    const slow = job.word === 'slow' ? 10 : 1;
    const looks = ++job.looks;
    if (looks < 2) return { stage: 'waiting' };
    if (looks < 1 + 2 * slow || Date.now() - job.since < this.host.delayMs * slow || (!job.no && job.value === undefined)) return { stage: 'running' };
    if (job.no) return { stage: 'failed', no: job.no };
    if (handOut) job.given++;
    return { stage: 'done', value: job.value!, dead: job.word === 'dead' || (job.word === 'expired' && job.given === 1) };
  }

  /** True when it had not begun, so nothing was used up. */
  stop(id: string): 'before' | 'during' | 'late' {
    const job = this.jobs.get(id);
    if (!job) throw new No('gone', `No job with the id ${id} was found.`);
    if (job.looks >= 2 && (job.value !== undefined || job.no) && Date.now() - job.since >= this.host.delayMs) return 'late';
    job.stopped = true;
    return job.looks < 2 ? 'before' : 'during';
  }
}

/** For vendors that recognise a request by a key in it, and answer the same one with the first job. */
export class Repeats {
  private readonly known = new Map<string, { body: string; id: string }>();

  /** `start` only runs for a key that is new. */
  once(key: string | null, body: string, start: () => string): string {
    if (!key) return start();
    const first = this.known.get(key);
    if (first && first.body !== body) throw new No('input', 'This idempotency key was already used with another request.');
    const id = first?.id ?? start();
    this.known.set(key, { body, id });
    return id;
  }
}
