/**
 * One HTTP exchange, with the one thing a normal client does not tell: whether the request left this computer. That
 * decides if a paid request may be sent again. A fresh connection is used every time, because a kept one can be closed by
 * the other side at the very moment it is reused, and then nobody knows whether the request arrived.
 */
import { randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import { basename } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/** Nothing reached the other side: no address, connection refused, certificate not trusted. Safe to send again. */
export class NotSent extends Error {}
/** The connection was made, and then broke or stayed silent. The request may have been carried out. */
export class NoAnswer extends Error {}

export interface Body {
  type: string;
  size: number;
  /** What a form was made from, for whoever wants to know what is in it without reading files. */
  fields?: FormField[];
  read(): AsyncIterable<Uint8Array> | Iterable<Uint8Array>;
}

export interface Outgoing {
  method: 'GET' | 'POST' | 'PUT';
  url: string;
  headers?: Record<string, string>;
  body?: Body;
  /** From connecting to the last byte of the answer. */
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Writes a good answer to this file instead of keeping it in memory. */
  saveTo?: string;
}

export interface Reply {
  status: number;
  ok: boolean;
  headers: Headers;
  body: Buffer;
}

const CONNECT_MS = 20_000;
const MAX_IN_MEMORY = 256 * 1024 * 1024;

export function json(value: unknown): Body {
  const bytes = Buffer.from(JSON.stringify(value));
  return { type: 'application/json', size: bytes.length, read: () => [bytes] };
}

/** A whole file, or the bytes from `start` up to but not including `end`. */
export async function fileBody(path: string, type: string, start = 0, end = Infinity): Promise<Body> {
  const last = Math.min(end, (await stat(path)).size);
  return { type, size: last - start, read: () => (last > start ? createReadStream(path, { start, end: last - 1 }) : []) };
}

export type FormField = [name: string, value: string | { path: string; type: string }];

/** multipart/form-data, streamed from disk so that a long video never sits in memory. */
export async function form(fields: FormField[]): Promise<Body> {
  const boundary = `----cutroom${randomBytes(12).toString('hex')}`;
  const quote = (text: string) => text.replace(/["\r\n]/g, '_');
  const parts = await Promise.all(
    fields.map(async ([name, value]) => {
      const head = `--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"`;
      if (typeof value === 'string') return { head: Buffer.from(`${head}\r\n\r\n${value}\r\n`), path: null, size: 0 };
      return { head: Buffer.from(`${head}; filename="${quote(basename(value.path))}"\r\nContent-Type: ${value.type}\r\n\r\n`), path: value.path, size: (await stat(value.path)).size };
    }),
  );
  const newline = Buffer.from('\r\n');
  const end = Buffer.from(`--${boundary}--\r\n`);
  return {
    type: `multipart/form-data; boundary=${boundary}`,
    fields,
    size: parts.reduce((sum, part) => sum + part.head.length + (part.path ? part.size + newline.length : 0), end.length),
    async *read() {
      for (const part of parts) {
        yield part.head;
        if (!part.path) continue;
        yield* createReadStream(part.path);
        yield newline;
      }
      yield end;
    },
  };
}

const reason = (error: unknown): string => {
  const { code, message } = error as NodeJS.ErrnoException;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'its address could not be found';
  if (code === 'ECONNREFUSED') return 'the connection was refused';
  return message || String(code ?? 'the connection failed');
};

export function exchange({ method, url, headers, body, timeoutMs = 120_000, signal, saveTo }: Outgoing): Promise<Reply> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const target = new URL(url);
    const secure = target.protocol === 'https:';
    let connected = false;
    let answered = false;
    const request = (secure ? https : http).request(target, {
      method,
      agent: false,
      headers: { ...headers, ...(body && { 'content-type': body.type, 'content-length': body.size }) },
      signal,
    });
    const fail = (error: unknown) => {
      clearTimeout(limit);
      if (signal?.aborted) return reject(signal.reason);
      reject(error instanceof NotSent || error instanceof NoAnswer ? error : connected ? new NoAnswer(reason(error), { cause: error }) : new NotSent(reason(error), { cause: error }));
    };
    let limit = setTimeout(() => request.destroy(new NotSent('it did not answer')), Math.min(CONNECT_MS, timeoutMs));
    const onConnect = () => {
      connected = true;
      clearTimeout(limit);
      limit = setTimeout(() => request.destroy(new NoAnswer(`no answer within ${Math.round(timeoutMs / 1000)} seconds`)), timeoutMs);
    };
    request.on('socket', (socket) => socket.once(secure ? 'secureConnect' : 'connect', onConnect));
    request.on('error', (error) => {
      // Once an answer is coming in, its own stream reports what goes wrong. Writing the rest of a body the other side
      // no longer wants to read fails too, and that must not hide the answer that explains why.
      if (!answered) fail(error);
    });
    request.on('response', (response) => {
      answered = true;
      const status = response.statusCode ?? 0;
      const ok = status >= 200 && status < 300;
      const chunks: Buffer[] = [];
      let size = 0;
      const memory = new Writable({
        write(chunk: Buffer, _encoding, done) {
          size += chunk.length;
          chunks.push(chunk);
          done(size > MAX_IN_MEMORY ? new Error('the answer was too large') : null);
        },
      });
      pipeline(response, saveTo && ok ? createWriteStream(saveTo) : memory).then(() => {
        clearTimeout(limit);
        const received = new Headers();
        for (let i = 0; i + 1 < response.rawHeaders.length; i += 2) received.append(response.rawHeaders[i]!, response.rawHeaders[i + 1]!);
        resolve({ status, ok, headers: received, body: Buffer.concat(chunks) });
      }, fail);
    });
    if (body) pipeline(Readable.from(body.read()), request).catch(() => {}); // Reported by the request's own error event.
    else request.end();
  });
}
