/** Tells what a file is from its first bytes. Names lie and extensions get lost, so they are never trusted. */
import { parseTranscript, type Cue } from '@cutroom/core';
import { open, readFile, stat, type FileHandle } from 'node:fs/promises';
import { ServerError } from './contracts';
import type { Still } from './still';

export type Sniffed =
  /** A picture; the reader is forced because ffmpeg would otherwise pick one by file name. */
  | ({ type: 'still' } & Still)
  | { type: 'font'; ext: string; mime: string }
  | { type: 'lut' }
  | { type: 'subtitles'; cues: Cue[] }
  /** Something to read. Only looked for in files that somebody brings, whose name is known: a vendor that sends words instead of a picture has failed. */
  | { type: 'document'; ext: string; mime: string }
  /** Sound, video or something unknown: ffprobe decides. */
  | { type: 'media' };

const HEAD = 65_536;
const MAX_TEXT = 40e6;
/** Of the list of an archive. A drawing with many layers has some ten thousand parts. */
const MAX_LIST = 8e6;

const ascii = (bytes: Buffer, at: number, length: number): string => bytes.toString('latin1', at, at + length);
const refuse = (message: string, hint?: string): ServerError => new ServerError('unsupported', message, hint, 415);

const FIGMA = 'In Figma select the frame and use Export in the panel on the right: PNG at 2x for a picture, SVG for a logo.';
const ILLUSTRATOR = 'In Illustrator choose File, Export, Export As: SVG for a logo, PNG with a transparent background for a picture, PSD to keep the layers.';

/**
 * Working files of drawing programs, which only those programs can open. Some call themselves a ZIP archive or a PDF, and are known by something
 * only their program puts inside. A PSD keeps the most of them: its layers can be taken apart here.
 */
const DRAWINGS: [magic: string, inside: string, what: string, hint: string][] = [
  ['PK\x03\x04', 'Document.archive', 'a Procreate file', 'In Procreate choose Actions, Share, PSD: its layers can be taken apart here. PNG gives the picture alone.'],
  ['PK\x03\x04', 'canvas.fig', 'a Figma file', FIGMA],
  ['fig-kiwi', '', 'a Figma file', FIGMA],
  ['\0\xffKA', '', 'an Affinity file', 'In Affinity choose File, Export: PSD to keep the layers, PNG for the picture alone, SVG for a logo.'],
  ['%PDF', 'Adobe Illustrator', 'an Illustrator file', ILLUSTRATOR],
  ['%!PS', '', 'an Illustrator or EPS file', ILLUSTRATOR],
  ['\xc5\xd0\xd3\xc6', '', 'an EPS file', ILLUSTRATOR],
];
const OTHERS: [magic: string, what: string, hint: string][] = [
  ['%PDF', 'a PDF', 'Export the page you need as PNG or JPEG.'],
  ['PK\x03\x04', 'a ZIP archive or an office document', 'Unpack it and import the files inside. If it is a project of DaVinci Resolve, export its timeline there instead: File, Export, Timeline.'],
  ['\xd0\xcf\x11\xe0', 'an AAF or an old office document', 'A timeline opens here as XML, FCPXML, OpenTimelineIO or an EDL, so export it as one of these.'],
  ['Rar!', 'a RAR archive', 'Unpack it and import the files inside.'],
  ['7z\xbc\xaf', 'a 7-Zip archive', 'Unpack it and import the files inside.'],
  ['\x1f\x8b', 'a compressed file or an editing project', 'Export the finished media from the program that made it, or the timeline: Premiere Pro writes one that opens here with File, Export, Final Cut Pro XML.'],
  ['MZ', 'a program', 'Only media can be imported.'],
  ['\x7fELF', 'a program', 'Only media can be imported.'],
  ['FUJIFILMCCD', 'a camera RAW photo', 'Export it as JPEG, PNG or TIFF first.'],
  ['IIRO', 'a camera RAW photo', 'Export it as JPEG, PNG or TIFF first.'],
  ['IIU\0', 'a camera RAW photo', 'Export it as JPEG, PNG or TIFF first.'],
];

const OFFICE = 'application/vnd.openxmlformats-officedocument.';
/** Documents that are archives, by what lies inside. */
const DOCUMENTS: [inside: string, ext: string, mime: string][] = [
  ['word/document.xml', 'docx', `${OFFICE}wordprocessingml.document`],
  ['ppt/presentation.xml', 'pptx', `${OFFICE}presentationml.presentation`],
  ['xl/workbook.xml', 'xlsx', `${OFFICE}spreadsheetml.sheet`],
];
/** Those of LibreOffice say so in their first bytes. */
const OPEN = 'application/vnd.oasis.opendocument.';
const OPEN_KINDS: Record<string, string> = { text: 'odt', presentation: 'odp', spreadsheet: 'ods' };
/** Text says nothing about itself. A folder from a camera is full of it, and nobody wants to read that. */
const PLAIN = /\.(txt|text|md|markdown|csv|tsv)$/i;

