/**
 * Moving WebP pictures. ffmpeg reads a WebP that holds one picture and gives up on one that holds several, so each of them is taken out and wrapped as a
 * file of its own. Put together again they make an animated PNG, which knows the same things about a picture: where it lies, how long it is shown,
 * whether it covers or replaces what was there, and what is left behind when it goes.
 */
import { createWriteStream } from 'node:fs';
import { mkdtemp, open, rm, writeFile, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { crc32, deflate } from 'node:zlib';
import { ServerError } from './contracts';
import { fromUs, type Ffmpeg, type RunOptions } from './ffmpeg';
import type { Facts } from './probe';

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}
interface Frame extends Rect {
  ms: number;
  /** Lies on top of what was there. Otherwise it takes the place of it, holes and all. */
  over: boolean;
  /** Leaves nothing behind. */
  clears: boolean;
  /** Where its picture is in the file. */
  at: number;
  length: number;
}
interface Moving {
  width: number;
  height: number;
  frames: Frame[];
}

const MAX_SIDE = 4096;
const MAX_FRAMES = 5000;
const HEAD = 24;
const damaged = () => new ServerError('unsupported', 'This moving picture is damaged.', 'Save or download it again. If it plays in a browser, turn it into a GIF or MP4 and import that.', 422);

async function read(file: FileHandle, at: number, length: number): Promise<Buffer> {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, at);
  return buffer.subarray(0, bytesRead);
}

/** The pictures of a moving WebP, or null when the file is anything else. */
async function readMoving(file: FileHandle): Promise<Moving | null> {
  const head = await read(file, 0, 30);
  if (head.length < 30 || head.toString('latin1', 0, 4) !== 'RIFF' || head.toString('latin1', 8, 16) !== 'WEBPVP8X' || !(head[20]! & 2)) return null;
  const { size } = await file.stat();
  const [width, height] = [1 + head.readUIntLE(24, 3), 1 + head.readUIntLE(27, 3)];
  const frames: Frame[] = [];
  for (let at = 12; at + HEAD <= size && frames.length < MAX_FRAMES; ) {
    const h = await read(file, at, HEAD);
    const length = h.readUInt32LE(4);
    // A download that was cut short ends in the middle of a picture. Those before it are fine.
    if (at + 8 + length > size) break;
    if (h.toString('latin1', 0, 4) === 'ANMF' && length > 16) {
      const [left, top, right, bottom, ms] = [8, 11, 14, 17, 20].map((from) => h.readUIntLE(from, 3)) as [number, number, number, number, number];
      const frame = { left: 2 * left, top: 2 * top, width: 1 + right, height: 1 + bottom };
      if (frame.left + frame.width > width || frame.top + frame.height > height) throw damaged();
      // Browsers show pictures without a time for a tenth of a second, and people made theirs to look right there.
      frames.push({ ...frame, ms: ms > 10 ? ms : 100, over: !(h[23]! & 2), clears: Boolean(h[23]! & 1), at: at + HEAD, length: length - 16 });
    }
    at += 8 + length + (length & 1);
  }
  if (!frames.length) throw damaged();
  if (Math.max(width, height) > MAX_SIDE) throw new ServerError('unsupported', `This moving picture is too large (${width} x ${height}).`, `Make it at most ${MAX_SIDE} pixels wide and high.`, 415);
  return { width, height, frames };
}

async function opened<T>(path: string, work: (file: FileHandle) => Promise<T>): Promise<T> {
  const file = await open(path, 'r');
  try {
    return await work(file);
  } finally {
    await file.close();
  }
}

/** What there is to know about a moving WebP, or null for every other file. */
export async function movingFacts(path: string): Promise<Facts | null> {
  const moving = await opened(path, readMoving);
  if (!moving) return null;
  const { width, height, frames } = moving;
  const moves = frames.length > 1;
  const seconds = moves ? frames.reduce((sum, f) => sum + f.ms, 0) / 1000 : 0;
  const usual = frames.map((f) => f.ms).sort((a, b) => a - b)[frames.length >> 1]!;
  return {
    kind: moves ? 'video' : 'image', ext: 'webp', mime: 'image/webp', duration: seconds, pictureEnd: seconds, fps: moves ? Math.round(1e6 / usual) / 1000 : 0, ownClock: false,
    video: { index: 0, codec: 'webp', pixels: 'rgba', width, height, timeBase: '1:1000', interlaced: false, squarePixels: true, hdr: null, colour: null, mayBeClear: true },
    audio: [], playable: false, ...(moves ? { loops: true } : {}),
  };
}

