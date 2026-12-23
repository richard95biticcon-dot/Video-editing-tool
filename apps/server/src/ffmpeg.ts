/**
 * Runs ffmpeg and ffprobe. Files from people are untrusted input, so what these programs may open is fenced in here:
 * only local files, and only formats that hold their own media.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { dirname } from 'node:path';
import type { Writable } from 'node:stream';
import { ServerError } from './contracts';

const WINDOWS = process.platform === 'win32';

/** Left out on purpose: concat, hls, dash, sdp, image2 and others that open more files or addresses named inside the file. */
const FORMATS = [
  'mov', 'matroska', 'avi', 'mpegts', 'mpeg', 'mpegvideo', 'm4v', 'h264', 'hevc', 'av1', 'obu', 'ivf', 'flv', 'asf', 'rm', 'nut', 'mxf', 'gxf', 'dv', 'wtv', 'yuv4mpegpipe', 'mjpeg', 'gif', 'apng',
  'ogg', 'wav', 'w64', 'aiff', 'caf', 'mp3', 'aac', 'loas', 'flac', 'ac3', 'eac3', 'dts', 'dtshd', 'truehd', 'amr', 'amrnb', 'amrwb', 'ape', 'wv', 'tta', 'tak', 'au', 'mpc', 'mpc8', 'oma',
  'png_pipe', 'jpeg_pipe', 'webp_pipe', 'tiff_pipe', 'bmp_pipe', 'psd_pipe', 'exr_pipe', 'hdr_pipe', 'dpx_pipe', 'qoi_pipe', 'svg_pipe', 'jpegxl_pipe', 'jpegxl_anim', 'ico',
].join(',');

/** Input arguments for a file we did not write ourselves. */
export const fromUser = (path: string, demuxer?: string): string[] => ['-protocol_whitelist', 'file,pipe', '-format_whitelist', FORMATS, ...(demuxer ? ['-f', demuxer] : []), '-i', path];
/**
 * Input arguments for something this server made. It is fenced in as well, because a project that came as one file brought its own copies along, and one
 * of them could be a list of other films on this computer. The reader for pictures goes by the name of the file, and the names are ours. `forced` is a
 * list or raw sound that we wrote: no file can turn itself into one.
 */
export const fromUs = (path: string, forced?: string): string[] => ['-protocol_whitelist', 'file,pipe', '-format_whitelist', `${FORMATS},image2${forced ? `,${forced}` : ''}`, ...(forced ? ['-f', forced] : []), '-i', path];

const INSTALL: Partial<Record<NodeJS.Platform, string>> = {
  darwin: 'Install it with "brew install ffmpeg", then restart Cutroom.',
  win32: 'Install it with "winget install Gyan.FFmpeg", then open a new terminal and start Cutroom again.',
};
const missing = () => new ServerError('no_ffmpeg', 'ffmpeg is not installed, and Cutroom needs it to read and write media.', INSTALL[process.platform] ?? 'Install it with your package manager, for example "sudo apt install ffmpeg", then restart Cutroom.', 503);
const crashed = () => new ServerError('ffmpeg', 'ffmpeg crashed on this file.', 'Try again. If it happens every time, install a current ffmpeg ("npm run doctor" shows how), or convert the file with another program first.', 422);

const PLAIN: [RegExp, (match: RegExpExecArray) => ServerError][] = [
  [/No space left on device|Disk quota exceeded/i, () => new ServerError('disk_full', 'The disk is full.', 'Free some space, then try again.', 500)],
  [/moov atom not found/i, () => new ServerError('unsupported', 'This recording is incomplete: its index is missing.', 'The camera or recorder probably stopped before it finished the file. Copy the file again, or repair it with the recorder\'s own software.', 422)],
  [/not on whitelist|Protocol '\w+' not/i, () => new ServerError('unsupported', 'This is not a kind of file that can be imported.', undefined, 415)],
  [/Decoder \(codec (\w+)\) not found|Unknown decoder '?(\w+)|No decoder (?:could be )?found for.*?\b(\w+)/i, (m) => new ServerError('unsupported', `This ffmpeg cannot decode ${m[1] ?? m[2] ?? m[3]}.`, 'Install a full build of ffmpeg, or convert the file to MP4 (H.264).', 415)],
  [/Unknown encoder '(\w+)'/i, (m) => new ServerError('no_ffmpeg', `This ffmpeg cannot write ${m[1]!.replace(/^lib/, '')}.`, 'Install a full build of ffmpeg. Run "npm run doctor" to see what is missing.', 503)],
  [/Permission denied/i, () => new ServerError('no_access', 'Cutroom is not allowed to read this file.', 'Check its permissions.', 403)],
  [/Invalid data found|could not find codec parameters|Error splitting|partial file/i, () => new ServerError('unsupported', 'This file is damaged or not really a media file.', 'Try to play it in another player. If it plays there, convert it to MP4 and import that.', 422)],
];

function explain(stderr: string, name: string): ServerError {
  for (const [pattern, make] of PLAIN) {
    const match = pattern.exec(stderr);
    if (match) return make(match);
  }
  const last = stderr.trim().split('\n').filter((line) => !/^\s*(Error (opening|while)|Conversion failed)/i.test(line)).at(-1)?.replace(/^\[[^\]]*\]\s*/, '');
  return new ServerError('ffmpeg', `${name} stopped with an error${last ? `: ${last.slice(0, 300)}` : ''}.`, undefined, 422);
}

