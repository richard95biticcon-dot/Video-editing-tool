/** Reading the header of a WAV file, and writing whole ones. */

export interface WavLayout {
  channels: number;
  sampleRate: number;
  /** Byte at which the samples begin. */
  start: number;
  /** Samples per channel. */
  length: number;
}

const text = (view: DataView, at: number): string => String.fromCharCode(...Array.from({ length: 4 }, (_, i) => view.getUint8(at + i)));

/** Finds the samples from the first bytes of a 16-bit file. Null when it is anything else. */
export function readWavHeader(head: Uint8Array, fileSize: number): WavLayout | null {
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (head.length < 44 || !['RIFF', 'RF64'].includes(text(view, 0)) || text(view, 8) !== 'WAVE') return null;
  let format: { channels: number; sampleRate: number } | null = null;
  for (let at = 12; at + 8 <= head.length; ) {
    const id = text(view, at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ' && body + 16 <= head.length) {
      const kind = view.getUint16(body, true);
      if ((kind !== 1 && kind !== 0xfffe) || view.getUint16(body + 14, true) !== 16) return null;
      format = { channels: view.getUint16(body + 2, true), sampleRate: view.getUint32(body + 4, true) };
    }
    if (id === 'data') {
      if (!format?.channels) return null;
      // Programs that write to a pipe or past 4 GB leave a size that is too small or meaningless; the file itself knows.
      const bytes = size === 0 || size === 0xffffffff ? fileSize - body : Math.min(size, fileSize - body);
      return { ...format, start: body, length: Math.floor(bytes / (2 * format.channels)) };
    }
    at = body + size + (size % 2);
  }
  return null;
}

/** A complete WAV file. */
export function encodeWav(buffer: AudioBuffer, bits: 16 | 24 = 16): Uint8Array<ArrayBuffer> {
  const { numberOfChannels: channels, length, sampleRate } = buffer;
  const width = bits / 8;
  const size = length * channels * width;
  if (size > 0xffffffff - 44) throw new Error('This sound is too long for a WAV file, which can hold 4 GB. Export a shorter range.');
  const out = new Uint8Array(44 + size);
  const view = new DataView(out.buffer);
  const label = (at: number, id: string) => [...id].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  label(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  label(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * width, true);
  view.setUint16(32, channels * width, true);
  view.setUint16(34, bits, true);
  label(36, 'data');
  view.setUint32(40, size, true);
  const peak = 2 ** (bits - 1);
  for (let c = 0; c < channels; c++) {
    const samples = buffer.getChannelData(c);
    for (let i = 0, at = 44 + c * width; i < length; i++, at += channels * width) {
      const x = samples[i]! * peak;
      // At 16 bits, noise of one step hides the distortion that rounding adds to quiet sound. Digital silence stays silent.
      const v = Math.max(-peak, Math.min(peak - 1, Math.round(bits === 16 && x !== 0 ? x + Math.random() - Math.random() : x)));
      out[at] = v;
      out[at + 1] = v >> 8;
      if (bits === 24) out[at + 2] = v >> 16;
    }
  }
  return out;
}
