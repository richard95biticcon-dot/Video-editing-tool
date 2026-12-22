/**
 * A page to show to somebody: finished exports in one HTML file, with all that is needed to watch them and to write notes on them. It opens
 * anywhere, asks for nothing outside of itself, and holds only what the person chose and typed in.
 */
import { makeId, PAGE_LIMIT, PAGE_VIDEOS, pageBytes, type ExportRequest, type Job, type PageChoice, type PageMade, type PageOrder, type SharedPage } from '@cutroom/core';
import { createHash } from 'node:crypto';
import { mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { ServerError, type JobContext } from './contracts';
import { notFound } from './errors';
import type { Exporter } from './exporter';
import { fromUs, type Ffmpeg } from './ffmpeg';
import { exists, moveInto, safeName } from './files';
import type { JobQueue } from './jobs';
import type { Paths } from './paths';
import { frameRate, hasPicture, seconds } from './recipes';

interface Order extends PageOrder {
  /** What the project remembers of it. It says nothing of this in the page, only the ids. */
  page: SharedPage;
}

const text = (most: number) => z.string().trim().min(1).max(most);
const orderShape = z.object({
  title: text(200), words: z.string().trim().max(2000),
  videos: z.array(z.object({ jobId: z.string(), name: text(200), small: z.boolean() })).min(1).max(PAGE_VIDEOS),
}) satisfies z.ZodType<PageOrder>;

/** The shorter side of a small copy and its kilobits per second, by how long a video may last for it. Every text of an ad can still be read. */
const COPIES: [upTo: number, side: number, kbit: number][] = [[60, 720, 1800], [300, 540, 1000], [1200, 480, 600], [Infinity, 360, 300]];
const SOUND_KBIT = 96;
/** For the index of the file, and because encoders only keep to a rate more or less. */
const SLACK = 1.05;
const MOST_FPS = 31;
const POSTER_SIDE = 480;

const copyFor = (length: number) => {
  const [, side, kbit] = COPIES.find(([upTo]) => length <= upTo)!;
  return { side, kbit };
};
/** The encoder may spend one second's worth at once, so this is never passed. */
const mostBytes = (length: number): number => Math.ceil(((copyFor(length).kbit * (length + 1) + SOUND_KBIT * length) * 1000 * SLACK) / 8) + 20_000;

const even = (n: number): number => Math.max(2, 2 * Math.round(n / 2));
const COLOUR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];

function copyArgs(from: string, to: string, request: ExportRequest): string[] {
  const { side, kbit } = copyFor(seconds(request));
  const scale = Math.min(1, side / Math.min(request.width, request.height));
  const { fps: [num, den] } = request;
  const half = frameRate(request) > MOST_FPS;
  const rate = frameRate(request) / (half ? 2 : 1);
  return [
    ...fromUs(from), '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
    '-vf', `${half ? `fps=${num}/${den * 2},` : ''}scale=${even(request.width * scale)}:${even(request.height * scale)}:flags=bicubic:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1`,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '25', '-maxrate', `${kbit}k`, '-bufsize', `${kbit}k`, '-g', String(Math.round(rate)), ...COLOUR,
    '-c:a', 'aac', '-b:a', `${SOUND_KBIT}k`, '-ac', '2', '-movflags', '+faststart', '-f', 'mp4', to,
  ];
}

/** Whether every browser plays it as it is. */
const playsAnywhere = ({ format, codec }: ExportRequest): boolean => format === 'mp4' && codec !== 'h265';

const hash = (source: string): string => `'sha256-${createHash('sha256').update(source).digest('base64')}'`;
/** For names and words that stand between tags or in an attribute. */
const plain = (words: string): string => words.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** For a script element that holds data: only "<" could end it. */
const data = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');

interface Shown {
  id: string;
  name: string;
  seconds: number;
  width: number;
  height: number;
  /** A small picture, as an address that holds it. */
  poster: string;
  /** The file that goes in. */
  path: string;
}

