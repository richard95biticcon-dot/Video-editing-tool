/** Shared by the tests: throw-away folders, small waits, and media files whose frames carry their own number. */
import type { ServerEvent } from '@cutroom/core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  const folder = mkdtempSync(join(base, `cutroom-${label}-`));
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

/** Puts the EXIF note into a JPEG that says how it has to be turned. */
export function oriented(from: string, to: string, orientation: number): string {
  const bytes = readFileSync(from);
  const note = Buffer.from([0xff, 0xe1, 0, 34, ...Buffer.from('Exif\0\0', 'latin1'), 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
  writeFileSync(to, Buffer.concat([bytes.subarray(0, 2), note, bytes.subarray(2)]));
  return to;
}
