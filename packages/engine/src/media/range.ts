/** Reads files from the media server in bounded pieces. Nothing here tries forever: a file that cannot be read has to be reported. */

import type { Asset } from '@cutroom/core';

/** Why a file cannot be shown or heard. The text completes the sentence `"interview.mp4" cannot be used: …`. */
export class MediaError extends Error {
  constructor(
    message: string,
    /** Asking again later cannot help. */
    readonly permanent = false,
  ) {
    super(message);
    this.name = 'MediaError';
  }
}

export const describeProblem = (asset: Asset, error: Error): string => `"${asset.name}" cannot be used: ${error.message.replace(/\.$/, '')}.`;

interface Piece {
  bytes: Uint8Array<ArrayBuffer>;
  /** Size of the whole file. */
  size: number;
  /** Changes when the file is replaced. */
  version: string;
}

const TIMEOUT_MS = 15_000;
const RETRY_AFTER_MS = [120, 500];
/** Browsers open six connections to one server, and the rest of the app needs some of them. */
const PARALLEL = 4;

let active = 0;
const queue: (() => void)[] = [];

async function request(url: string, start: number, end: number): Promise<Piece> {
  // Newest request first, so a dragged playhead does not wait for places it has already left.
  if (active >= PARALLEL) await new Promise<void>((go) => queue.push(go));
  active++;
  try {
    // no-store: the browser's cache joins the range replies of a file into one huge entry and gets slower with every read.
    const response = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` }, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status !== 206) {
      void response.body?.cancel();
      if (response.status === 404 || response.status === 410) throw new MediaError('its file is missing. Import it again, or relink it if it was moved', true);
      if (response.status === 416) throw new MediaError('its file is empty. Import it again', true);
      throw new MediaError(response.ok ? 'the media server does not support range requests' : `the media server answered with error ${response.status}`, response.ok);
    }
    const { headers } = response;
    const size = Number(/\/(\d+)$/.exec(headers.get('content-range') ?? '')?.[1]);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== Math.min(end, size) - start) throw new MediaError('the media server sent an incomplete answer');
    return { bytes, size, version: `${size} ${headers.get('etag') ?? headers.get('last-modified') ?? ''}` };
  } catch (error) {
    throw error instanceof MediaError ? error : new MediaError('the media server does not answer. Check that the app is still running');
  } finally {
    active--;
    queue.pop()?.();
  }
}

async function fetchRange(url: string, start: number, end: number): Promise<Piece> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request(url, start, end);
    } catch (error) {
      const wait = RETRY_AFTER_MS[attempt];
      if (wait === undefined || (error as MediaError).permanent) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** Keeps the most recently used pieces of any number of files under one memory limit. */
export class PieceCache {
  private readonly pieces = new Map<string, Piece>();
  private readonly loading = new Map<string, Promise<Piece>>();
  private total = 0;

  constructor(private readonly limit: number) {}

  peek(key: string): Piece | undefined {
    const piece = this.pieces.get(key);
    if (piece) {
      this.pieces.delete(key);
      this.pieces.set(key, piece);
    }
    return piece;
  }

  async get(key: string, load: () => Promise<Piece>): Promise<Piece> {
    const known = this.peek(key);
    if (known) return known;
    let job = this.loading.get(key);
    if (!job) {
      job = load().finally(() => this.loading.delete(key));
      this.loading.set(key, job);
      const piece = await job;
      this.pieces.set(key, piece);
      this.total += piece.bytes.length;
      for (const [old, { bytes }] of this.pieces) {
        if (this.total <= this.limit || old === key) break;
        this.pieces.delete(old);
        this.total -= bytes.length;
      }
    }
    return job;
  }

  clear(): void {
    this.pieces.clear();
    this.total = 0;
  }
}

/** Blocks are what gets fetched and cached. */
export const BLOCK = 512 * 1024;

/** Random access to one file. */
export class RangeFile {
  private known: { size: number; version: string } | null = null;

  constructor(
    readonly url: string,
    private readonly cache: PieceCache,
  ) {}

  /** Arrives with the first block, so opening a file costs one request. */
  async size(): Promise<number> {
    return this.known?.size ?? (await this.block(0)).size;
  }

  /** Bytes start..end (end exclusive). Answers at once when they are cached. */
  read(start: number, end: number): Uint8Array<ArrayBuffer> | Promise<Uint8Array<ArrayBuffer>> {
    const first = Math.floor(start / BLOCK);
    const last = Math.floor((end - 1) / BLOCK);
    // Files are mostly read forward, so the next block is fetched before anyone asks for it.
    if (end - last * BLOCK > BLOCK / 2) this.load(last + 1, last + 1)?.catch(() => {});
    const only = first === last ? this.cached(first) : null;
    return only ? only.subarray(start - first * BLOCK, end - first * BLOCK) : this.gather(start, end, first, last);
  }

  cached(index: number): Uint8Array<ArrayBuffer> | null {
    return this.cache.peek(this.key(index))?.bytes ?? null;
  }

  /** Fetches blocks first..last. Null when they are all here, or lie past the end of the file. */
  load(first: number, last: number): Promise<void> | null {
    const end = this.known ? Math.min(last, Math.floor((this.known.size - 1) / BLOCK)) : last;
    const missing: number[] = [];
    for (let i = first; i <= end; i++) if (!this.cached(i)) missing.push(i);
    return missing.length ? Promise.all(missing.map((i) => this.block(i))).then(() => {}) : null;
  }

  private key(index: number): string {
    return `${index} ${this.url}`;
  }

  private async block(index: number): Promise<Piece> {
    const piece = await this.cache.get(this.key(index), () => fetchRange(this.url, index * BLOCK, (index + 1) * BLOCK));
    this.known ??= piece;
    if (this.known.version !== piece.version) {
      this.cache.clear();
      throw new MediaError('its file was replaced while it was open. Try again');
    }
    return piece;
  }

  private async gather(start: number, end: number, first: number, last: number): Promise<Uint8Array<ArrayBuffer>> {
    const pieces = await Promise.all(Array.from({ length: last - first + 1 }, (_, i) => this.block(first + i)));
    if (first === last) return pieces[0]!.bytes.subarray(start - first * BLOCK, end - first * BLOCK);
    const out = new Uint8Array(end - start);
    pieces.forEach(({ bytes }, i) => {
      const at = (first + i) * BLOCK;
      const from = Math.max(start, at);
      out.set(bytes.subarray(from - at, Math.min(end, at + BLOCK) - at), from - start);
    });
    return out;
  }
}
