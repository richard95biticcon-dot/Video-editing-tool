/** Repairs footage with nothing but this computer: pictures in between for slow motion, less noise, and light that does not flicker. */
import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { PreparedFile } from '../../contracts';
import { fromUs } from '../../ffmpeg';
import { measure } from '../../probe';
import type { Made, Task } from '../model';
import { noiseOf } from './noise';
import { GRID, relight, steadyLight } from './steady';

interface Footage extends PreparedFile {
  fps: number;
  frames: number;
}

/** No picture refers to a later one, so that pieces fit together without a gap. */
const PICTURE = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-g', '48', '-bf', '0', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const FILE = ['-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4'];
/** The sound was made for this job a moment ago, so it is taken as it is. */
const withSoundOf = (input: number): string[] => ['-map', `${input}:a:0?`, '-c:a', 'copy'];

/** The stretch this is about, a little better than it will be written in the end, with pictures at even times. */
async function footageOf(task: Task): Promise<Footage> {
  task.progress(null, 'Reading the footage');
  const file = await task.clip({ maxSide: task.params.size === '1080p' ? 1920 : 4096, fine: true });
  const { frames } = await measure(task.ffmpeg, file.path);
  return { ...file, frames, fps: task.inputs.video!.fps || frames / file.duration };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures in between

/** The filter also looks at the pictures around the two it is between. */
const [LEAD, TAIL] = [3, 3];
/** Shorter pieces are not worth a program of their own. */
const PIECE = 8;
const WAYS: Record<string, string> = {
  follow: 'mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd_threshold=10',
  blend: 'mi_mode=blend:scd_threshold=10',
};
/** The film backwards up to its first picture. Without it the filter takes the first movement for a cut and leaves its pictures out. */
const RUN_UP = `split[a][b];[a]trim=start_frame=1:end_frame=${LEAD + 1},reverse,setpts=PTS-STARTPTS[c];[c][b]concat`;

/** Even pieces of a stretch, as first picture and the one after the last. */
export function pieces(frames: number, most: number): [from: number, to: number][] {
  const count = Math.max(1, Math.min(most, Math.floor(frames / PIECE)));
  return Array.from({ length: count }, (_, i) => [Math.round((frames * i) / count), Math.round((frames * (i + 1)) / count)]);
}

/** Keeps the timing and has several pictures for each one that was filmed. Working them out takes long, so it is done in pieces side by side. */
export async function smoothMotion(task: Task): Promise<Made> {
  const { ffmpeg, signal } = task;
  const footage = await footageOf(task);
  const { fps, frames } = footage;
  const passthrough = (await ffmpeg.info())?.passthrough ?? [];
  const factor = Number(task.params.factor);
  const work = pieces(frames, Math.max(1, Math.min(8, availableParallelism() - 1)));
  const done = work.map(() => 0);
  const parts = work.map(() => task.temp('mp4'));
  const stop = new AbortController();
  const either = AbortSignal.any([signal, stop.signal]);
  const label = 'Working out the pictures in between';
  task.progress(0, label);
  await Promise.all(work.map(([from, to], i) => {
    const before = from && LEAD;
    const filters = [
      `trim=end_frame=${before + to - from + TAIL}`, 'setpts=PTS-STARTPTS', ...(from || frames <= LEAD ? [] : [RUN_UP]), `tpad=stop=${TAIL}:stop_mode=clone`, `minterpolate=fps=${fps * factor}:${WAYS[String(task.params.way)]}`,
      ...(from || frames > LEAD ? [`trim=start_frame=${LEAD * factor}`] : []), `trim=end_frame=${(to - from) * factor}`, 'setpts=PTS-STARTPTS',
    ];
    return ffmpeg.run([...(from ? ['-ss', ((from - before - 0.25) / fps).toFixed(6)] : []), ...fromUs(footage.path), '-an', '-vf', filters.join(','), ...passthrough, ...PICTURE, ...FILE, parts[i]!], {
      signal: either, behind: true,
      onTime: (seconds) => {
        done[i] = Math.min(to - from, seconds * fps);
        task.progress(done.reduce((a, b) => a + b, 0) / frames, label);
      },
    });
  })).catch((error) => {
    stop.abort(error);
    throw error;
  });
  const list = task.temp('txt');
  // Told how long each piece is, because the files round that to a millisecond.
  await writeFile(list, parts.map((part, i) => `file ${basename(part)}\nduration ${((work[i]![1] - work[i]![0]) / fps).toFixed(6)}\n`).join(''));
  const path = task.temp('mp4');
  await ffmpeg.run(['-f', 'concat', '-safe', '0', ...fromUs(list), ...fromUs(footage.path), '-map', '0:v:0', '-c:v', 'copy', ...withSoundOf(1), ...FILE, path], { signal });
  return { media: { path } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Noise

/** How strong the filter has to be for each step of noise. Measured on films whose clean version was known. */
const AMOUNTS: Record<string, number> = { light: 0.8, normal: 1.35, strong: 2 };
const LOOKS = 5;
/** Finer than this the filter does nothing, and coarser it leaves wax figures. */
const [WEAKEST, STRONGEST] = [1.5, 20];

/** How strong the noise is, as the usual distance from the right value. Saving a film smooths some of its pictures more than others, so this is the average of a few. */
async function noiseIn(task: Task, { path, width, height, duration, fps }: Footage): Promise<number> {
  const size = width * height;
  const found: number[] = [];
  for (let i = 0; i < LOOKS; i++) {
    const at = (duration * (i + 0.5)) / LOOKS;
    const chunks: Buffer[] = [];
    for await (const chunk of task.ffmpeg.read(['-ss', Math.max(0, at - 1 / fps).toFixed(3), ...fromUs(path), '-an', '-frames:v', '2', '-vf', 'extractplanes=y', '-f', 'rawvideo', 'pipe:1'], { signal: task.signal })) chunks.push(chunk);
    const pictures = Buffer.concat(chunks);
    if (pictures.length >= size) found.push(noiseOf(pictures.subarray(0, size), pictures.length >= size * 2 ? pictures.subarray(size, size * 2) : null, width));
  }
  return found.reduce((a, b) => a + b, 0) / Math.max(1, found.length);
}

export async function lessNoise(task: Task): Promise<Made> {
  const footage = await footageOf(task);
  task.progress(null, 'Looking how much noise there is');
  const strength = Math.max(WEAKEST, Math.min(STRONGEST, (await noiseIn(task, footage)) * AMOUNTS[String(task.params.strength)]!));
  const path = task.temp('mp4');
  await task.ffmpeg.run([...fromUs(footage.path), '-map', '0:v:0', ...withSoundOf(0), '-vf', `nlmeans=s=${strength.toFixed(1)}:p=5:r=7`, ...PICTURE, ...FILE, path], {
    signal: task.signal, behind: true, onTime: (seconds) => task.progress(Math.min(1, seconds / footage.duration), 'Taking the noise away'),
  });
  return { media: { path } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Flickering light

/** Whole pictures of `bytes` bytes from a stream. Each is a piece of memory of its own. */
async function* whole(stream: AsyncIterable<Buffer>, bytes: number): AsyncGenerator<Buffer> {
  let picture = Buffer.allocUnsafeSlow(bytes);
  let filled = 0;
  for await (const chunk of stream) {
    for (let at = 0; at < chunk.length; ) {
      const taken = chunk.copy(picture, filled, at);
      at += taken;
      filled += taken;
      if (filled < bytes) break;
      yield picture;
      picture = Buffer.allocUnsafeSlow(bytes);
      filled = 0;
    }
  }
}

export async function steadyFootage(task: Task): Promise<Made> {
  const { ffmpeg, signal } = task;
  const { path, width, height, fps, frames } = await footageOf(task);
  const passthrough = (await ffmpeg.info())?.passthrough ?? [];
  const pictures = (filter: string, format: string, bytes: number, label: string, share: number) => {
    const stream = whole(ffmpeg.read([...fromUs(path), '-map', '0:v:0', '-vf', filter, ...passthrough, '-f', 'rawvideo', '-pix_fmt', format, 'pipe:1'], { signal, behind: true }), bytes);
    let seen = 0;
    return (async function* () {
      for await (const picture of stream) {
        yield picture;
        if (++seen % 8 === 0) task.progress(Math.min(1, share === 1 ? seen / frames : (seen / frames) * share), label);
      }
    })();
  };
  const { along, gains } = await steadyLight(pictures(`scale=${GRID}:${GRID}:flags=area`, 'gray', GRID * GRID, 'Watching the light', 0.2), fps);
  const out = task.temp('mp4');
  const { stdin, ended } = ffmpeg.feed(
    ['-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${width}x${height}`, '-r', String(fps), '-i', 'pipe:0', ...fromUs(path), '-map', '0:v:0', ...withSoundOf(1), ...PICTURE, ...FILE, out],
    { signal, behind: true },
  );
  const relit = async function* () {
    let n = 0;
    for await (const picture of pictures('null', 'yuv420p', (width * height * 3) / 2, 'Evening out the light', 1)) {
      relight(picture, width, height, along, gains[Math.min(n++, gains.length - 1)]!);
      yield picture;
    }
  };
  // A closed pipe says nothing; how the encoder ended does.
  await Promise.all([pipeline(Readable.from(relit()), stdin).catch(async (error) => {
    await ended;
    throw error;
  }), ended]);
  return { media: { path: out } };
}