/** The reader is only forced for a WebP with a single picture. */
export const needsFrames = ({ ext, demuxer }: Facts): boolean => ext === 'webp' && !demuxer;

/** Gives `work` the same pictures as a PNG, animated when there is more than one. It is gone afterwards. */
export async function withFrames<T>(path: string, ffmpeg: Ffmpeg, work: (png: string) => Promise<T>, options: RunOptions = {}): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'cutroom-moving-'));
  try {
    const moving = await opened(path, async (file) => {
      const found = await readMoving(file);
      for (const [i, f] of (found?.frames ?? []).entries()) await writeFile(join(folder, `${String(i).padStart(5, '0')}.webp`), alone(f, await read(file, f.at, f.length)));
      return found;
    });
    if (!moving) throw damaged();
    const { width, height } = moving;
    const { passthrough = [] } = (await ffmpeg.info()) ?? {};
    // Each picture has a size of its own. In the corner of one as large as the whole they all come out alike.
    const pictures = ffmpeg.read(['-f', 'image2', ...fromUs('%05d.webp'), '-vf', `format=rgba,pad=${width}:${height}:0:0:color=black@0`, ...passthrough, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], { ...options, cwd: folder });
    const png = join(folder, 'whole.png');
    await pipeline(together(moving, pieces(pictures, width * height * 4)), createWriteStream(png));
    return await work(png);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** One picture as a file of its own. The flag says that it may have holes. */
function alone({ width, height }: Rect, picture: Buffer): Buffer {
  const head = Buffer.alloc(30);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(22 + picture.length, 4);
  head.write('WEBPVP8X', 8, 'latin1');
  head.writeUInt32LE(10, 16);
  head[20] = 0x10;
  head.writeUIntLE(width - 1, 24, 3);
  head.writeUIntLE(height - 1, 27, 3);
  return Buffer.concat([head, picture]);
}

/** Cuts a stream into parts of one size. Each is only good until the next one is asked for. */
async function* pieces(stream: AsyncIterable<Buffer>, size: number): AsyncGenerator<Buffer> {
  const piece = Buffer.alloc(size);
  let filled = 0;
  for await (const bytes of stream) {
    for (let at = 0; at < bytes.length; ) {
      const taken = bytes.copy(piece, filled, at);
      at += taken;
      filled += taken;
      if (filled < size) continue;
      yield piece;
      filled = 0;
    }
  }
}

const u32 = (...values: number[]): Buffer => {
  const out = Buffer.alloc(4 * values.length);
  values.forEach((value, i) => out.writeUInt32BE(value, 4 * i));
  return out;
};
const u16 = (value: number): Buffer => Buffer.from([value >> 8, value & 255]);

function chunk(type: string, ...body: Buffer[]): Buffer {
  const named = Buffer.concat([Buffer.from(type, 'latin1'), ...body]);
  return Buffer.concat([u32(named.length - 4), named, u32(crc32(named))]);
}

const pack = promisify<Buffer, { level: number }, Buffer>(deflate);

/** The part of a picture that belongs to `area`, row by row as a PNG stores it. */
function rows(picture: Buffer, wide: number, f: Frame, area: Rect): Buffer {
  const row = 1 + area.width * 4;
  const out = Buffer.alloc(row * area.height);
  for (let y = 0; y < f.height; y++) picture.copy(out, (f.top - area.top + y) * row + 1 + (f.left - area.left) * 4, y * wide * 4, (y * wide + f.width) * 4);
  return out;
}

async function* together({ width, height, frames }: Moving, pictures: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  const moves = frames.length > 1;
  yield Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', u32(width, height), Buffer.from([8, 6, 0, 0, 0])), ...(moves ? [chunk('acTL', u32(frames.length, 0))] : [])]);
  let [count, order] = [0, 0];
  for await (const picture of pictures) {
    const f = frames[count];
    if (!f) break;
    // The first one of an animated PNG has to fill all of it.
    const area = count ? f : { left: 0, top: 0, width, height };
    if (moves) yield chunk('fcTL', u32(order++, area.width, area.height, area.left, area.top), u16(Math.min(f.ms, 65_535)), u16(1000), Buffer.from([f.clears ? 1 : 0, f.over && count ? 1 : 0]));
    const packed = await pack(rows(picture, width, f, area), { level: 3 });
    yield count ? chunk('fdAT', u32(order++), packed) : chunk('IDAT', packed);
    count++;
  }
  // Without one of them the rest would be shown at the wrong place and time.
  if (count < frames.length) throw damaged();
  yield chunk('IEND');
}
