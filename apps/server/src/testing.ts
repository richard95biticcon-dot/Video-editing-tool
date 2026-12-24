/** Shared by the tests: throw-away folders, small waits, and media files whose frames carry their own number. */
import type { ServerEvent } from '@cutroom/core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { afterAll } from 'vitest';
import type { Config } from './contracts';
import { EventHub } from './events';
import { Ffmpeg } from './ffmpeg';
import { findTools } from './locate';

/** What is tested. FFMPEG_PATH and FFPROBE_PATH choose another one, for example the old build that comes with npm install. */
export const tools = findTools();
export const testFfmpeg = new Ffmpeg(tools.ffmpeg, tools.ffprobe);
/** The build that comes with npm install cannot. */
export const readsDrawings = Boolean((await testFfmpeg.info())?.decoders.has('svg'));
/** Makes the samples and judges the results, so that the tested one cannot hide its own mistakes. */
export const trusted = findTools({ ...process.env, FFMPEG_PATH: '', FFPROBE_PATH: '' });
const judge = new Ffmpeg(trusted.ffmpeg, trusted.ffprobe);
export const inspect = <T>(args: string[]): Promise<T> => judge.probe<T>(args, { limitMs: 60_000 });

export function tempDir(label: string): string {
  const base = process.env.CUTROOM_TEST_TMP ?? tmpdir();
  mkdirSync(base, { recursive: true });
  // A Mac reaches this folder through a link, and the app gives real paths.
  const folder = realpathSync(mkdtempSync(join(base, `cutroom-${label}-`)));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

export const testConfig = (dataDir: string): Config => ({ host: '127.0.0.1', port: 0, dataDir, webDir: null, ...tools, version: 'test' });

/** Polls until the check returns something truthy. */
export async function until<T>(check: () => T | Promise<T>, what: string, ms = 20_000): Promise<NonNullable<Awaited<T>>> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value as NonNullable<Awaited<T>>;
    if (Date.now() > end) throw new Error(`Waited ${ms} ms for ${what}.`);
    await wait(20);
  }
}

export function recorder(): { hub: EventHub; events: ServerEvent[] } {
  const hub = new EventHub();
  const events: ServerEvent[] = [];
  hub.subscribe((event) => events.push(structuredClone(event)));
  return { hub, events };
}

const ffmpeg = (args: string[]): Buffer => execFileSync(trusted.ffmpeg, ['-v', 'error', '-nostdin', '-y', ...args], { maxBuffer: 1 << 28 });

/** Runs ffmpeg and returns the path of the file it made. */
export function make(out: string, ...args: string[]): string {
  ffmpeg([...args, out]);
  return out;
}

/** Input for `make`: frame n is a plain grey of 20 + 3n, so a frame that is missing, doubled or late shows. */
export const numbered = (frames = 60, fps = 30, size = '160x120'): string[] => ['-f', 'lavfi', '-i', `nullsrc=s=${size}:r=${fps}:d=${frames / fps},geq=lum='20+3*N':cb=128:cr=128,format=yuv420p`];
/** Input for `make`: silence with a beep from `at` on. */
export const beep = (at: number, seconds = 2): string[] => ['-f', 'lavfi', '-i', `aevalsrc='0.5*sin(2*PI*1000*t)*gte(t,${at})':s=48000:d=${seconds}`];

/** Average brightness (0..255) of every frame. In two steps, because ffmpeg gets big averages wrong. */
export const levels = (path: string, ...before: string[]): number[] => [...ffmpeg([...before, ...(/\.(mp4|mov)$/.test(path) ? ['-advanced_editlist', '0'] : []), '-i', path, '-map', '0:v:0', ...passthrough(), '-vf', 'scale=40:40:flags=area,scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'])];

