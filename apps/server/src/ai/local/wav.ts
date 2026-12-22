/** Sound files in and out: 48 kHz, 16 bit. */
import { open, type FileHandle } from 'node:fs/promises';
import type { Ffmpeg } from '../../ffmpeg';

export const RATE = 48_000;

/** Writes a stereo file piece by piece, so that ten minutes of music never sit in memory. */
export class WavWriter {
  private frames = 0;

  private constructor(private readonly file: FileHandle) {}

  static async create(path: string): Promise<WavWriter> {
    const writer = new WavWriter(await open(path, 'w'));
    await writer.file.write(writer.header());
    return writer;
  }

  async write(left: Float32Array, right: Float32Array): Promise<void> {
    const bytes = Buffer.alloc(left.length * 4);
    for (let i = 0; i < left.length; i++) {
      bytes.writeInt16LE(toInt(left[i]!), i * 4);
      bytes.writeInt16LE(toInt(right[i]!), i * 4 + 2);
    }
    await this.file.write(bytes);
    this.frames += left.length;
  }

  /** The length is only known now, so the header is written again. */
  async close(): Promise<void> {
    await this.file.write(this.header(), 0, 44, 0);
    await this.file.close();
  }

  private header(): Buffer {
    const data = this.frames * 4;
    const head = Buffer.alloc(44);
    head.write('RIFF', 0, 'latin1');
    head.writeUInt32LE(36 + data, 4);
    head.write('WAVEfmt ', 8, 'latin1');
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20);
    head.writeUInt16LE(2, 22);
    head.writeUInt32LE(RATE, 24);
    head.writeUInt32LE(RATE * 4, 28);
    head.writeUInt16LE(4, 32);
    head.writeUInt16LE(16, 34);
    head.write('data', 36, 'latin1');
    head.writeUInt32LE(data, 40);
    return head;
  }
}

const toInt = (sample: number): number => Math.round(Math.max(-1, Math.min(1, sample)) * 32767);

/** The sound of an ffmpeg input as one channel of samples between -1 and 1. */
export async function readSamples(ffmpeg: Ffmpeg, input: string[], rate: number, signal?: AbortSignal): Promise<Float32Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of ffmpeg.read([...input, '-vn', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { signal })) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + (bytes.length - (bytes.length % 4))));
}

/** Quiet stretches of a recording of speech, in seconds: 0.09 s or longer, at least 32 dB below the loudest part. */
export function quietParts(samples: Float32Array, rate: number): [number, number][] {
  const step = Math.round(rate / 100);
  const levels: number[] = [];
  for (let at = 0; at < samples.length; at += step) {
    let sum = 0;
    const end = Math.min(samples.length, at + step);
    for (let i = at; i < end; i++) sum += samples[i]! ** 2;
    levels.push(Math.sqrt(sum / (end - at)));
  }
  const limit = levels.reduce((most, level) => Math.max(most, level), 0) * 10 ** (-32 / 20);
  const out: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= levels.length; i++) {
    const quiet = i < levels.length && levels[i]! <= limit;
    if (quiet && start < 0) start = i;
    if (!quiet && start >= 0) {
      if (i - start >= 9) out.push([(start * step) / rate, Math.min(samples.length, i * step) / rate]);
      start = -1;
    }
  }
  return out;
}
