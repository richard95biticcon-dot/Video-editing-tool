/** Tells what a file is from its first bytes. Names lie and extensions get lost, so they are never trusted. */
import { parseSubtitles, type Cue } from '@cutroom/core';
import { open, readFile, stat } from 'node:fs/promises';
import { ServerError } from './contracts';
import type { Still } from './still';

export type Sniffed =
  /** A picture; the reader is forced because ffmpeg would otherwise pick one by file name. */
  | ({ type: 'still' } & Still)
  | { type: 'font'; ext: string; mime: string }
  | { type: 'lut' }
  | { type: 'subtitles'; cues: Cue[] }
  /** Sound, video or something unknown: ffprobe decides. */
  | { type: 'media' };

const HEAD = 65_536;
const MAX_TEXT = 40e6;

const ascii = (bytes: Buffer, at: number, length: number): string => bytes.toString('latin1', at, at + length);
const refuse = (message: string, hint?: string): ServerError => new ServerError('unsupported', message, hint, 415);

const DOCUMENTS: [magic: string, what: string, hint: string][] = [
  ['%PDF', 'a PDF', 'Export the page you need as PNG or JPEG.'],
  ['PK\x03\x04', 'a ZIP archive or an office document', 'Unpack it and import the files inside.'],
  ['Rar!', 'a RAR archive', 'Unpack it and import the files inside.'],
  ['7z\xbc\xaf', 'a 7-Zip archive', 'Unpack it and import the files inside.'],
  ['\x1f\x8b', 'a compressed file or an editing project', 'Export the finished media from the program that made it.'],
  ['MZ', 'a program', 'Only media can be imported.'],
  ['\x7fELF', 'a program', 'Only media can be imported.'],
  ['FUJIFILMCCD', 'a camera RAW photo', 'Export it as JPEG, PNG or TIFF first.'],
  ['IIRO', 'a camera RAW photo', 'Export it as JPEG, PNG or TIFF first.'],
  ['IIU\0', 'a camera RAW photo', 'Export it as JPEG, PNG or TIFF first.'],
];

export async function sniff(path: string): Promise<Sniffed> {
  const file = await open(path, 'r');
  let bytes: Buffer;
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD), 0, HEAD, 0);
    bytes = buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
  if (!bytes.length) throw refuse('The file is empty.', 'It may not have finished copying or downloading.');
  for (const [magic, what, hint] of DOCUMENTS) if (ascii(bytes, 0, magic.length) === magic) throw refuse(`This is ${what}, not media.`, hint);
  return font(bytes) ?? still(bytes) ?? (isText(bytes) ? text(path, bytes) : { type: 'media' });
}

function font(b: Buffer): Sniffed | null {
  const tag = ascii(b, 0, 4);
  if (tag === 'wOF2') return { type: 'font', ext: 'woff2', mime: 'font/woff2' };
  if (tag === 'OTTO') return { type: 'font', ext: 'otf', mime: 'font/otf' };
  // The table count keeps other files that start with 0x00010000 out.
  if ((b.length > 12 && b.readUInt32BE(0) === 0x00010000 && b.readUInt16BE(4) > 3 && b.readUInt16BE(4) < 100) || tag === 'true') return { type: 'font', ext: 'ttf', mime: 'font/ttf' };
  if (tag === 'wOFF') throw refuse('Fonts in the older .woff format are not supported.', 'Use the .ttf, .otf or .woff2 file of the same font.');
  if (tag === 'ttcf') throw refuse('This file holds several fonts at once (a font collection).', 'Use the single .ttf or .otf files.');
  return null;
}

