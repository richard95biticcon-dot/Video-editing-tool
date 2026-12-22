/** Sends files the way browsers need them for video: in parts, and without sending again what they already have. */
import type { Context } from 'hono';
import { open } from 'node:fs/promises';
import { Readable } from 'node:stream';

export interface FileToSend {
  path: string;
  mime: string;
  /** For large media "no-store": browsers would otherwise keep a second copy of every video on the disk. */
  cache: 'no-store' | 'no-cache' | 'immutable';
  /** Makes the browser save it under this name. */
  saveAs?: string;
  headers?: Record<string, string>;
}

const CHUNK = 1 << 20;

/** The bytes asked for, null for all of them, or "none" when the file is shorter than that. */
export function parseRange(header: string | undefined, size: number): [start: number, end: number] | 'none' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.replace(/\s/g, '') ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const length = Math.min(size, Number(match[2]));
    return length ? [size - length, size - 1] : 'none';
  }
  const start = Number(match[1]);
  if (match[2] && Number(match[2]) < start) return null;
  return start < size ? [start, match[2] ? Math.min(Number(match[2]), size - 1) : size - 1] : 'none';
}

const saveHeader = (name: string): string => `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\%]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;

/** Sends something that is put together on its way, so only all of it. */
export const sendMade = ({ body, sizeBytes, saveAs }: { body: Readable; sizeBytes: number; saveAs: string }): Response =>
  new Response(Readable.toWeb(body) as ReadableStream<Uint8Array>, {
    headers: { 'content-type': 'application/octet-stream', 'content-length': String(sizeBytes), 'content-disposition': saveHeader(saveAs), 'accept-ranges': 'none', 'cache-control': 'no-store' },
  });

export async function sendFile(c: Context, file: FileToSend): Promise<Response> {
  const handle = await open(file.path, 'r');
  let handedOver = false;
  try {
    const { size, mtimeMs, mtime } = await handle.stat();
    const etag = `"${size.toString(36)}-${Math.round(mtimeMs).toString(36)}"`;
    const headers: Record<string, string> = {
      'content-type': file.mime, 'accept-ranges': 'bytes', etag, 'last-modified': mtime.toUTCString(),
      'cache-control': file.cache === 'immutable' ? 'public, max-age=31536000, immutable' : file.cache,
      ...(file.saveAs ? { 'content-disposition': saveHeader(file.saveAs) } : {}), ...file.headers,
    };
    if (c.req.header('if-none-match')?.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag || tag.trim() === '*')) return new Response(null, { status: 304, headers });
    const condition = c.req.header('if-range');
    const range = condition && condition !== etag && condition !== headers['last-modified'] ? null : parseRange(c.req.header('range'), size);
    if (range === 'none') return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` } });
    const [start, end] = range ?? [0, size - 1];
    headers['content-length'] = String(end - start + 1);
    if (range) headers['content-range'] = `bytes ${start}-${end}/${size}`;
    const status = range ? 206 : 200;
    if (c.req.method === 'HEAD' || !size) return new Response(null, { status, headers });
    handedOver = true;
    return new Response(Readable.toWeb(handle.createReadStream({ start, end, highWaterMark: CHUNK })) as ReadableStream<Uint8Array>, { status, headers });
  } finally {
    if (!handedOver) await handle.close();
  }
}
