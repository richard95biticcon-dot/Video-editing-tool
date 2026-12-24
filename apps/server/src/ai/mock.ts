/**
 * A stand-in for every service Cutroom talks to: fal, ElevenLabs, OpenAI, Google, HeyGen, Hedra, Pexels, Pixabay, Openverse and Claude.
 * For trying the whole app, and for tests, without keys, without cost and without the internet. It is strict about what it is
 * sent, takes its time, and hands out small real pictures, films, voices and music.
 *
 *   npx tsx apps/server/src/ai/mock.ts
 *   CUTROOM_VENDORS_URL=http://127.0.0.1:4390 CUTROOM_ALLOW_HOSTS=127.0.0.1:4390 CUTROOM_DATA=/tmp/cutroom-trial npm start
 *
 * Then paste anything of eight or more characters as a key in Settings (for Hedra with a colon in it, like "trial:12345678").
 *
 *   PORT=4390            where it listens
 *   DELAY=4000           how long a job takes, in milliseconds
 *   REPLIES=path.json    what Claude says: a list of replies, described in mock/claude.ts, for example
 *                        [{ "when": "remove the pauses", "tools": [{ "name": "tighten_speech", "input": {} }] },
 *                         { "when": "tool_result|removed", "text": "Done, it is 14 seconds shorter." }]
 *
 * Trouble on demand. A key with "bad" in it is refused, one with "busy" is always told to wait, and one with "broke" has no
 * credit left. A word in a prompt makes one job go wrong:
 *
 *   mock:busy, mock:credit, mock:refused   the service says no
 *   mock:500, mock:reset                   it breaks before anything is started
 *   mock:lost, mock:hang                   the work is started, but the answer never arrives
 *   mock:late                              the work is started, and the answer takes two seconds
 *   mock:cut                               the answer breaks off in the middle
 *   mock:fail                              the job is taken and fails later
 *   mock:slow                              it takes ten times as long
 *   mock:expired, mock:dead                the first link to the result is dead; every link is
 *
 * http://127.0.0.1:4390/shop/products/steel-pan is a product page to read.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import type { z } from 'zod';
import { Ffmpeg } from '../ffmpeg';
import { findTools } from '../locate';
import { claude, type Reply } from './mock/claude';
import { elevenlabs } from './mock/elevenlabs';
import { fal } from './mock/fal';
import { google } from './mock/google';
import { hedra } from './mock/hedra';
import { heygen } from './mock/heygen';
import { No, newId, readParts, type Answer, type Call, type Host, type StandIn, type Trouble } from './mock/kit';
import { Studio } from './mock/media';
import { openai } from './mock/openai';
import { openverse } from './mock/openverse';
import { productPage } from './mock/shop';
import { pexels, pixabay } from './mock/stock';

export type { Reply } from './mock/claude';

/**
 * What can go wrong on the way. "reset" breaks the connection before anything is started; "lost" and "hang" start the work,
 * and then the connection breaks or stays silent; "late" answers after a while; "cut" breaks off in the middle of the answer.
 */
export type Fault = Trouble | 'reset' | 'lost' | 'hang' | 'late' | 'cut' | Answer;

export interface Seen {
  /** For example "POST /fal/queue/kling/v4/text-to-video". */
  what: string;
  headers: Headers;
  /** JSON as it was sent, the fields of a form with the sizes of its files, or the number of bytes. */
  body: unknown;
  /** 0 when no answer was given. */
  status: number;
  /** The other side hung up before the answer was complete. */
  left: boolean;
}

export interface MockOptions {
  port?: number;
  delayMs?: number;
  /** Short side of the films it makes. */
  side?: number;
  replies?: Reply[];
  log?(line: string): void;
}

export interface Mock {
  url: string;
  /** For CUTROOM_ALLOW_HOSTS. */
  host: string;
  /** Every request to a vendor, oldest first. */
  seen: Seen[];
  /** What a vendor expects of a paid request, for checking one without sending it. */
  takes(vendor: string, path: string, body: Record<string, unknown>): z.ZodType | undefined;
  /** Makes the next requests that fit go wrong, until the returned function is called. `match` is compared with `Seen.what`. */
  fail(match: RegExp, how: Fault, times?: number): () => void;
  close(): Promise<void>;
}

