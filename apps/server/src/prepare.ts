/** Smaller copies of media for sending to other services. They are kept for a day, because the same file is often sent again. */
import { createHash } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { ServerError, type Media, type PreparedFile } from './contracts';
import { colourOfCopy, longSide, undo } from './convert';
import { fromUs, fromUser, type Ffmpeg } from './ffmpeg';
import { exists, tempPath } from './files';
import type { AssetRecord } from './library';
import { PRIORITY, type Pool } from './pool';
import { readOrientation, TURN } from './still';

type Options = NonNullable<Parameters<Media['prepare']>[3]>;
type Type = NonNullable<Options['type']>;

export interface Original {
  original: string;
  /** The copy made for browsers: plain colours, no surprises. */
  better: string | null;
  record: AssetRecord;
  folder: string;
}

const MIME: Record<Type, string> = { jpg: 'image/jpeg', png: 'image/png', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4' };
const KEEP_MS = 86_400_000;
const even = (n: number): number => Math.max(2, 2 * Math.round(n / 2));

export class Preparer {
  constructor(private readonly ffmpeg: Ffmpeg, private readonly pool: Pool) {}

  async prepare(source: Original, as: 'image' | 'audio' | 'video', options: Options): Promise<PreparedFile> {
    const { facts, clear } = source.record;
    if (!facts || (as === 'audio' ? !facts.audio.length : !facts.video)) throw new ServerError('invalid', as === 'audio' ? `"${source.record.asset.name}" has no sound.` : `"${source.record.asset.name}" has no picture.`, 'Choose another file.', 422);
    if (facts.video?.tiles && !source.better) throw new ServerError('conflict', `"${source.record.asset.name}" is not ready yet.`, 'Wait until its import has finished.', 409);
    const allowed: Type[] = as === 'image' ? ['jpg', 'png'] : as === 'audio' ? ['mp3', 'wav'] : ['mp4'];
    const type = options.type ?? (as === 'image' && clear ? 'png' : allowed[0]!);
    if (!allowed.includes(type)) throw new ServerError('invalid', `${type} is not a kind of ${as}.`);
    const wanted = { ...options, type };
    const { mtimeMs, size } = await stat(source.original);
    const folder = join(source.folder, 'prepared');
    const path = join(folder, `${createHash('sha256').update(JSON.stringify([as, wanted, mtimeMs, size, Boolean(source.better)])).digest('hex').slice(0, 24)}.${type}`);
    if (await exists(path)) await utimes(path, new Date(), new Date());
    else {
      await mkdir(folder, { recursive: true });
      const temp = tempPath(path);
      try {
        await this.pool.run(() => (as === 'image' ? this.image(source, temp, wanted) : as === 'audio' ? this.audio(source, temp, wanted) : this.video(source, temp, wanted)), { priority: PRIORITY.poster });
        await rename(temp, path);
      } finally {
        await rm(temp, { force: true });
      }
    }
    const { streams = [], format } = await this.ffmpeg.probe<{ streams?: { codec_type: string; width?: number; height?: number }[]; format?: { duration?: string } }>(['-show_entries', 'stream=codec_type,width,height:format=duration', ...fromUs(path)]);
    const picture = streams.find((s) => s.codec_type === 'video');
    return { path, mime: MIME[type], sizeBytes: (await stat(path)).size, width: picture?.width ?? 0, height: picture?.height ?? 0, duration: as === 'image' ? 0 : Number(format?.duration ?? 0) };
  }

  /** Deletes copies nobody used for a day. */
  async tidy(folder: string, now = Date.now()): Promise<void> {
    const prepared = join(folder, 'prepared');
    for (const name of await readdir(prepared).catch(() => [])) {
      const path = join(prepared, name);
      if (now - (await stat(path)).mtimeMs > KEEP_MS) await rm(path, { force: true });
    }
  }

  private async image(source: Original, out: string, { maxSide = 4096, maxBytes = Infinity, type, from }: Options & { type: Type }): Promise<void> {
    const { facts, asset } = source.record;
    const still = facts!.kind === 'image';
    const v = facts!.video!;
    const turn = still && facts!.demuxer && !source.better ? v.turn ?? TURN[await readOrientation(source.original, { format: facts!.ext === 'jpg' ? 'jpeg' : facts!.ext })] : '';
    const input = [...(still ? ['-noautorotate'] : from ? ['-ss', from.toFixed(3)] : []), ...(source.better ? fromUs(source.better) : [...(v.decoder ? ['-c:v', v.decoder] : []), ...fromUser(source.original, facts!.demuxer)])];
    const png = type === 'png';
    // Smaller step by step: first a little less quality, then fewer pixels.
    const tries = png ? [[1, 0], [0.8, 0], [0.64, 0], [0.5, 0], [0.4, 0], [0.3, 0], [0.2, 0]] : [[1, 2], [1, 4], [1, 7], [0.8, 5], [0.64, 5], [0.5, 6], [0.35, 7], [0.25, 8]];
    for (const [scale, quality] of tries as [number, number][]) {
      const size = longSide(asset, Math.max(16, Math.min(maxSide, Math.max(asset.width, asset.height)) * scale));
      const scaled = `scale=${size.width}:${size.height}:flags=lanczos${still && source.better ? '' : colours(source)}`;
      const jpeg = 'scale=out_color_matrix=bt601:out_range=pc,format=yuvj420p';
      // JPEG has no transparency: a cut-out product goes on white, the way shops show it.
      const paper = `${scaled},format=rgba,split[a][b];[a]lutrgb=r=255:g=255:b=255:a=255[w];[w][b]overlay=format=auto,${jpeg}`;
      const filters = [turn, png ? `${scaled},format=rgba` : source.record.clear && still ? paper : `${scaled},format=gbrp,${jpeg}`].filter(Boolean);
      const matte = png && !still && source.record.files.matte && source.better ? join(source.folder, source.record.files.matte) : null;
      await this.ffmpeg.run([
        ...input, ...(matte ? [...(from ? ['-ss', from.toFixed(3)] : []), ...fromUs(matte), '-filter_complex', `[1:v]scale=${size.width}:${size.height}:in_range=tv:out_range=pc,format=gray[m];[0:v]${scaled},format=rgb24[c];[c][m]alphamerge,format=rgba`] : ['-vf', filters.join(',')]),
        '-frames:v', '1', ...(png ? ['-c:v', 'png'] : ['-c:v', 'mjpeg', '-q:v', String(quality)]), '-f', 'image2', '-update', '1', out,
      ]);
      if ((await stat(out)).size <= maxBytes) return;
    }
    throw tooLarge(maxBytes);
  }

  private async audio(source: Original, out: string, { maxBytes = Infinity, type, from = 0, to }: Options & { type: Type }): Promise<void> {
    const { files, facts } = source.record;
    const input = files.audio ? fromUs(join(source.folder, files.audio)) : [...fromUser(source.original), '-map', `0:${facts!.audio[0]!.index}`];
    const info = await this.ffmpeg.info();
    const range = [...(from ? ['-ss', from.toFixed(3)] : []), ...(to === undefined ? [] : ['-t', Math.max(0.05, to - from).toFixed(3)])];
    const mp3 = info?.encoders.has('libmp3lame') ? 'libmp3lame' : 'libshine';
    for (const rate of type === 'wav' ? [0] : [64, 48, 32, 24, 16]) {
      // Cut after decoding, which is exact to the sample.
      await this.ffmpeg.run([...input, ...range, '-vn', '-map_metadata', '-1', '-ac', '1', '-ar', '16000', ...(type === 'wav' ? ['-c:a', 'pcm_s16le', '-f', 'wav'] : ['-c:a', mp3, '-b:a', `${rate}k`, '-f', 'mp3']), out]);
      if ((await stat(out)).size <= maxBytes) return;
    }
    throw tooLarge(maxBytes);
  }

  private async video(source: Original, out: string, { maxSide = 1920, maxBytes = Infinity, from = 0, to, fine }: Options): Promise<void> {
    const { facts, files, asset } = source.record;
    const v = facts!.video!;
    const scaled = longSide(v, maxSide);
    const size = { width: even(scaled.width), height: even(scaled.height) };
    const seconds = Math.max(0.1, (to ?? facts!.duration) - from);
    const sound = files.audio ? join(source.folder, files.audio) : null;
    const seek = from ? ['-ss', from.toFixed(3)] : [];
    const encode = (quality: string[]) => this.ffmpeg.run([
      ...seek, ...(source.better ? fromUs(source.better) : fromUser(source.original)), ...(sound ? [...seek, ...fromUs(sound)] : []),
      '-map', source.better ? '0:v:0' : `0:${v.index}`, ...(sound ? ['-map', '1:a:0'] : facts!.audio[0] && !source.better ? ['-map', `0:${facts!.audio[0].index}`] : []),
      '-t', seconds.toFixed(3), '-map_metadata', '-1', '-map_chapters', '-1',
      '-vf', `scale=${size.width}:${size.height}:flags=bicubic${colours(source)}:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1${fine && asset.fps ? `,fps=fps=${asset.fps}:start_time=0` : ''}`, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-c:v', 'libx264', '-preset', 'veryfast', ...quality, '-c:a', 'aac', '-b:a', fine ? '256k' : '128k', '-ac', '2', '-movflags', '+faststart', '-f', 'mp4', out,
    ]);
    await encode(['-crf', fine ? '12' : '18']);
    for (const share of [0.9, 0.7]) {
      if ((await stat(out)).size <= maxBytes) return;
      const rate = Math.floor((maxBytes * 8 * share) / seconds - 130_000);
      if (rate < 80_000) throw tooLarge(maxBytes);
      await encode(['-b:v', String(rate), '-maxrate', String(rate), '-bufsize', String(rate)]);
    }
    if ((await stat(out)).size > maxBytes) throw tooLarge(maxBytes);
  }
}

/** For the scale filter: how to read the colours of a video, whichever of its files is used. */
const colours = ({ better, record: { facts, clear } }: Original): string => undo(better ? colourOfCopy(facts!.video!, Boolean(clear)) : facts!.video!.colour);
const tooLarge = (maxBytes: number): ServerError => new ServerError('too_large', `This cannot be made smaller than ${(maxBytes / 1e6).toFixed(1)} MB, which is the most the other service accepts.`, 'Use a shorter piece of it.', 413);
