/** Facts about pictures that ffmpeg reports differently from version to version, or not at all, read from the file itself. */
import { open, type FileHandle } from 'node:fs/promises';

export interface Still {
  format: string;
  demuxer: string | undefined;
}

const HEAD = 1 << 20;

async function head(path: string, length = HEAD): Promise<Buffer> {
  const file: FileHandle = await open(path, 'r');
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

/** The EXIF number for how a picture has to be turned: 1 = as it is, 2..8 = mirrored or rotated, 5 and up swap width and height. */
export async function readOrientation(path: string, { format }: Pick<Still, 'format'>): Promise<number> {
  const bytes = await head(path);
  const exif = format === 'jpeg' ? jpegExif(bytes) : format === 'webp' ? webpExif(bytes) : format === 'png' ? pngExif(bytes) : format === 'tiff' ? bytes : null;
  const value = exif ? orientationTag(exif) : 1;
  return value >= 1 && value <= 8 ? value : 1;
}

function jpegExif(b: Buffer): Buffer | null {
  for (let at = 2; at + 10 < b.length && b[at] === 0xff; ) {
    const marker = b[at + 1]!;
    if (marker === 0xda) return null;
    const size = b.readUInt16BE(at + 2);
    if (marker === 0xe1 && b.toString('latin1', at + 4, at + 8) === 'Exif') return b.subarray(at + 10, at + 2 + size);
    at += 2 + size;
  }
  return null;
}

function webpExif(b: Buffer): Buffer | null {
  for (let at = 12; at + 8 < b.length; ) {
    const size = b.readUInt32LE(at + 4);
    if (b.toString('latin1', at, at + 4) === 'EXIF') {
      const data = b.subarray(at + 8, at + 8 + size);
      return data.toString('latin1', 0, 4) === 'Exif' ? data.subarray(6) : data;
    }
    at += 8 + size + (size % 2);
  }
  return null;
}

function pngExif(b: Buffer): Buffer | null {
  for (let at = 8; at + 12 < b.length; ) {
    const size = b.readUInt32BE(at);
    if (b.toString('latin1', at + 4, at + 8) === 'eXIf') return b.subarray(at + 8, at + 8 + size);
    at += 12 + size;
  }
  return null;
}

function orientationTag(tiff: Buffer): number {
  const little = tiff.toString('latin1', 0, 2) === 'II';
  if (tiff.length < 8 || (!little && tiff.toString('latin1', 0, 2) !== 'MM')) return 1;
  const u16 = (at: number) => (at + 2 > tiff.length ? 0 : little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const first = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  for (let i = 0, count = u16(first); i < count; i++) if (u16(first + 2 + i * 12) === 0x0112) return u16(first + 2 + i * 12 + 8);
  return 1;
}

/** Filters that turn a picture upright. */
export const TURN: Record<number, string> = { 1: '', 2: 'hflip', 3: 'hflip,vflip', 4: 'vflip', 5: 'transpose=cclock_flip', 6: 'transpose=clock', 7: 'transpose=clock_flip', 8: 'transpose=cclock' };

/** What an AVIF or HEIC file says about itself. ffmpeg only shows the coded picture, which may be one tile or miss its transparency. */
export async function readHeif(path: string): Promise<{ width: number; height: number; clear: boolean }> {
  const bytes = await head(path);
  let [width, height] = [0, 0];
  for (let at = bytes.indexOf('ispe'); at >= 0 && at + 16 <= bytes.length; at = bytes.indexOf('ispe', at + 4)) {
    const [w, h] = [bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12)];
    if (w * h > width * height) [width, height] = [w, h];
  }
  return { width, height, clear: bytes.includes('auxiliary:alpha') };
}