export interface RunOptions {
  signal?: AbortSignal;
  /** Seconds of output written so far. */
  onTime?: (seconds: number) => void;
  cwd?: string;
  /** Total time allowed. A run that makes no progress at all is stopped much earlier. */
  limitMs?: number;
  /** Lets everything else on the computer go first. For long work that nobody sits and waits for. */
  behind?: boolean;
}

interface Running {
  child: ChildProcess;
  /** Settles when the program has ended: rejects with something a person can read. */
  ended: Promise<void>;
  kill(reason?: Error): void;
}

const STALL_MS = 120_000;
const DEFAULT_LIMIT_MS = 12 * 3_600_000;

export interface FfmpegInfo {
  version: string;
  encoders: ReadonlySet<string>;
  decoders: ReadonlySet<string>;
  filters: ReadonlySet<string>;
  /** Older builds only know the option by its former name. */
  passthrough: string[];
  /** Newer builds can store the start of a track more exactly than to the millisecond. */
  movieTimescale: boolean;
  /** Newer builds can say how long a picture is shown without decoding it. */
  packetTimes: boolean;
}

/** The Linux builds that come with npm install crash when they load character sets of the system, as they do for every .ts file. */
const ENV = { ...process.env, GCONV_PATH: '/nonexistent' };

const everyone = new Set<ChildProcess>();
process.once('exit', () => everyone.forEach((child) => killGroup(child)));

export class Ffmpeg {
  private readonly live = new Set<ChildProcess>();
  private known: Promise<FfmpegInfo | null> | undefined;

  /** `pidFile` lists what is running, so that a crashed server's encodes can be stopped at the next start. */
  constructor(readonly ffmpeg: string, readonly ffprobe: string, private readonly pidFile?: string) {}

  /** Version and abilities. Null when ffmpeg is missing. */
  info(): Promise<FfmpegInfo | null> {
    return (this.known ??= readInfo(this.ffmpeg));
  }

