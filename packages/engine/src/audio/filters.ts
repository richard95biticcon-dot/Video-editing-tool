/** Tone and dynamics of a clip's sound: rumble filter, three-band EQ and a compressor for voices. */
import type { ClipAudio } from '@cutroom/core';
import { RATE, type Stereo } from './sound';

export const fromDb = (db: number): number => 10 ** (db / 20);

type Coefficients = [b0: number, b1: number, b2: number, a1: number, a2: number];

/** A second-order filter for both channels (transposed direct form II). */
export class Biquad {
  private readonly state = new Float64Array(4);

  constructor(private readonly c: Coefficients) {}

  reset(): void {
    this.state.fill(0);
  }

  run({ left, right }: Stereo, count: number): void {
    const [b0, b1, b2, a1, a2] = this.c;
    for (const [side, at] of [[left, 0], [right, 2]] as const) {
      let z1 = this.state[at]!;
      let z2 = this.state[at + 1]!;
      for (let i = 0; i < count; i++) {
        const x = side[i]!;
        const y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b2 * x - a2 * y;
        side[i] = y;
      }
      // Numbers fading towards zero become very slow to calculate with.
      this.state[at] = Math.abs(z1) < 1e-18 ? 0 : z1;
      this.state[at + 1] = Math.abs(z2) < 1e-18 ? 0 : z2;
    }
  }
}

const normalized = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Coefficients => [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];

const angle = (hz: number) => {
  const w = (2 * Math.PI * Math.min(hz, RATE * 0.45)) / RATE;
  return { cos: Math.cos(w), sin: Math.sin(w) };
};

function highpass(hz: number): Biquad {
  const { cos, sin } = angle(hz);
  const alpha = sin / Math.SQRT2;
  return new Biquad(normalized((1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha));
}

function shelf(hz: number, db: number, side: 'low' | 'high'): Biquad {
  const { cos, sin } = angle(hz);
  const a = 10 ** (db / 40);
  const root = 2 * Math.sqrt(a) * (sin / Math.SQRT2);
  // A high shelf is a low shelf mirrored in frequency.
  const c = side === 'low' ? cos : -cos;
  const s = side === 'low' ? 1 : -1;
  return new Biquad(
    normalized(a * (a + 1 - (a - 1) * c + root), s * 2 * a * (a - 1 - (a + 1) * c), a * (a + 1 - (a - 1) * c - root), a + 1 + (a - 1) * c + root, s * -2 * (a - 1 + (a + 1) * c), a + 1 + (a - 1) * c - root),
  );
}

function bell(hz: number, db: number): Biquad {
  const { cos, sin } = angle(hz);
  const a = 10 ** (db / 40);
  // Wide enough to change the character of a voice without ringing.
  const alpha = sin / (2 * 0.8);
  return new Biquad(normalized(1 + alpha * a, -2 * cos, 1 - alpha * a, 1 + alpha / a, -2 * cos, 1 - alpha / a));
}

/** Evens out a voice. The amount sets how far loud words are brought down and how much of that level is given back. */
class Compressor {
  private envelope = 0;
  private readonly threshold: number;
  private readonly slope: number;
  private readonly makeup: number;
  private readonly attack = 1 - Math.exp(-1 / (0.005 * RATE));
  private readonly release = 1 - Math.exp(-1 / (0.12 * RATE));

  /** `loudness` is the recording's own level, so a quiet recording is treated like a loud one. */
  constructor(amount: number, loudness: number) {
    this.threshold = loudness + 6 - 10 * amount;
    this.slope = 1 - 1 / (1 + 4 * amount);
    this.makeup = fromDb((loudness + 8 - this.threshold) * this.slope * 0.6);
  }

  reset(): void {
    this.envelope = 0;
  }

  run({ left, right }: Stereo, count: number): void {
    const { threshold, slope, makeup, attack, release } = this;
    let { envelope } = this;
    for (let i = 0; i < count; i++) {
      const level = Math.max(Math.abs(left[i]!), Math.abs(right[i]!));
      envelope += (level - envelope) * (level > envelope ? attack : release);
      const over = envelope > 1e-6 ? 20 * Math.log10(envelope) - threshold : -100;
      // Bends in over 6 dB instead of starting to work all at once.
      const bent = over <= -3 ? 0 : over >= 3 ? over : (over + 3) ** 2 / 12;
      const gain = makeup * (bent ? 10 ** ((-bent * slope) / 20) : 1);
      left[i]! *= gain;
      right[i]! *= gain;
    }
    this.envelope = envelope;
  }
}

/** The filters a clip's settings ask for, in order. Empty when it plays as recorded. */
export function toneChain(audio: ClipAudio, loudness = -20): (Biquad | Compressor)[] {
  return [
    ...(audio.highpass > 0 ? [highpass(audio.highpass)] : []),
    ...(audio.eqLow ? [shelf(120, audio.eqLow, 'low')] : []),
    ...(audio.eqMid ? [bell(1800, audio.eqMid)] : []),
    ...(audio.eqHigh ? [shelf(7000, audio.eqHigh, 'high')] : []),
    ...(audio.compress > 0 ? [new Compressor(Math.min(1, audio.compress), loudness)] : []),
  ];
}