function document(bytes: Buffer, inside: Buffer, name: string): Sniffed | null {
  if (ascii(bytes, 0, 4) === '%PDF') return { type: 'document', ext: 'pdf', mime: 'application/pdf' };
  if (ascii(bytes, 0, 5) === '{\\rtf') return { type: 'document', ext: 'rtf', mime: 'application/rtf' };
  if (ascii(bytes, 0, 4) === '\xd0\xcf\x11\xe0') {
    if (/\.(docx|pptx|xlsx)$/i.test(name)) throw refuse('This document is protected with a password.', 'Open it, take the password off, and save it again.');
    if (/\.(doc|ppt|xls)$/i.test(name)) throw refuse('This is a document of the old kind.', 'Open it and save it as .docx, .pptx or .xlsx.');
  }
  if (ascii(bytes, 0, 4) !== 'PK\x03\x04') return null;
  if (inside.includes('Index/Document.iwa')) throw refuse('This is a file of Pages, Keynote or Numbers.', 'Open it on your Mac, choose File, then Export To, and take Word, PowerPoint or PDF.');
  const [, ext, mime] = DOCUMENTS.find(([part]) => inside.includes(part)) ?? [];
  if (ext && mime) return { type: 'document', ext, mime };
  const open = ascii(bytes, 30, 8 + OPEN.length) === `mimetype${OPEN}` && /^[a-z]+/.exec(ascii(bytes, 38 + OPEN.length, 20))?.[0];
  return open && OPEN_KINDS[open] ? { type: 'document', ext: OPEN_KINDS[open], mime: OPEN + open } : null;
}

async function read(file: FileHandle, from: number, length: number): Promise<Buffer> {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, from);
  return buffer.subarray(0, bytesRead);
}

/** The list at the end of a ZIP archive, with the names of everything inside. Nothing is unpacked. */
async function contents(file: FileHandle): Promise<Buffer> {
  const tail = await read(file, Math.max(0, (await file.stat()).size - HEAD), HEAD);
  const end = tail.lastIndexOf('PK\x05\x06');
  return end < 0 || end + 20 > tail.length ? tail : read(file, tail.readUInt32LE(end + 16), Math.min(tail.readUInt32LE(end + 12), MAX_LIST));
}

/** `name`: what the file is called for whoever brings it. With it, documents are taken too. */
export async function sniff(path: string, name = ''): Promise<Sniffed> {
  const file = await open(path, 'r');
  let bytes: Buffer;
  let paper: Sniffed | null;
  try {
    bytes = await read(file, 0, HEAD);
    const inside = ascii(bytes, 0, 4) === 'PK\x03\x04' ? await contents(file) : bytes;
    // A brand guide that was laid out in Illustrator and saved as a PDF is one.
    const ready = /\.pdf$/i.test(name) && ascii(bytes, 0, 4) === '%PDF';
    if (!ready) for (const [magic, mark, what, hint] of DRAWINGS) if (ascii(bytes, 0, magic.length) === magic && inside.includes(mark)) throw refuse(`This is ${what}, not a finished picture.`, hint);
    paper = name ? document(bytes, inside, name) : null;
  } finally {
    await file.close();
  }
  if (!bytes.length) throw refuse('The file is empty.', 'It may not have finished copying or downloading.');
  if (paper) return paper;
  for (const [magic, what, hint] of OTHERS) if (ascii(bytes, 0, magic.length) === magic) throw refuse(`This is ${what}, not media.`, hint);
  return font(bytes) ?? still(bytes) ?? (isText(bytes) ? text(path, bytes, name) : { type: 'media' });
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
  // One that moves is taken apart in webp.ts.
  if (tag === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return ascii(b, 12, 4) === 'VP8X' && b[20]! & 2 ? { type: 'media' } : make('webp');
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

async function text(path: string, head: Buffer, name: string): Promise<Sniffed> {
  const start = decodeText(head).trimStart();
  if (/\.g(doc|slides|sheet)$/i.test(name)) throw refuse('This is only a link to a document of Google.', 'Open it there, choose File, then Download, and take Word or PDF.');
  if (/^ffconcat|^#EXTM3U|^\[playlist\]|^<\?xml[^>]*>\s*<(MPD|playlist)|^<(MPD|smil)|^v=0\s+o=/i.test(start)) throw refuse('This is a playlist that only points at other files.', 'Import those files themselves.');
  if (/<svg[\s>]/i.test(start)) return { type: 'still', format: 'svg', demuxer: 'svg_pipe' };
  if (/^\s*<(!doctype html|html|head|body)/i.test(start)) throw refuse('This is a web page, not media.', 'Open it in a browser, and download the picture or video itself.');
  if ((await stat(path)).size > MAX_TEXT) throw refuse('This is a text file, not media.');
  const whole = decodeText(await readFile(path));
  if (/^\s*LUT_(1|3)D_SIZE\s+\d+/m.test(whole)) {
    checkCube(whole);
    return { type: 'lut' };
  }
  const cues = parseTranscript(whole);
  if (cues.length) return { type: 'subtitles', cues };
  const ending = PLAIN.exec(name)?.[1]!.toLowerCase();
  if (ending) return { type: 'document', ext: ending, mime: 'text/plain; charset=utf-8' };
  throw refuse('This is a text file, not media.');
}

/** What is said in an .srt or .vtt file. Refuses anything that has no lines with times. */
export async function readTranscript(path: string): Promise<Cue[]> {
  const cues = (await stat(path)).size > MAX_TEXT ? [] : parseTranscript(decodeText(await readFile(path)));
  if (cues.length) return cues;
  throw refuse('There are no lines with times in this file.', 'A transcript with times is an .srt or .vtt file. Most programs that write down what is said can save one.');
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