  /** Runs to the end. Outputs must be files. */
  async run(args: string[], options: RunOptions = {}): Promise<void> {
    const running = this.launch(this.ffmpeg, ['-hide_banner', '-nostdin', '-v', 'error', '-y', '-nostats', '-progress', 'pipe:1', ...args], options);
    let seen = '';
    let stalled = setTimeout(() => {}, 0);
    const watch = () => {
      clearTimeout(stalled);
      stalled = setTimeout(() => running.kill(new ServerError('ffmpeg', 'ffmpeg made no progress for two minutes and was stopped.', 'The file may be damaged at that point.', 422)), STALL_MS);
    };
    watch();
    running.child.stdout!.setEncoding('utf8').on('data', (text: string) => {
      const at = /out_time=(\d+):(\d+):([\d.]+)/g;
      for (let m = at.exec(text), last; m; m = last) {
        last = at.exec(text);
        if (last || m[0] === seen) continue;
        seen = m[0];
        watch();
        options.onTime?.(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
      }
    });
    await running.ended.finally(() => clearTimeout(stalled));
  }

  /** What ffmpeg writes to pipe:1, piece by piece. Leaving the loop early stops the program, which is not an error. */
  async *read(args: string[], options: RunOptions = {}): AsyncGenerator<Buffer> {
    const running = this.launch(this.ffmpeg, ['-hide_banner', '-nostdin', '-v', 'error', ...args], options);
    try {
      for await (const chunk of running.child.stdout as AsyncIterable<Buffer>) yield chunk;
      await running.ended;
    } finally {
      running.ended.catch(() => {});
      running.kill();
    }
  }

  /** Starts an encode that is fed through its standard input. */
  feed(args: string[], options: RunOptions = {}): { stdin: Writable; ended: Promise<void>; kill(): void } {
    const running = this.launch(this.ffmpeg, ['-hide_banner', '-v', 'error', '-y', ...args], options, true);
    running.child.stdout!.resume();
    return { stdin: running.child.stdin!, ended: running.ended, kill: () => running.kill() };
  }

  async probe<T>(args: string[], options: RunOptions = {}): Promise<T> {
    const running = this.launch(this.ffprobe, ['-hide_banner', '-v', 'error', '-of', 'json', ...args], { limitMs: 60_000, ...options });
    const chunks: Buffer[] = [];
    for await (const chunk of running.child.stdout as AsyncIterable<Buffer>) chunks.push(chunk);
    await running.ended;
    return JSON.parse(Buffer.concat(chunks).toString()) as T;
  }

  killAll(): void {
    for (const child of this.live) killGroup(child);
  }

  /** Stops encodes that a crashed server left behind. Checks the command first: the number may belong to another program by now. */
  async reap(): Promise<void> {
    if (!this.pidFile || !this.ffmpeg || WINDOWS || !existsSync(this.pidFile)) return;
    const pids = readFileSync(this.pidFile, 'utf8').split('\n').map(Number).filter((pid) => pid > 1);
    rmSync(this.pidFile, { force: true });
    for (const pid of pids) {
      const command = await new Promise<string>((done) => execFile('ps', ['-o', 'args=', '-p', String(pid)], (_error, stdout) => done(stdout)));
      if (command.startsWith(this.ffmpeg) && command.includes(dirname(this.pidFile))) killPid(pid);
    }
  }

  private launch(program: string, args: string[], { signal, cwd, limitMs = DEFAULT_LIMIT_MS, behind }: RunOptions, stdin = false): Running {
    if (!program) throw missing();
    signal?.throwIfAborted();
    // Its own process group, so that Ctrl+C in the terminal reaches only the server, which then stops these in order.
    const child = spawn(program, args, { stdio: [stdin ? 'pipe' : 'ignore', 'pipe', 'pipe'], detached: !WINDOWS, windowsHide: true, cwd, env: ENV });
    this.track(child);
    if (behind) letOthersFirst(child);
    let stderr = '';
    child.stderr!.setEncoding('utf8').on('data', (text: string) => (stderr = (stderr + text).slice(-20_000)));
    child.stdin?.on('error', () => {}); // reported by the exit code
    let reason: unknown;
    const kill = (why?: Error) => {
      reason ??= why;
      killGroup(child);
    };
    const onAbort = () => kill(signal!.reason);
    signal?.addEventListener('abort', onAbort, { once: true });
    const limit = setTimeout(() => kill(new ServerError('timeout', 'ffmpeg took far too long and was stopped.', undefined, 422)), limitMs);
    const ended = new Promise<void>((resolve, reject) => {
      child.once('error', (error: NodeJS.ErrnoException) => reject(error.code === 'ENOENT' ? missing() : error));
      child.once('close', (code, by) => (reason ? reject(reason) : code === 0 ? resolve() : reject(by ? crashed() : explain(stderr, program === this.ffprobe ? 'ffprobe' : 'ffmpeg'))));
    }).finally(() => {
      clearTimeout(limit);
      signal?.removeEventListener('abort', onAbort);
    });
    ended.catch(() => {});
    return { child, ended, kill };
  }

  private track(child: ChildProcess): void {
    if (!child.pid) return;
    this.live.add(child);
    everyone.add(child);
    this.note();
    child.once('close', () => {
      this.live.delete(child);
      everyone.delete(child);
      this.note();
    });
  }

  private note(): void {
    if (!this.pidFile) return;
    try {
      writeFileSync(this.pidFile, [...this.live].map((c) => c.pid).join('\n'));
    } catch {
      // Only costs the clean-up after a crash; a full disk must not stop the server.
    }
  }
}

/** Right after the start: on Linux only the threads that begin later take it over. */
function letOthersFirst({ pid }: ChildProcess): void {
  try {
    if (pid) setPriority(pid, constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // It has ended already, or the system does not allow it. Then it runs like any other program.
  }
}

function killPid(pid: number): void {
  try {
    process.kill(WINDOWS ? pid : -pid, 'SIGKILL');
  } catch {
    // it ended by itself in the meantime
  }
}

const killGroup = (child: ChildProcess): void => {
  if (child.pid && child.exitCode === null && child.signalCode === null) killPid(child.pid);
};

async function readInfo(program: string): Promise<FfmpegInfo | null> {
  if (!program) return null;
  const ask = (...args: string[]) => new Promise<string>((done) => execFile(program, ['-hide_banner', ...args], { maxBuffer: 8e6, windowsHide: true }, (_error, stdout) => done(stdout)));
  const [version, encoders, decoders, filters, help, mp4, bitstreams] = await Promise.all([ask('-version'), ask('-encoders'), ask('-decoders'), ask('-filters'), ask('-h', 'long'), ask('-h', 'muxer=mp4'), ask('-bsfs')]);
  if (!version) return null;
  const names = (list: string, columns: RegExp) => new Set(list.split('\n').flatMap((line) => columns.exec(line)?.slice(1).filter(Boolean) ?? []));
  return {
    version: /version (\S+)/.exec(version)?.[1] ?? 'unknown',
    encoders: names(encoders, /^ [VAS][.\w]{5} (\S+)/),
    // "libdav1d   dav1d AV1 decoder by VideoLAN (codec av1)" counts for both names.
    decoders: names(decoders, /^ [VAS][.\w]{5} (\S+)(?:.*\(codec (\w+)\))?/),
    filters: names(filters, /^ [.\w]{2,3} (\w+)/),
    passthrough: [/^-fps_mode/m.test(help) ? '-fps_mode' : '-vsync', 'passthrough'],
    movieTimescale: mp4.includes('-movie_timescale'),
    packetTimes: /^setts/m.test(bitstreams),
  };
}
