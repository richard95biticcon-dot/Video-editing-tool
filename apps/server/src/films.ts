/**
 * Small films of sections of a timeline that take longer to draw than to play. A window draws one once and plays that from then on. They
 * can always be made again, so they get limited room, and what nobody has used for longest goes first.
 */
import type { ExportAck, ExportRequest } from '@cutroom/core';
import { on } from 'node:events';
import { mkdir, readdir, rm, stat, utimes } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import { ServerError } from './contracts';
import { KEY_EVERY } from './convert';
import { notFound } from './errors';
import { refuse } from './exporter';
import type { Ffmpeg } from './ffmpeg';
import { exists, moveWhole, tempPath, TEMP_SUFFIX } from './files';
import type { Paths } from './paths';
import { bytesPerFrame, recipe } from './recipes';
import { writeFrame } from './stretches';

const FOLDER = 'films';
const ENDING = '.mp4';
const ROOM = 2 * 2 ** 30;
/** What is half written for this long belongs to nobody any more. */
const LEFT_OVER_MS = 3_600_000;

const side = z.coerce.number().int().min(16).max(4096).multipleOf(2);
const shape = z.object({ width: side, height: side, frames: z.coerce.number().int().min(1).max(3000), num: z.coerce.number().int().min(1), den: z.coerce.number().int().min(1) });

export class Films {
  constructor(private readonly paths: Paths, private readonly ffmpeg: Ffmpeg, private readonly room = ROOM) {}

  /** Those of them that are there, which counts as using them. */
  async use(projectId: string, keys: string[]): Promise<string[]> {
    const there = new Set(await readdir(this.paths.project(projectId, FOLDER)).catch(() => []));
    const found = keys.filter((key) => there.has(key + ENDING));
    const now = new Date();
    await Promise.all(found.map((key) => utimes(this.path(projectId, key), now, now).catch(() => {})));
    return found;
  }

  async file(projectId: string, key: string): Promise<string> {
    const path = this.path(projectId, key);
    if (!(await exists(path))) throw notFound('That film');
    return path;
  }

  /** Takes one message for each frame, and answers it once it is written. The last answer means that the film is there; a line that breaks off leaves nothing behind. */
  async take(projectId: string, key: string, facts: unknown, socket: WebSocket): Promise<void> {
    // Listening begins at once: what comes while nobody listens would be lost.
    const messages = on(socket, 'message', { close: ['close'] }) as AsyncIterable<[Buffer]>;
    const answer = (received: number) => socket.readyState === socket.OPEN && socket.send(JSON.stringify({ received } satisfies ExportAck));
    try {
      const path = this.path(projectId, key);
      const { frames, num, den, ...size } = shape.parse(facts);
      if (!(await exists(this.paths.project(projectId)))) throw notFound('That project');
      const request: ExportRequest = { sequenceId: '', name: key, format: 'mp4', quality: 'standard', transport: 'nv12', fps: [num, den], frames, hasAudio: false, ...size };
      const info = await this.ffmpeg.info();
      if (!info?.encoders.has('libx264')) throw new ServerError('unsupported', 'This ffmpeg cannot write H.264.', 'Install a full build of ffmpeg. "npm run doctor" shows how.', 422);
      await mkdir(dirname(path), { recursive: true });
      const temp = tempPath(path);
      // Playing begins anywhere in it, and also goes backwards, so it is built like the small copies of the media.
      const writing = this.ffmpeg.feed([...recipe(request, info).picture!.args, '-g', String(KEY_EVERY), '-bf', '0', '-movflags', '+faststart', temp], { behind: true });
      try {
        answer(0);
        let taken = 0;
        for await (const [frame] of messages) {
          if (frame.length !== bytesPerFrame(request)) throw new ServerError('invalid', `Frame ${taken + 1} has ${frame.length} bytes instead of ${bytesPerFrame(request)}.`);
          await writeFrame(writing, frame);
          if (++taken === frames) break;
          answer(taken);
        }
        if (taken < frames) return;
        writing.stdin.end();
        await writing.ended;
        await moveWhole(temp, path);
        await this.tidy();
        answer(frames);
      } finally {
        writing.kill();
        await writing.ended.catch(() => {});
        await rm(temp, { force: true });
      }
    } catch (error) {
      refuse(socket, error);
    }
  }

  /** Makes room for new ones, and removes what a crash has left half written. */
  async tidy(): Promise<void> {
    const films: { path: string; size: number; used: number }[] = [];
    for (const projectId of await readdir(this.paths.projects)) {
      const folder = join(this.paths.projects, projectId, FOLDER);
      for (const name of await readdir(folder).catch(() => [])) {
        const path = join(folder, name);
        const facts = await stat(path).catch(() => null);
        if (!facts) continue;
        if (name.endsWith(ENDING)) films.push({ path, size: facts.size, used: facts.mtimeMs });
        else if (name.endsWith(TEMP_SUFFIX) && Date.now() - facts.mtimeMs > LEFT_OVER_MS) await rm(path, { force: true });
      }
    }
    let { room } = this;
    for (const { path, size } of films.sort((a, b) => b.used - a.used)) if ((room -= size) < 0) await rm(path, { force: true });
  }

  private path(projectId: string, key: string): string {
    if (!/^[0-9a-z]{28}$/.test(key)) throw notFound('That film');
    return this.paths.project(projectId, FOLDER, key + ENDING);
  }
}
