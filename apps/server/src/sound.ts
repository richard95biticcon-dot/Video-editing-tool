/** Reads the 48 kHz stereo WAV once, piece by piece, and measures what the editor needs: waveform, loudness and quiet stretches. */
import { encodePeaks, PEAKS_BUCKET, peakToByte } from '@cutroom/core';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { ServerError } from './contracts';
import { VoiceFinder } from './voiced';

export const SAMPLE_RATE = 48_000;
const FRAME_BYTES = 4;
/** Level of a stretch without any signal. */
const FLOOR_DB = -100;

/** Position and length of the samples. The header of files made elsewhere can be longer than usual. */
async function findSamples(path: string): Promise<{ start: number; end: number }> {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    const head = Buffer.alloc(12);
    for (let at = 12; at + 8 <= size; ) {
      await file.read(head, 0, 8, at);
      const length = head.readUInt32LE(4);
      if (head.toString('latin1', 0, 4) === 'data') return { start: at + 8, end: Math.min(size, at + 8 + length) };
      at += 8 + length + (length % 2);
    }
  } finally {
    await file.close();
  }
  throw new ServerError('invalid', 'The sound could not be read.', undefined, 422);
}

/** Interleaved left and right samples, in pieces that always hold whole frames. */
export async function* samples(path: string, signal?: AbortSignal): AsyncGenerator<Int16Array> {
  const { start, end } = await findSamples(path);
  if (end <= start) return;
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of createReadStream(path, { start, end: end - 1, highWaterMark: 1 << 18, ...(signal ? { signal } : {}) }) as AsyncIterable<Buffer>) {
    const bytes = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    const whole = bytes.length - (bytes.length % FRAME_BYTES);
    rest = bytes.subarray(whole);
    // Copied, because the samples have to start at an even address.
    yield new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + whole));
  }
}

export interface Sound {
  /** Seconds. */
  duration: number;
  peaks: Uint8Array;
  /** Integrated loudness in LUFS, or null when it is silent throughout. */
  loudness: number | null;
  silences: [number, number][];
  /** The shares of its seconds in which something has the pitch of a voice, 0 to 1: of all of them, and of the half minute that has most of it. */
  voiced: number;
  voicedMost: number;
  /** Power as an ear weighs it, both ears together, for every `TICK`. */
  energy: number[];
}

/** One second-order filter, twice in a row for each ear: the weighting of ITU-R BS.1770 at 48 kHz. */
export const SHELF = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585] as const;
export const HIGH_PASS = [1, -2, 1, -1.99004745483398, 0.99007225036621] as const;
/** Butterworth high-pass at 200 Hz. Mains hum, wind and traffic sit below it, and every voice has plenty above it. */
const VOICE = [0.98165826, -1.96331652, 0.98165826, -1.96298, 0.96365304] as const;

export async function measureSound(path: string, signal?: AbortSignal): Promise<Sound> {
  const peaks: number[] = [];
  const energy: number[] = [];
  /** The same for the range of voices only. */
  const voice: number[] = [];
  let [peak, sum, spoken, filled, frames] = [0, 0, 0, 0, 0];
  const finder = new VoiceFinder();
  const state = [new Float64Array(4), new Float64Array(4)];
  const s = new Float64Array(4);
  const finish = () => {
    peaks.push(peakToByte(peak / 32_768));
    energy.push(sum / PEAKS_BUCKET);
    voice.push(spoken / PEAKS_BUCKET);
    [peak, sum, spoken, filled] = [0, 0, 0, 0];
  };
  const [b0, b1, b2, a1, a2] = SHELF;
  const [c0, c1, c2, d1, d2] = HIGH_PASS;
  const [v0, v1, v2, w1, w2] = VOICE;
  for await (const chunk of samples(path, signal)) {
    finder.hear(chunk);
    for (let i = 0; i < chunk.length; i += 2) {
      for (let ear = 0; ear < 2; ear++) {
        const raw = chunk[i + ear]!;
        const size = raw < 0 ? -raw : raw;
        if (size > peak) peak = size;
        const z = state[ear]!;
        const x = raw / 32_768;
        const y = b0 * x + z[0]!;
        z[0] = b1 * x - a1 * y + z[1]!;
        z[1] = b2 * x - a2 * y;
        const w = c0 * y + z[2]!;
        z[2] = c1 * y - d1 * w + z[3]!;
        z[3] = c2 * y - d2 * w;
        sum += w * w;
      }
      const middle = (chunk[i]! + chunk[i + 1]!) / 65_536;
      const once = v0 * middle + s[0]!;
      s[0] = v1 * middle - w1 * once + s[1]!;
      s[1] = v2 * middle - w2 * once;
      const twice = v0 * once + s[2]!;
      s[2] = v1 * once - w1 * twice + s[3]!;
      s[3] = v2 * once - w2 * twice;
      spoken += twice * twice;
      if (++filled === PEAKS_BUCKET) finish();
    }
    frames += chunk.length / 2;
  }
  if (filled) finish();
  const { all: voiced, most: voicedMost } = finder.shares();
  return {
    duration: frames / SAMPLE_RATE,
    peaks: encodePeaks({ sampleRate: SAMPLE_RATE, bucket: PEAKS_BUCKET, data: Uint8Array.from(peaks) }),
    loudness: integrated(energy),
    silences: quietParts(voice),
    voiced,
    voicedMost,
    energy,
  };
}

