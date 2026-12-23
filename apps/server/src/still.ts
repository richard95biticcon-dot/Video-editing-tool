/** Facts about pictures that ffmpeg reports differently from version to version, or not at all, read from the file itself. */
import { open, type FileHandle } from 'node:fs/promises';

export interface Still {
  format: string;
  demuxer: string | undefined;
}

const HEAD = 1 << 20;

export async function head(path: string, length = HEAD): Promise<Buffer> {
  const file: FileHandle = await open(path, 'r');
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

/** Photoshop has a second format for very large files (PSB). It begins like the usual one, and ffmpeg does not know it. */
export const isLargeDesign = async (path: string): Promise<boolean> => (await head(path, 6)).toString('latin1') === '8BPS\0\x02';

/**
 * The shape of a drawing that names no size and only says which part of its plane it shows, as most logos do. ffmpeg takes
 * such a one for a square, and a wide logo would come with a lot of nothing above and below it.
 */
export async function drawnShape(path: string): Promise<{ width: number; height: number } | null> {
  const [tag = ''] = /<svg\b[^>]{0,5000}/i.exec((await head(path, 1 << 16)).toString('utf8')) ?? [];
  const sized = (side: string) => new RegExp(`\\s${side}\\s*=\\s*["']\\s*[\\d.]{1,20}\\s*(?:px|pt|pc|mm|cm|in)?\\s*["']`).test(tag);
  if (sized('width') && sized('height')) return null;
  const [, , width = 0, height = 0] = (/\sviewBox\s*=\s*["']([^"']{1,200})["']/.exec(tag)?.[1] ?? '').trim().split(/[\s,]+/).map(Number);
  if (!(width > 0 && height > 0 && Number.isFinite(width / height))) return null;
  const scale = 1000 / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** What a camera writes into its pictures. */
export interface Exif {
  /** 1 = as it is, 2..8 = mirrored or rotated, 5 and up swap width and height. */
  orientation: number;
  /** 2026:12:12 10:15:00, by the clock of the camera. */
  taken?: string;
}

export async function readExif(path: string, format: string): Promise<Exif | null> {
  const bytes = await head(path);
  const exif = format === 'jpeg' ? jpegExif(bytes) : format === 'webp' ? webpExif(bytes) : format === 'png' ? pngExif(bytes) : format === 'tiff' ? bytes : null;
  return exif && exifTags(exif);
}

/** How a picture has to be turned. */
export const readOrientation = async (path: string, { format }: Pick<Still, 'format'>): Promise<number> => (await readExif(path, format))?.orientation ?? 1;

export function jpegExif(b: Buffer): Buffer | null {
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

/** The block may be cut short or damaged: whatever is missing reads as 0. */
export function exifTags(tiff: Buffer): Exif {
  const little = tiff.toString('latin1', 0, 2) === 'II';
  if (tiff.length < 8 || (!little && tiff.toString('latin1', 0, 2) !== 'MM')) return { orientation: 1 };
  const u16 = (at: number) => (at + 2 > tiff.length ? 0 : little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (at + 4 > tiff.length ? 0 : little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  /** Where the value of a tag stands in a list. */
  const find = (list: number, tag: number): number | null => {
    if (list) for (let i = 0, count = u16(list); i < count; i++) if (u16(list + 2 + i * 12) === tag) return list + 2 + i * 12 + 8;
    return null;
  };
  const text = (at: number | null) => (at === null ? '' : tiff.toString('latin1', u32(at), u32(at) + 19));
  const first = u32(4);
  const [turn, more] = [find(first, 0x0112), find(first, 0x8769)];
  const orientation = turn === null ? 1 : u16(turn);
  // The moment it was taken, or for pictures from a scanner the moment they were read in.
  const taken = [...(more === null ? [] : [u32(more)]), first].flatMap((list) => [0x9003, 0x9004].map((tag) => text(find(list, tag)))).find((value) => /^\d{4}:/.test(value));
  return { orientation: orientation >= 1 && orientation <= 8 ? orientation : 1, ...(taken ? { taken } : {}) };
}

/** Filters that turn a picture upright. */
export const TURN: Record<number, string> = { 1: '', 2: 'hflip', 3: 'hflip,vflip', 4: 'vflip', 5: 'transpose=cclock_flip', 6: 'transpose=clock', 7: 'transpose=clock_flip', 8: 'transpose=cclock' };
