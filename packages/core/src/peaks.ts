/**
 * Waveform overview: one byte per bucket holding the loudest sample, on a scale that keeps quiet speech visible.
 * Layout: "PK1\0", uint32 sample rate, uint32 samples per bucket, uint32 bucket count, then the bytes. Little endian.
 */
export const PEAKS_BUCKET = 480; // 10 ms at 48 kHz

export interface Peaks {
  sampleRate: number;
  bucket: number;
  data: Uint8Array;
}

export const peakToByte = (amplitude: number): number => Math.min(255, Math.round(Math.sqrt(Math.min(1, Math.max(0, amplitude))) * 255));
export const byteToPeak = (byte: number): number => (byte / 255) ** 2;

export function encodePeaks(peaks: Peaks): Uint8Array {
  const out = new Uint8Array(16 + peaks.data.length);
  out.set([0x50, 0x4b, 0x31, 0]);
  const view = new DataView(out.buffer);
  view.setUint32(4, peaks.sampleRate, true);
  view.setUint32(8, peaks.bucket, true);
  view.setUint32(12, peaks.data.length, true);
  out.set(peaks.data, 16);
  return out;
}

export function decodePeaks(bytes: Uint8Array): Peaks {
  if (bytes.length < 16 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x31) throw new Error('Not a waveform file.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(12, true);
  return { sampleRate: view.getUint32(4, true), bucket: view.getUint32(8, true), data: bytes.subarray(16, 16 + count) };
}

/** Weights over about 50 ms, so that a single high sample does not count as loud. */
const NEARBY = [1, 2, 3, 2, 1];

/**
 * Seconds into a short sound at which it is loudest. Of moments that are about as loud the first one counts, and a sound that
 * begins with a bang is heard to happen there, even when what follows gets louder still.
 */
export function loudestMoment({ sampleRate, bucket, data }: Peaks): number {
  const level = Array.from(data, (_, i) => NEARBY.reduce((sum, weight, j) => sum + weight * byteToPeak(data[i + j - 2] ?? 0), 0));
  if (Math.max(byteToPeak(data[0] ?? 0), byteToPeak(data[1] ?? 0)) > 0.3 * byteToPeak(Math.max(0, ...data))) return 0;
  const enough = Math.max(0, ...level) * 0.9;
  const first = level.findIndex((l, i) => l >= enough && l >= (level[i + 1] ?? 0));
  return first <= 0 ? 0 : ((first + 0.5) * bucket) / sampleRate;
}