const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav' };
const TYPES: Record<string, string> = { ...Object.fromEntries(Object.entries(EXTENSIONS).map(([type, ext]) => [ext, type])), mp3: 'audio/mpeg', m4a: 'audio/mp4' };
const BY_WORD: Record<string, Fault> = { 500: 'broken', busy: 'busy', credit: 'credit', reset: 'reset', lost: 'lost', hang: 'hang', late: 'late', cut: 'cut' };
const LATE_MS = 2000;

export async function startMock({ port = 0, delayMs = 0, side = 180, replies = [], log }: MockOptions = {}): Promise<Mock> {
  const dir = await mkdtemp(join(tmpdir(), 'cutroom-mock-'));
  const { ffmpeg, ffprobe } = findTools();
  const studio = new Studio(new Ffmpeg(ffmpeg, ffprobe), dir, side);
  const files = new Map<string, { file: string | (() => Promise<string>); dead: boolean }>();
  const seen: Seen[] = [];
  const rules: { match: RegExp; how: Fault; times: number }[] = [];

  const server = createServer((request, response) => {
    serve(request, response).catch((error: unknown) => {
      process.stderr.write(`The stand-in stumbled over ${request.method} ${request.url}: ${(error as Error).stack}\n`);
      response.destroy();
    });
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  const address = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = `http://${address}`;

  const host: Host = {
    url,
    studio,
    delayMs,
    link(file, dead = false) {
      const token = newId(9);
      files.set(token, { file, dead });
      return `${url}/files/${token}`;
    },
    async keep(data, type) {
      const path = studio.path(EXTENSIONS[type.split(';')[0]!] ?? 'bin');
      await writeFile(path, data);
      return path;
    },
  };
  const vendors: Record<string, StandIn> = {
    fal: fal(host), elevenlabs: elevenlabs(host), openai: openai(host), google: google(host), heygen: heygen(host), hedra: hedra(host), pexels: pexels(host), pixabay: pixabay(host), openverse: openverse(host), anthropic: claude(host, replies),
  };

  async function file(token: string): Promise<Answer> {
    const known = files.get(token);
    if (!known || known.dead) return { status: known ? 403 : 404, headers: { 'content-type': 'application/xml' }, body: Buffer.from('<Error><Code>AccessDenied</Code><Message>Request has expired</Message></Error>') };
    const path = typeof known.file === 'string' ? known.file : await known.file();
    return { headers: { 'content-type': TYPES[extname(path).slice(1)] ?? 'application/octet-stream' }, body: await readFile(path) };
  }

  /** What a vendor answers, and what then happens to that answer on its way. */
  async function ask(standIn: StandIn, call: Call, what: string): Promise<{ answer: Answer | null; fault?: 'cut' | 'hang' }> {
    const no = (trouble: Trouble, message = ''): Answer => {
      const answer = standIn.say(new No(trouble, message));
      return trouble === 'busy' ? { ...answer, headers: { 'retry-after': '1', ...answer.headers } } : answer;
    };
    const route = standIn.routes.find((r) => r.on === call.method && r.path.test(call.path));
    if (!route) return { answer: no('gone', `There is nothing at ${what}.`) };
    const key = standIn.key(call);
    if (!route.open && (route.signed ? key : !key || key.includes('bad'))) return { answer: route.signed ? no('plan', 'This address is signed. The key must not be sent here.') : no('key') };
    const rule = rules.find((r) => r.times > 0 && r.match.test(what));
    if (rule) rule.times--;
    const fault = rule?.how ?? (key?.includes('busy') ? 'busy' : route.paid && key?.includes('broke') ? 'credit' : route.paid ? (BY_WORD[call.word] ?? (route.paid === 'now' && /^(refused|fail)$/.test(call.word) ? 'refused' : undefined)) : undefined);
    if (fault === 'reset') return { answer: null };
    if (typeof fault === 'object') return { answer: fault };
    if (fault && fault !== 'lost' && fault !== 'hang' && fault !== 'late' && fault !== 'cut') return { answer: no(fault) };
    try {
      const answer = await route.answer({ ...call, found: route.path.exec(call.path)!.slice(1) });
      if (fault === 'late') await wait(LATE_MS);
      return { answer: fault === 'lost' ? null : answer, ...((fault === 'cut' || fault === 'hang') && { fault }) };
    } catch (error) {
      if (error instanceof No) return { answer: standIn.say(error) };
      throw error;
    }
  }

  async function serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const method = request.method ?? 'GET';
    const { pathname, searchParams: query } = new URL(request.url ?? '/', url);
    const [, area = '', ...rest] = pathname.split('/');
    const path = `/${rest.join('/')}`;
    const standIn = vendors[area];
    if (!standIn) {
      if (area === 'files') return send(response, await file(rest[0] ?? ''));
      const page = area === 'shop' && productPage(`${url}${pathname}`, (words) => host.link(() => studio.picture({ width: 1200, height: 1200 }, words)));
      return send(response, page ? { headers: { 'content-type': 'text/html; charset=utf-8' }, body: Buffer.from(page) } : { status: 404, body: { error: 'There is nothing here. See the top of mock.ts.' } });
    }
    const headers = new Headers();
    for (let i = 0; i + 1 < request.rawHeaders.length; i += 2) headers.append(request.rawHeaders[i]!, request.rawHeaders[i + 1]!);
    const body = await buffer(request);
    const what = `${method} ${pathname}`;
    const entry: Seen = { what, headers, body: readable(headers, body), status: 0, left: false };
    seen.push(entry);
    response.once('close', () => (entry.left = !response.writableFinished));
    const { answer, fault } = await ask(standIn, { method, path, query, headers, body, found: [], word: wordIn(body) }, what);
    entry.status = (fault !== 'hang' && answer?.status) || (answer && fault !== 'hang' ? 200 : 0);
    log?.(`${what} ${fault ?? (entry.status || 'no answer')}`);
    if (fault === 'hang') return;
    if (!answer) return void response.destroy();
    await send(response, answer, fault === 'cut');
  }

  return {
    url,
    host: address,
    seen,
    takes: (vendor, path, body) => vendors[vendor]?.takes?.(path, body),
    fail(match, how, times = 1) {
      const rule = { match, how, times };
      rules.push(rule);
      return () => void (rule.times = 0);
    },
    async close() {
      server.close();
      server.closeAllConnections();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

function wordIn(body: Buffer): string {
  const at = body.indexOf('mock:');
  return at < 0 ? '' : (/^\w+/.exec(body.subarray(at + 5, at + 20).toString('latin1'))?.[0] ?? '');
}

function readable(headers: Headers, body: Buffer): unknown {
  const type = headers.get('content-type') ?? '';
  if (type.startsWith('application/json')) {
    try {
      return JSON.parse(body.toString());
    } catch {
      return body.toString();
    }
  }
  if (type.startsWith('multipart/')) return readParts({ headers, body }).map(({ name, filename, data }) => [name, filename ? data.length : data.toString()]);
  return body.length;
}

async function send(response: ServerResponse, { status = 200, headers = {}, body, events }: Answer, cut = false): Promise<void> {
  if (events) {
    response.writeHead(status, headers);
    try {
      for await (const piece of events) {
        if (response.destroyed) return;
        response.write(piece);
      }
      response.end();
    } catch {
      response.destroy();
    }
    return;
  }
  const data = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body ?? {}));
  response.writeHead(status, { ...(!Buffer.isBuffer(body) && { 'content-type': 'application/json' }), 'content-length': data.length, ...headers });
  if (cut) response.write(data.subarray(0, data.length >> 1), () => response.destroy());
  else response.end(data);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { PORT = '4390', DELAY = '4000', REPLIES } = process.env;
  const say = (line: string) => void process.stdout.write(`${line}\n`);
  const { url } = await startMock({ port: Number(PORT), delayMs: Number(DELAY), side: 540, replies: REPLIES ? (JSON.parse(await readFile(REPLIES, 'utf8')) as Reply[]) : [], log: say });
  say(`The stand-in for all services runs at ${url}. How to use it is written at the top of apps/server/src/ai/mock.ts.`);
}