/** Seconds, a hundredth. */
export const TICK = PEAKS_BUCKET / SAMPLE_RATE;
const toLufs = (power: number): number => -0.691 + 10 * Math.log10(power);

/** Gated loudness: 400 ms blocks every 100 ms, leaving out silence and then everything 10 LU below the average. */
function integrated(energy: number[]): number | null {
  const tenth: number[] = [];
  for (let i = 0; i + 10 <= energy.length; i += 10) tenth.push(energy.slice(i, i + 10).reduce((a, b) => a + b, 0) / 10);
  const blocks = tenth.length >= 4 ? tenth.slice(3).map((_, i) => (tenth[i]! + tenth[i + 1]! + tenth[i + 2]! + tenth[i + 3]!) / 4) : energy.length ? [energy.reduce((a, b) => a + b, 0) / energy.length] : [];
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const audible = blocks.filter((p) => p > 0 && toLufs(p) > -70);
  if (!audible.length) return null;
  const gate = toLufs(mean(audible)) - 10;
  return Math.round(toLufs(mean(audible.filter((p) => toLufs(p) > gate))) * 10) / 10;
}

/** Shorter gaps are part of normal speech. */
const MIN_QUIET = 0.2;
/** Clicks and lip noises of up to 50 ms do not end a quiet stretch, as long as it is quiet on both sides. The smoothing makes them 40 ms longer. */
const BLIP = 0.09;

/**
 * What counts as quiet depends on the recording: a street has a louder background than a studio. The line is drawn a
 * third of the way up from the background to the voice, both read from the recording itself.
 */
export function quietParts(energy: number[]): [number, number][] {
  if (!energy.length) return [];
  const level = energy.map((_, i) => {
    // 50 ms around each point, so that single swings of a deep voice do not look like gaps.
    const near = energy.slice(Math.max(0, i - 2), i + 3);
    return Math.max(FLOOR_DB, 10 * Math.log10(near.reduce((a, b) => a + b, 0) / near.length + 1e-12));
  });
  const sorted = [...level].sort((a, b) => a - b);
  const share = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
  const voice = share(0.95);
  if (voice <= -70) return [[0, round(energy.length * TICK)]];
  const background = Math.max(share(0.05), voice - 60);
  // Music or a steady noise: no pauses to be found.
  if (voice - background < 12) return [];
  const line = background + Math.max(6, (voice - background) * 0.35);

  const runs: { quiet: boolean; from: number; to: number }[] = [];
  level.forEach((db, i) => {
    const last = runs.at(-1);
    // A little louder is needed to end a quiet stretch than to stay in it.
    const quiet = db < line + (last?.quiet ? 2 : 0);
    if (last?.quiet === quiet) last.to = i + 1;
    else runs.push({ quiet, from: i, to: i + 1 });
  });
  const long = (run: { from: number; to: number } | undefined) => run === undefined || (run.to - run.from) * TICK >= MIN_QUIET;
  const parts: [number, number][] = [];
  runs.forEach((run, i) => {
    if (!run.quiet || !long(run)) return;
    const [previous, before] = [runs[i - 1], runs[i - 2]];
    const last = parts.at(-1);
    if (last && previous && (previous.to - previous.from) * TICK <= BLIP && before && long(before)) last[1] = round(run.to * TICK);
    else parts.push([round(run.from * TICK), round(run.to * TICK)]);
  });
  return parts;
}

const round = (seconds: number): number => Math.round(seconds * 1000) / 1000;