/** The colour of one pixel of one frame, or of a still. */
export function pixel(path: string, x: number, y: number, frame = 0): [red: number, green: number, blue: number, alpha: number] {
  const [r = 0, g = 0, b = 0, a = 0] = ffmpeg(['-i', path, '-map', '0:v:0', '-vf', `select=eq(n\\,${frame}),format=rgba,crop=1:1:${x}:${y}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
  return [r, g, b, a];
}

let mode: string[] | undefined;
/** Keeps every frame at its own time. The option has changed its name between versions. */
export function passthrough(): string[] {
  return (mode ??= ffmpeg(['-h', 'full']).includes('-fps_mode') ? ['-fps_mode', 'passthrough'] : ['-vsync', 'passthrough']);
}

/** Seconds at which each frame is shown. Read the way the editor does, which needs no length for the last one: ffmpeg before 6 writes none. */
export async function times(path: string, stream = 'v:0'): Promise<number[]> {
  const { packets } = await inspect<{ packets: { pts_time: string }[] }>(['-select_streams', stream, '-show_entries', 'packet=pts_time', '-i', path]);
  return packets.map((p) => Number(p.pts_time)).sort((a, b) => a - b);
}

/** Writes a quarter turn into an MP4, the way phones do. */
export function turned(from: string, to: string): string {
  const bytes = readFileSync(from);
  const matrix = bytes.indexOf('tkhd') + 4 + 40;
  [0, 0x10000, 0, -0x10000, 0, 0, 0, 0, 0x40000000].forEach((value, i) => bytes.writeInt32BE(value, matrix + i * 4));
  writeFileSync(to, bytes);
  return to;
}

/** Puts the EXIF note into a JPEG that says how it has to be turned, and when it was taken. */
export function oriented(from: string, to: string, orientation: number, taken?: string): string {
  const bytes = readFileSync(from);
  const note = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), exifBlock(orientation, taken)]);
  writeFileSync(to, Buffer.concat([bytes.subarray(0, 2), u8(0xff, 0xe1), u16(note.length + 2), note, bytes.subarray(2)]));
  return to;
}

/** What a camera writes into a photo: how it was held, and in a list of its own when that was, as 2026:12:12 10:15:00. */
export function exifBlock(orientation: number, taken?: string): Buffer {
  const held = Buffer.concat([u16(0x0112, 3), u32(1), u16(orientation, 0)]);
  if (!taken) return Buffer.concat([Buffer.from('MM\0*'), u32(8), u16(1), held, u32(0)]);
  return Buffer.concat([Buffer.from('MM\0*'), u32(8), u16(2), held, u16(0x8769, 4), u32(1, 38), u32(0), u16(1, 0x9003, 2), u32(20, 56), u32(0), Buffer.from(`${taken}\0`)]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Files that no program here can write

/** The most memory this program has held at once, in megabytes. */
export const mostMemory = (): number => process.resourceUsage().maxRSS / 1024;

export const u8 = (...n: number[]) => Buffer.from(n);
export const u16 = (...n: number[]) => Buffer.concat(n.map((v) => u8(v >> 8, v & 255)));
export const u32 = (...n: number[]) => Buffer.concat(n.map((v) => u16(v >>> 16, v & 0xffff)));
export const box = (type: string, ...body: Buffer[]) => Buffer.concat([u32(8 + body.reduce((n, b) => n + b.length, 0)), Buffer.from(type, 'latin1'), ...body]);

export interface PhoneShape {
  cols: number;
  rows: number;
  width: number;
  height: number;
  /** Quarter turns against the clock. */
  irot?: number;
  imir?: number;
  colr?: Buffer;
  /** Leaves out what the pictures themselves say about their colours. */
  silent?: boolean;
  /** What the camera wrote down, see `exifBlock`. */
  exif?: Buffer;
  /** A colour for each tile, row by row. */
  colours: string[];
}

/** A photo the way a phone writes it: equal tiles, their shared settings kept apart, and a table of where everything is. */
export function phonePhoto(path: string, { cols, rows, width, height, irot, imir, colr, silent, exif, colours }: PhoneShape): string {
  const parts = colours.map((c, i) => make(`${path}-${i}.hevc`, '-f', 'lavfi', '-i', `color=${c}:s=128x128,format=gbrp,scale=out_color_matrix=bt601:out_range=pc,format=yuvj420p`, '-frames:v', '1', '-c:v', 'libx265', '-x265-params', `log-level=error:qp=4${silent ? '' : ':range=full:colormatrix=smpte170m'}`, '-f', 'hevc'));
  const units = parts.map((part) => {
    const stream = readFileSync(part);
    rmSync(part);
    const starts = [...stream.toString('latin1').matchAll(/\0\0\x01/g)].map((m) => m.index + 3);
    return starts.map((from, i) => stream.subarray(from, starts[i + 1] === undefined ? undefined : starts[i + 1]! - 3 - (stream[starts[i + 1]! - 4] === 0 ? 1 : 0)));
  });
  const kind = (unit: Buffer) => (unit[0]! >> 1) & 63;
  const settings = units[0]!.filter((u) => [32, 33, 34].includes(kind(u)));
  const hvcC = box('hvcC', u8(1), Buffer.alloc(20), u8(0xff, settings.length), ...settings.flatMap((s) => [u8(kind(s)), u16(1, s.length), s]));
  const pictures = units.map((list) => Buffer.concat(list.filter((u) => kind(u) < 32).flatMap((u) => [u32(u.length), u])));
  const ids = pictures.map((_, i) => i + 1);
  const grid = ids.length + 1;
  const single = ids.length === 1;
  // It begins with how far it is to the first word of the block.
  const note = exif && Buffer.concat([u32(6), Buffer.from('Exif\0\0'), exif]);
  const items = ids.length + (note ? 2 : 1);
  const properties = [box('ispe', u32(0, 128, 128)), hvcC, box('ispe', u32(0, width, height)), ...(colr ? [box('colr', colr)] : []), ...(irot === undefined ? [] : [box('irot', u8(irot))]), ...(imir === undefined ? [] : [box('imir', u8(imir))])];
  const mine = properties.map((_, i) => i + 1).slice(2);
  const idat = Buffer.concat([u8(0, 0, rows - 1, cols - 1), u16(width, height)]);
  const meta = (start: number) => {
    let from = start;
    return box('meta', u32(0),
      box('hdlr', u32(0, 0), Buffer.from('pict'), Buffer.alloc(13)),
      box('pitm', u32(0), u16(single ? 1 : grid)),
      box('iinf', u32(0), u16(items), ...[...ids, grid].map((id) => box('infe', u32(0x02000000), u16(id, 0), Buffer.from(id === grid ? 'grid\0' : 'hvc1\0'))), ...(note ? [box('infe', u32(0x02000000), u16(grid + 1, 0), Buffer.from('Exif\0'))] : [])),
      box('iref', u32(0), box('dimg', u16(grid, ids.length, ...ids))),
      box('iprp', box('ipco', ...properties), box('ipma', u32(0, ids.length + 1), ...ids.map((id) => Buffer.concat([u16(id), single ? u8(mine.length + 1, 0x82, ...mine) : u8(2, 0x81, 0x82)])), u16(grid), u8(mine.length, ...mine))),
      box('idat', idat),
      box('iloc', u32(0x01000000), u8(0x44, 0), u16(items), ...pictures.map((p, i) => {
        const place = Buffer.concat([u16(i + 1, 0, 0, 1), u32(from, p.length)]);
        from += p.length;
        return place;
      }), u16(grid, 1, 0, 1), u32(0, idat.length), ...(note ? [u16(grid + 1, 0, 0, 1), u32(from, note.length)] : [])));
  };
  const head = box('ftyp', Buffer.from('heic'), u32(0), Buffer.from('mif1heic'));
  writeFileSync(path, Buffer.concat([head, meta(head.length + meta(0).length + 8), box('mdat', ...pictures, ...(note ? [note] : []))]));
  return path;
}

/** A Photoshop file without layers. With a fourth channel its left half is see-through. */
export function photoshop(path: string, colour: number[], width = 64, height = 40): string {
  const planes = colour.map((value, channel) => Buffer.from(Array.from({ length: width * height }, (_, i) => (channel === 3 && i % width < width / 2 ? 0 : value))));
  writeFileSync(path, Buffer.concat([Buffer.from('8BPS'), u16(1), Buffer.alloc(6), u16(colour.length), u32(height, width), u16(8, 3), u32(0, 0, 0), u16(0), ...planes]));
  return path;
}