function still(b: Buffer): Sniffed | null {
  const make = (format: string, demuxer = `${format}_pipe`): Sniffed => ({ type: 'still', format, demuxer });
  const tag = ascii(b, 0, 4);
  if (tag === '\x89PNG') return b.includes('acTL') ? { type: 'media' } : make('png');
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return make('jpeg');
  if (tag === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    if (ascii(b, 12, 4) === 'VP8X' && b[20]! & 2) throw refuse('Animated WebP pictures are not supported by ffmpeg.', 'Save it as GIF or MP4 and import that.');
    return make('webp');
  }
  if (tag === 'II*\0' || tag === 'MM\0*') {
    if (ascii(b, 8, 2) === 'CR') throw refuse('This is a camera RAW photo, not media.', 'Export it as JPEG, PNG or TIFF first.');
    return make('tiff');
  }
  if (ascii(b, 0, 2) === 'BM' && b.length > 26 && b.readUInt32LE(6) === 0) return make('bmp');
  if (tag === '8BPS') return make('psd');
  if (tag === 'v/1\x01') return make('exr');
  if (tag === 'SDPX' || tag === 'XPDS') return make('dpx');
  if (tag === 'qoif') return make('qoi');
  if (/^#\?(RADIANCE|RGBE)/.test(ascii(b, 0, 10))) throw refuse('Radiance .hdr pictures are not supported.', 'Export the picture as JPEG, PNG or EXR.');
  if ((b[0] === 0xff && b[1] === 0x0a) || ascii(b, 4, 8) === 'JXL \r\n\x87\n') return make('jpegxl');
  if (ascii(b, 4, 4) === 'ftyp') {
    const brand = ascii(b, 8, 4);
    if (brand === 'crx ') throw refuse('This is a camera RAW photo, not media.', 'Export it as JPEG, PNG or TIFF first.');
    if (brand === 'avif') return make('avif', 'mov');
    if (['heic', 'heix', 'heim', 'heis', 'mif1'].includes(brand)) return make(b.subarray(0, 64).includes('avif') ? 'avif' : 'heic', 'mov');
  }
  return null;
}

function isText(b: Buffer): boolean {
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return true;
  const start = b.subarray(0, 4096);
  if (start.includes(0)) return false;
  let odd = 0;
  for (const byte of start) if (byte < 9 || (byte > 13 && byte < 32) || byte === 127) odd++;
  return odd === 0;
}

export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes); // old subtitle files
  }
}

async function text(path: string, head: Buffer): Promise<Sniffed> {
  const start = decodeText(head).trimStart();
  if (/^ffconcat|^#EXTM3U|^\[playlist\]|^<\?xml[^>]*>\s*<(MPD|playlist)|^<(MPD|smil)|^v=0\s+o=/i.test(start)) throw refuse('This is a playlist that only points at other files.', 'Import those files themselves.');
  if (/<svg[\s>]/i.test(start)) return { type: 'still', format: 'svg', demuxer: 'svg_pipe' };
  if (/^\s*<(!doctype html|html|head|body)/i.test(start)) throw refuse('This is a web page, not media.', 'Open it in a browser, and download the picture or video itself.');
  if ((await stat(path)).size > MAX_TEXT) throw refuse('This is a text file, not media.');
  const whole = decodeText(await readFile(path));
  if (/^\s*LUT_(1|3)D_SIZE\s+\d+/m.test(whole)) {
    checkCube(whole);
    return { type: 'lut' };
  }
  const cues = whole.includes('-->') ? parseSubtitles(whole) : [];
  if (cues.length) return { type: 'subtitles', cues };
  throw refuse('This is a text file, not media.');
}

/** A broken look would show up much later as wrong colours, so it is checked completely on the way in. */
export function checkCube(source: string): void {
  if (/^\s*LUT_1D_SIZE/m.test(source)) throw refuse('This is a 1D LUT. Cutroom uses 3D looks.', 'Export the look as a 3D .cube file.');
  const size = Number(/^\s*LUT_3D_SIZE\s+(\d+)/m.exec(source)?.[1]);
  const rows = source.split('\n').filter((line) => /^\s*[-+.\d]/.test(line));
  if (size < 2 || size > 128 || rows.length !== size ** 3 || !rows.every((row) => row.trim().split(/\s+/).length === 3 && row.trim().split(/\s+/).every((n) => Number.isFinite(Number(n))))) {
    throw refuse('This .cube file is damaged or incomplete.', `It should hold ${size ** 3 || 'size x size x size'} colours but has ${rows.length}. Export it again.`);
  }
}