/** Everything in front of the videos. The script comes first, so that a large page can be seen while the rest is still being read. */
async function beginning({ title, words, page }: Order, videos: Shown[]): Promise<string> {
  const [style, ...scripts] = await Promise.all(['page.css', 'text.js', 'page.js'].map((name) => readFile(new URL(`./page/${name}`, import.meta.url), 'utf8')));
  const script = `'use strict';\n(() => {\n${scripts.join('\n')}})();\n`;
  // Nothing may be fetched or sent, and nothing may run but this one script. Blobs are the videos of the file, unpacked.
  const policy = `default-src 'none'; script-src ${hash(script)}; style-src ${hash(style!)}; img-src data:; media-src blob: data:; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'`;
  const facts = { page: page.id, title, words, videos: videos.map(({ path: _path, ...v }) => v) };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>${plain(title)}</title>
<link rel="icon" href="data:,">
<style>${style}</style>
</head>
<body>
<noscript><div class="plain"><h1>${plain(title)}</h1><p>${plain(words)}</p><p>Here you can only watch. To write notes into the picture, open this file in a browser: on a computer with a double click, on a phone with "Open with". Or answer the message this came with, and put the time before each note, like this: 0:07 The logo is too small.</p></div></noscript>
<main id="page"></main>
<script type="application/json" id="facts">${data(facts)}</script>
<script>${script}</script>
`;
}

/** Without scripts this is a video that plays. With them it is text, and the page takes the video out of it. */
const opening = ({ id, name, poster }: Shown): string => `<noscript data-video="${id}"><div class="plain"><h2>${plain(name)}</h2><video controls playsinline preload="none" poster="${poster}" src="data:video/mp4;base64,`;
const CLOSING = '"></video></div></noscript>\n';
/** The page looks for this to know that all of it has arrived. */
const ENDING = '<i id="end" hidden></i>\n</body>\n</html>\n';

/** Three bytes become four letters, so it is read in pieces that can be divided by three. */
const PIECE = 3 << 18;
async function inLetters(path: string, write: (letters: string) => Promise<unknown>): Promise<void> {
  const file = await open(path, 'r');
  try {
    const piece = Buffer.allocUnsafe(PIECE);
    for (let filled = PIECE; filled === PIECE; ) {
      filled = 0;
      for (let got = -1; got && filled < PIECE; filled += got) ({ bytesRead: got } = await file.read(piece, filled, PIECE - filled));
      if (filled) await write(piece.toString('base64', 0, filled));
    }
  } finally {
    await file.close();
  }
}

/** Shares of the progress bar: the small copies take nearly all of the time. */
const COPIES_SHARE = 0.9;

export class Pages {
  constructor(private readonly paths: Paths, private readonly queue: JobQueue, private readonly exporter: Exporter, private readonly ffmpeg: Ffmpeg) {
    // One after the other: each may keep the whole computer busy, and so two never want the same file name.
    queue.register<Order>('page', { concurrency: 1, onRestart: () => 'resume', run: (context) => this.run(context) });
  }

  /** What can go in, newest first. */
  async choices(projectId: string): Promise<PageChoice[]> {
    const jobs = await this.exporter.list(projectId);
    return jobs.flatMap((job) => {
      const request = this.requestOf(job.id);
      if (!request || !hasPicture(request) || request.format === 'png') return [];
      const { sequenceId, width, height } = request;
      const [length, sizeBytes, plays] = [seconds(request), job.sizeBytes ?? 0, playsAnywhere(request)];
      return [{ jobId: job.id, sequenceId, fileName: job.fileName!, url: job.downloadUrl!, at: job.updatedAt, seconds: length, width, height, sizeBytes, smallBytes: plays ? Math.min(sizeBytes, mostBytes(length)) : mostBytes(length), plays }];
    });
  }

  /** Finished pages whose files are still there, newest first. */
  async made(projectId: string): Promise<Job[]> {
    const jobs = this.queue.exports(projectId, 'page');
    const there = await Promise.all(jobs.map((job) => exists(this.paths.project(projectId, 'exports', job.fileName!))));
    return jobs.filter((_, i) => there[i]);
  }

  /** What every page was made from, also when its file is gone from here: it went out, and answers to it may still come. */
  sent(projectId: string): Record<string, SharedPage> {
    return Object.fromEntries(this.queue.exports(projectId, 'page').map(({ id }) => [id, this.queue.state<Order>(id)!.page]));
  }

  async start(projectId: string, body: unknown): Promise<PageMade> {
    const { title, words, videos } = orderShape.parse(body);
    const choices = new Map((await this.choices(projectId)).map((c) => [c.jobId, c]));
    const sizes = videos.map(({ jobId, name, small }) => {
      const choice = choices.get(jobId);
      if (!choice) throw notFound(`The export for "${name}"`, 'It may have been moved or deleted. Export it again.');
      if (!small && !choice.plays) throw new ServerError('unsupported', `"${choice.fileName}" does not play in every browser.`, 'Put a small copy of it in.', 422);
      return small ? choice.smallBytes : choice.sizeBytes;
    });
    if (pageBytes(sizes) > PAGE_LIMIT) throw new ServerError('too_large', `This page would have up to ${Math.round(pageBytes(sizes) / 1e6)} MB, and more than ${Math.round(PAGE_LIMIT / 1e6)} MB do not open well.`, videos.every((v) => v.small) ? 'Make two pages of it.' : 'Take small copies, or make two pages of it.', 422);
    if (videos.some((v) => v.small) && !(await this.ffmpeg.info())?.encoders.has('libx264')) throw new ServerError('unsupported', 'The ffmpeg on this computer cannot make small copies.', 'Put the files in as they are, or install a full build of ffmpeg. "npm run doctor" shows how.', 422);
    const page: SharedPage = {
      id: makeId('pag'), title, at: Date.now(),
      videos: videos.map(({ jobId, name }) => {
        const { sequenceId, footprint } = this.requestOf(jobId)!;
        return { id: makeId('vid'), name, sequenceId, ...(footprint ? { footprint } : {}) };
      }),
    };
    return { job: await this.queue.start<Order>({ projectId, kind: 'page', title: `Page "${title}"` }, { title, words, videos, page }), page };
  }

  async file(jobId: string): Promise<{ path: string; name: string }> {
    const job = this.queue.get(jobId);
    if (!job || job.kind !== 'page') throw notFound('That page');
    if (job.status !== 'done') throw new ServerError('conflict', 'That page is not finished.', undefined, 409);
    const path = this.paths.project(job.projectId, 'exports', job.fileName!);
    if (!(await exists(path))) throw notFound(`"${job.fileName}"`, 'It may have been moved or deleted. Make the page again.');
    return { path, name: job.fileName! };
  }

  // -------------------------------------------------------------------------------------------------------------------

  private requestOf(exportId: string): ExportRequest | undefined {
    return this.queue.state<{ request?: ExportRequest }>(exportId)?.request;
  }

  private async run({ job, state: order, signal, progress }: JobContext<Order>): Promise<Partial<Job>> {
    const folder = this.paths.project(job.projectId, 'exporting', job.id);
    await rm(folder, { recursive: true, force: true });
    await mkdir(folder, { recursive: true });
    try {
      const total = order.videos.reduce((sum, { jobId }) => sum + seconds(this.requestOf(jobId)!), 0);
      const shown: Shown[] = [];
      let behind = 0;
      for (const [i, { jobId, name, small }] of order.videos.entries()) {
        const request = this.requestOf(jobId)!;
        const length = seconds(request);
        progress((behind / total) * COPIES_SHARE, order.videos.length > 1 ? `Video ${i + 1} of ${order.videos.length}` : 'Making the video ready');
        const { path } = await this.exporter.file(jobId);
        const copy = small ? await this.copy(path, join(folder, `${i}.mp4`), request, signal, (t) => progress(((behind + Math.min(t, length)) / total) * COPIES_SHARE)) : path;
        shown.push({ id: order.page.videos[i]!.id, name, seconds: length, width: request.width, height: request.height, poster: await this.poster(path, join(folder, `${i}.jpg`), length, signal), path: copy });
        behind += length;
      }
      progress(COPIES_SHARE, 'Putting everything together');
      const draft = join(folder, 'page.html');
      await write(draft, order, shown, signal);
      const { size } = await stat(draft);
      const exports = this.paths.project(job.projectId, 'exports');
      await mkdir(exports, { recursive: true });
      const fileName = await freeName(exports, order.title);
      signal.throwIfAborted();
      await moveInto(draft, join(exports, fileName));
      return { title: fileName, fileName, sizeBytes: size, downloadUrl: `/api/pages/${job.id}/file` };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  /** A small copy, or the file itself when that is smaller still. */
  private async copy(from: string, to: string, request: ExportRequest, signal: AbortSignal, onTime: (seconds: number) => void): Promise<string> {
    await this.ffmpeg.run(copyArgs(from, to, request), { signal, onTime });
    return playsAnywhere(request) && (await stat(from)).size <= (await stat(to)).size ? from : to;
  }

  private async poster(from: string, to: string, length: number, signal: AbortSignal): Promise<string> {
    // The very first frame is often black or blurred.
    const at = Math.min(1, length * 0.1);
    const scale = `scale='if(gt(iw,ih),${POSTER_SIDE},-2)':'if(gt(iw,ih),-2,${POSTER_SIDE})':flags=bicubic:out_color_matrix=bt601:out_range=pc`;
    await this.ffmpeg.run(['-ss', at.toFixed(3), ...fromUs(from), '-map', '0:v:0', '-frames:v', '1', '-vf', `${scale},format=yuvj420p,setsar=1`, '-c:v', 'mjpeg', '-q:v', '5', '-f', 'image2', '-update', '1', to], { signal });
    return `data:image/jpeg;base64,${(await readFile(to)).toString('base64')}`;
  }
}

async function write(path: string, order: Order, videos: Shown[], signal: AbortSignal): Promise<void> {
  const file = await open(path, 'wx');
  try {
    await file.writeFile(await beginning(order, videos));
    for (const video of videos) {
      await file.writeFile(opening(video));
      await inLetters(video.path, (letters) => {
        signal.throwIfAborted();
        return file.writeFile(letters);
      });
      await file.writeFile(CLOSING);
    }
    await file.writeFile(ENDING);
    await file.sync();
  } finally {
    await file.close();
  }
}

/** "First round.html", then "First round 2.html"… */
async function freeName(folder: string, title: string): Promise<string> {
  const stem = safeName(title);
  for (let n = 1; ; n++) {
    const name = `${n > 1 ? `${stem} ${n}` : stem}.html`;
    if (!(await exists(join(folder, name)))) return name;
  }
}
