/** Small but real files, made with ffmpeg: what the stand-ins hand out in place of what a model would have made. */
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fromUs, type Ffmpeg } from '../../ffmpeg';
import { makeMusic, moodFor } from '../local/music';
import { makeSound, soundFor } from '../local/sounds';
import { WavWriter } from '../local/wav';
import { newId } from './kit';

export interface Size {
  width: number;
  height: number;
}
export interface Said {
  text: string;
  start: number;
  end: number;
}

interface Facts extends Size {
  seconds: number;
  hasSound: boolean;
}

/** The size of a shape such as "9:16" whose short side is `short`. */
export const frame = (aspect: string, short: number): Size => {
  const [w = 9, h = 16] = aspect.split(':').map(Number);
  return { width: Math.round((short * w) / Math.min(w, h)), height: Math.round((short * h) / Math.min(w, h)) };
};
/** Lines of a resolution such as "1080p", "768P" or "4k". */
export const lines = (name: string): number => ({ '4k': 2160, '2k': 1440 })[name.toLowerCase()] ?? Number.parseInt(name, 10);
/** What is read out of a script, without the directions. */
export const spoken = (script: string): string => script.replace(/\[[^\]]*\]|<[^>]*>|\([a-z ]+\)/g, ' ').replace(/\s+/g, ' ').trim();

const FPS = 24;
const VOICE_RATE = 24_000;
const ENCODE: Record<string, string[]> = {
  mp3: ['-c:a', 'libmp3lame', '-b:a', '128k'],
  m4a: ['-c:a', 'aac', '-b:a', '128k'],
  wav: ['-c:a', 'pcm_s16le'],
};
const FAST = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'];
/** A round hole with a hard edge. Drawn small and enlarged, because it is worked out point by point. */
const ROUND = `color=black:s=64x64:r=${FPS},geq=lum='255*lt(hypot(X-31.5,Y-31.5),28)':cb=128:cr=128`;

/** Where the words of a change go, so that they do not cover the ones that were there. */
const TOP = 'h/12';

const even = (n: number): number => Math.max(2, 2 * Math.round(n / 2));

export class Studio {
  private readonly made = new Map<string, Promise<string>>();

  /** Films are made no larger than `side` on their short side, to save time. */
  constructor(
    readonly ffmpeg: Ffmpeg,
    private readonly dir: string,
    private readonly side: number,
  ) {}

  path(ext: string): string {
    return join(this.dir, `${newId(8)}.${ext}`);
  }

  async facts(path: string): Promise<Facts> {
    const { format, streams } = await this.ffmpeg.probe<{ format: { duration?: string }; streams: { codec_type: string; width?: number; height?: number }[] }>(['-show_entries', 'format=duration:stream=codec_type,width,height', ...fromUs(path)]);
    const { width = 0, height = 0 } = streams.find((s) => s.codec_type === 'video') ?? {};
    return { width, height, seconds: Number(format.duration ?? 0), hasSound: streams.some((s) => s.codec_type === 'audio') };
  }

  /** A gradient in colours that belong to the words, with the words on it. */
  picture({ width, height }: Size, words: string, clear = false): Promise<string> {
    return this.once('png', ['picture', width, height, words, clear], async () => {
      const size = `${width}x${height}`;
      const label = await this.label(words, width);
      return [
        '-f', 'lavfi', '-i', `gradients=s=${size}:${colours(words)}:x0=0:y0=0:x1=1:y1=${height - 1}:d=1:r=1`,
        ...(clear ? ['-f', 'lavfi', '-i', ROUND, '-filter_complex', `[0:v]${label}format=rgba[p];[1:v]scale=${width}:${height},format=gray[hole];[p][hole]alphamerge`] : ['-vf', `${label}format=rgb24`]),
        '-frames:v', '1',
      ];
    });
  }

  /** What went in, in other colours, with the words at the top. Keeps its size when none is given. */
  repaint(source: string, words: string, size?: Size, clear = false): Promise<string> {
    return this.once('png', ['repaint', source, words, size, clear], async () => {
      const { width, height } = size ?? (await this.facts(source));
      const label = await this.label(words, width, TOP);
      const paint = `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},hue=h=40,${label}format=${clear ? 'rgba[p];[1:v]' : 'rgb24'}`;
      return [...fromUs(source), ...(clear ? ['-f', 'lavfi', '-i', ROUND, '-filter_complex', `${paint}scale=${width}:${height},format=gray[hole];[p][hole]alphamerge`] : ['-filter_complex', paint]), '-frames:v', '1'];
    });
  }

  cutOut(picture: string): Promise<string> {
    return this.once('png', ['cutOut', picture], async () => {
      const { width, height } = await this.facts(picture);
      return [...fromUs(picture), '-f', 'lavfi', '-i', ROUND, '-filter_complex', `[0:v]format=rgba[p];[1:v]scale=${width}:${height},format=gray[hole];[p][hole]alphamerge`, '-frames:v', '1'];
    });
  }

  enlarge(picture: string, factor: number): Promise<string> {
    return this.once('png', ['enlarge', picture, factor], async () => [...fromUs(picture), '-vf', `scale=iw*${factor}:ih*${factor}`, '-frames:v', '1']);
  }

  /** A film of this shape: from one still to another, over a still that drifts by, or over moving colours. */
  film(shape: Size, seconds: number, { words = '', still, last, sound = 'tone' }: { words?: string; still?: string; last?: string; sound?: string | null } = {}): Promise<string> {
    return this.once('mp4', ['film', shape, seconds, words, still, last, sound], async () => {
      const scale = Math.min(1, this.side / Math.min(shape.width, shape.height));
      const [w, h] = [even(shape.width * scale), even(shape.height * scale)];
      const hold = (picture: string) => ['-loop', '1', '-framerate', String(FPS), '-t', String(seconds), ...fromUs(picture)];
      const picture = still ? hold(still) : ['-f', 'lavfi', '-i', `gradients=s=${w}x${h}:${colours(words)}:speed=0.03:r=${FPS}:d=${seconds}`];
      const heard = sound === null ? [] : sound === 'tone' ? ['-f', 'lavfi', '-i', `sine=frequency=196:sample_rate=48000:duration=${seconds}`] : fromUs(sound);
      const label = await this.label(words, w, still && last ? TOP : undefined);
      if (still && last) {
        const whole = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=yuv420p,fps=${FPS}`;
        // The very first frame is the one picture and the very last frame the other, as the vendors promise.
        const change = `[a][b]xfade=transition=fade:offset=${1 / FPS}:duration=${seconds - 2 / FPS}`;
        return [...picture, ...hold(last), ...heard, '-filter_complex', `[0:v]${whole}[a];[1:v]${whole}[b];${change},${label}setsar=1[v]`, '-map', '[v]', ...(sound === null ? [] : ['-map', '2:a']), ...FAST, '-t', String(seconds)];
      }
      const drift = still ? `scale=${even(w * 1.2)}:${even(h * 1.2)}:force_original_aspect_ratio=increase,crop=${w}:${h}:'(iw-ow)*t/${seconds}':'(ih-oh)/2',` : '';
      return [...picture, ...heard, '-vf', `${drift}${label}setsar=1`, ...FAST, '-t', String(seconds)];
    });
  }

  /** The same footage in other colours, or larger, or with another voice. */
  async refilm(film: string, { words, short, voice }: { words?: string; short?: number; voice?: string }): Promise<string> {
    const { width, height, seconds } = await this.facts(film);
    const scale = short ? short / Math.min(width, height) : 1;
    return this.once('mp4', ['refilm', film, words, short, voice], async () => [
      ...fromUs(film), ...(voice ? fromUs(voice) : []),
      '-map', '0:v:0', '-map', voice ? '1:a:0' : '0:a:0?',
      '-vf', `scale=${even(width * scale)}:${even(height * scale)}${words === undefined ? '' : `,hue=h=60,${(await this.label(words, width, TOP)).replace(/,$/, '')}`}`.replace(/,$/, ''),
      ...FAST, '-t', String(seconds),
    ]);
  }

  /** The whole film in the middle of a larger frame, and around it itself, blurred and in other colours. Without sound. */
  async widen(film: string, shape: Size, words: string): Promise<string> {
    const { seconds } = await this.facts(film);
    const scale = Math.min(1, this.side / Math.min(shape.width, shape.height));
    const [w, h] = [even(shape.width * scale), even(shape.height * scale)];
    return this.once('mp4', ['widen', film, w, h, words], async () => [
      ...fromUs(film),
      '-filter_complex', `[0:v]split[a][b];[a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=8,hue=h=60[around];[b]scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2[film];[around][film]overlay=(W-w)/2:(H-h)/2,${await this.label(words, w, TOP)}setsar=1[v]`,
      '-map', '[v]', '-an', ...FAST, '-t', String(seconds),
    ]);
  }

  /** The same footage with a plain patch on each of these places, given in pixels, and no longer than `most` seconds. */
  async patch(film: string, places: { x: number; y: number }[], { sound, most }: { sound: boolean; most: number }): Promise<string> {
    const { width, height, seconds } = await this.facts(film);
    const side = even(Math.min(width, height) / 5);
    const patches = places.map(({ x, y }) => `drawbox=x=${Math.round(x - side / 2)}:y=${Math.round(y - side / 2)}:w=${side}:h=${side}:color=0x8a8f8c:t=fill`);
    return this.once('mp4', ['patch', film, places, sound, most], async () => [...fromUs(film), '-map', '0:v:0', ...(sound ? ['-map', '0:a:0?'] : []), '-vf', [...patches, 'setsar=1'].join(','), ...FAST, '-t', String(Math.min(seconds, most))]);
  }

  /** VP9 with an alpha channel, as the vendors return cut-outs. */
  cutOutFilm(film: string): Promise<string> {
    return this.once('webm', ['cutOutFilm', film], async () => {
      const { width, height, seconds } = await this.facts(film);
      return [
        ...fromUs(film), '-f', 'lavfi', '-i', ROUND,
        '-filter_complex', `[1:v]scale=${width}:${height},format=gray[hole];[0:v]fps=${FPS}[p];[p][hole]alphamerge,format=yuva420p[v]`, '-map', '[v]', '-map', '0:a:0?',
        '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-auto-alt-ref', '0', '-b:v', '600k', '-c:a', 'libopus', '-t', String(seconds),
      ];
    });
  }

  music(description: string, seconds: number, ext = 'mp3'): Promise<string> {
    return this.keep(['music', description, seconds, ext], async () => {
      const wav = this.path('wav');
      await makeMusic(wav, { mood: moodFor(description) ?? 'upbeat', seconds, seed: 1 });
      return this.convert(wav, ext, ['-t', String(seconds)]);
    });
  }

  effect(description: string, seconds: number, ext = 'mp3'): Promise<string> {
    return this.keep(['effect', description, seconds, ext], async () => {
      const wav = this.path('wav');
      const { left, right } = makeSound(soundFor(description) ?? 'whoosh', { seconds });
      const writer = await WavWriter.create(wav);
      await writer.write(left, right).finally(() => writer.close());
      return this.convert(wav, ext, ['-af', 'apad', '-t', String(seconds)]);
    });
  }

  /** The same words at the same times, a third higher: another voice as far as anybody can hear. */
  higher(sound: string): Promise<string> {
    return this.convert(sound, 'mp3', ['-af', 'aresample=48000,asetrate=60000,aresample=48000,atempo=0.8']);
  }

  /** The same sound in another form. */
  async convert(sound: string, ext: string, more: string[] = []): Promise<string> {
    const path = this.path(ext);
    await this.ffmpeg.run([...fromUs(sound), '-vn', ...more, ...ENCODE[ext]!, path]);
    return path;
  }

  /** Speaks a text and knows when every word was said, because each phrase is spoken and measured by itself. */
  async speech(text: string, ext = 'mp3', speed = 1): Promise<{ path: string; words: Said[]; seconds: number }> {
    const phrases = text.match(/[^\s.,;:!?…][^.,;:!?…]*[.,;:!?…"'”’)]*/g) ?? [text];
    const voices = (await this.ffmpeg.info())?.filters.has('flite') ? await this.speak(phrases) : phrases.map(hum);
    const words: Said[] = [];
    const sound: Float32Array[] = [];
    let at = 0;
    const append = (samples: Float32Array) => {
      sound.push(samples);
      at += samples.length / VOICE_RATE;
    };
    append(new Float32Array(VOICE_RATE * 0.1));
    for (const [i, phrase] of phrases.entries()) {
      const voice = trimmed(voices[i]!);
      const parts = phrase.trim().split(/\s+/);
      const weights = parts.map((p) => p.length + 2);
      const second = voice.length / VOICE_RATE / weights.reduce((a, b) => a + b, 0);
      let start = at;
      for (const [n, part] of parts.entries()) words.push({ text: part, start, end: (start += weights[n]! * second) });
      append(voice);
      append(new Float32Array(Math.round(VOICE_RATE * (/[.!?…]/.test(phrase.slice(-2)) ? 0.35 : 0.18))));
    }
    const raw = this.path('f32');
    await writeFile(raw, Buffer.concat(sound.map((s) => Buffer.from(s.buffer, s.byteOffset, s.byteLength))));
    const path = this.path(ext);
    await this.ffmpeg.run(['-f', 'f32le', '-ar', String(VOICE_RATE), '-ac', '1', ...fromUs(raw), '-af', `atempo=${speed}`, ...ENCODE[ext]!, path]);
    return { path, seconds: at / speed, words: words.map((w) => ({ text: w.text, start: w.start / speed, end: w.end / speed })) };
  }

  private async speak(phrases: string[]): Promise<Float32Array[]> {
    const files = phrases.map(() => ({ text: this.path('txt'), sound: this.path('f32') }));
    await Promise.all(files.map(({ text }, i) => writeFile(text, phrases[i]!)));
    await this.ffmpeg.run([
      ...files.flatMap(({ text }) => ['-f', 'lavfi', '-i', `flite=voice=slt:textfile=${escaped(text)}`]),
      ...files.flatMap(({ sound }, i) => ['-map', `${i}:a`, '-ar', String(VOICE_RATE), '-ac', '1', '-f', 'f32le', sound]),
    ]);
    return Promise.all(files.map(async ({ sound }) => new Float32Array(new Uint8Array(await readFile(sound)).buffer)));
  }

  /** The words on the picture, as a filter with a comma behind it. Nothing where ffmpeg was built without fonts. */
  private async label(words: string, width: number, height = '(h-text_h)/2'): Promise<string> {
    if (!words || !(await this.ffmpeg.info())?.filters.has('drawtext')) return '';
    const lines = words.replace(/\s+/g, ' ').slice(0, 110).match(/\S.{0,21}(?=\s|$)|\S{22}/g) ?? [];
    const file = this.path('txt');
    await writeFile(file, lines.join('\n'));
    return `drawtext=textfile=${escaped(file)}:expansion=none:fontsize=${Math.max(8, Math.round(width / 15))}:line_spacing=${Math.round(width / 50)}:fontcolor=white:shadowx=1:shadowy=1:x=(w-text_w)/2:y=${height},`;
  }

  private once(ext: string, what: unknown[], args: () => Promise<string[]>): Promise<string> {
    return this.keep(what, async () => {
      const path = this.path(ext);
      await this.ffmpeg.run([...(await args()), path]);
      return path;
    });
  }

  /** The same question gets the same file. */
  private keep(what: unknown[], make: () => Promise<string>): Promise<string> {
    const key = JSON.stringify(what);
    const known = this.made.get(key) ?? make();
    this.made.set(key, known);
    known.catch(() => this.made.delete(key));
    return known;
  }
}

/** A path inside a filter description. */
const escaped = (path: string): string => path.replaceAll('\\', '/').replace(/[:']/g, '\\\\$&');

function colours(words: string): string {
  const hue = [...words].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 210);
  const channel = (offset: number, light: number) => Math.round(255 * (light + 0.25 * Math.cos(((hue - offset) * Math.PI) / 180))).toString(16).padStart(2, '0');
  const colour = (light: number) => `0x${channel(0, light)}${channel(120, light)}${channel(240, light)}`;
  return `c0=${colour(0.6)}:c1=${colour(0.28)}`;
}

const QUIET = 0.01;
/** Without the silence before and after it. */
function trimmed(sound: Float32Array): Float32Array {
  const first = sound.findIndex((x) => Math.abs(x) > QUIET);
  const last = sound.findLastIndex((x) => Math.abs(x) > QUIET);
  return first < 0 ? sound : sound.subarray(first, last + 1);
}

/** One hum for each word, for a computer whose ffmpeg cannot speak. */
function hum(phrase: string): Float32Array {
  const words = phrase.trim().split(/\s+/).map((word) => ({ on: Math.round(VOICE_RATE * (0.07 + 0.05 * word.length)), off: Math.round(VOICE_RATE * 0.05) }));
  const out = new Float32Array(words.reduce((sum, { on, off }) => sum + on + off, 0));
  let at = 0;
  for (const { on, off } of words) {
    for (let i = 0; i < on; i++) out[at + i] = 0.3 * Math.sin((Math.PI * i) / on) * (Math.sin((2 * Math.PI * 150 * i) / VOICE_RATE) + 0.4 * Math.sin((2 * Math.PI * 450 * i) / VOICE_RATE));
    at += on + off;
  }
  return out;
}

const INTERVIEW: [speaker: number, line: string][] = [
  [0, 'So tell me, how did the whole thing start?'],
  [1, 'Honestly, it started with a burnt omelette. I had a pan that cost ninety euros and eggs still stuck to it after three months.'],
  [1, 'I looked it up, and it turns out most coatings are gone after a year. Nobody tells you that when you buy one.'],
  [0, 'And what did you do about it?'],
  [1, 'I called a foundry in the north. They laughed at me. Then they sent a sample, and it was too heavy to lift with one hand.'],
  [1, 'Here is the thing nobody expects. The best test is not a lab. You give it to someone who cooks every day and you wait for the phone to ring.'],
  [0, 'What would you do differently today?'],
  [1, 'I would talk to customers in the first week, not in the second year. That one mistake cost us about eighteen months.'],
  [1, 'If you only remember one thing from this, remember that. Ask before you build.'],
];

/** What the stand-ins hear in every recording: an interview between two people, told until the sound ends. */
export function heard(seconds: number): (Said & { speaker: number })[] {
  const out: (Said & { speaker: number })[] = [];
  let at = 0.2;
  for (let i = 0; ; i++) {
    const [speaker, line] = INTERVIEW[i % INTERVIEW.length]!;
    for (const text of line.split(' ')) {
      const end = at + 0.09 + 0.045 * text.length;
      if (end > seconds) return out;
      out.push({ text, start: at, end, speaker });
      at = end + 0.05 + (/,$/.test(text) ? 0.15 : 0);
    }
    at += 0.55;
  }
}
