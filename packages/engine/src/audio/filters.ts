/** Tone, repair and dynamics of a clip's sound: rumble, hum and sharp S sounds, a three-band EQ and a compressor for voices. */
import type { ClipAudio } from '@cutroom/core';
import { RATE, stereo, type Stereo } from './sound';

export const fromDb = (db: number): number => 10 ** (db / 20);

type Coefficients = [b0: number, b1: number, b2: number, a1: number, a2: number];

/** Both sides of a sound, and of the one that is treated along with it, with the place of each in the memory of a filter. */
const sidesOf = ({ left, right }: Stereo, along?: Stereo): (readonly [Float32Array, number])[] => (along ? [[left, 0], [right, 2], [along.left, 4], [along.right, 6]] : [[left, 0], [right, 2]]);

/*
 * Every filter can treat a second sound `along` with the first: exactly as it treats the first one, whatever the second one is like. That is how a part
 * of a group is evened out by all of the group, so that its parts still add up to it.
 */

/** A second-order filter for both channels (transposed direct form II). */
export class Biquad {
  private readonly state = new Float64Array(8);

  constructor(private readonly c: Coefficients) {}

  reset(): void {
    this.state.fill(0);
  }

  run(sound: Stereo, count: number, along?: Stereo): void {
    const [b0, b1, b2, a1, a2] = this.c;
    for (const [side, at] of sidesOf(sound, along)) {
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

/** Hum is a tone with a row of others above it, at two, three, four times its pitch. */
const OVERTONES = 8;
/** Pitch divided by the width of what is taken out: 2 Hz at 100 Hz, which a voice hardly misses. */
const NARROW = 40;

/** Takes one steady tone out. `rest` is how much of it stays. */
function slot(hz: number, rest: number): Biquad {
  const { cos, sin } = angle(hz);
  const alpha = sin / (2 * NARROW);
  return new Biquad(normalized(1 + alpha * rest, -2 * cos, 1 - alpha * rest, 1 + alpha, -2 * cos, 1 - alpha));
}

/** How far a level is over a threshold, bending in over 6 dB instead of starting to count all at once. */
const bent = (over: number): number => (over <= -3 ? 0 : over >= 3 ? over : (over + 3) ** 2 / 12);

/** Where the sharp part of an S begins. Hardly anything of a vowel is up there. */
const SHARP = 4800;
/** Samples between two looks at how sharp it is. */
const PACE = 8;

/** Softens S sounds: turns the top of a voice down for as long as it sticks out. In between nothing changes at all. */
class DeEsser {
  private readonly ear = highpass(SHARP);
  private readonly pitch = Math.tan((Math.PI * SHARP) / RATE);
  private readonly state = new Float64Array(8);
  private readonly threshold: number;
  private readonly most: number;
  private readonly attack = 1 - Math.exp(-1 / (0.001 * RATE));
  private readonly release = 1 - Math.exp(-1 / (0.025 * RATE));
  private heard = stereo(0);
  private envelope = 0;

  /** `loudness` is that of the recording. An ordinary S comes 5 to 12 dB below it, a sharp one reaches it. */
  constructor(amount: number, loudness: number) {
    this.threshold = loudness - 8 - 10 * amount;
    this.most = 16 * amount;
  }

  reset(): void {
    this.ear.reset();
    this.state.fill(0);
    this.envelope = 0;
  }

  run(sound: Stereo, count: number, along?: Stereo): void {
    const { state, attack, release, threshold, most, pitch } = this;
    const sides = sidesOf(sound, along);
    if (this.heard.left.length < count) this.heard = stereo(count);
    const { heard } = this;
    heard.left.set(sound.left.subarray(0, count));
    heard.right.set(sound.right.subarray(0, count));
    this.ear.run(heard, count);
    let { envelope } = this;
    for (let at = 0; at < count; at += PACE) {
      const end = Math.min(count, at + PACE);
      for (let i = at; i < end; i++) {
        const level = Math.max(Math.abs(heard.left[i]!), Math.abs(heard.right[i]!));
        envelope += (level - envelope) * (level > envelope ? attack : release);
      }
      const cut = Math.min(most, 0.75 * bent(envelope > 1e-6 ? 20 * Math.log10(envelope) - threshold : -100));
      // A shelf that may move without clicking (a state variable filter). Level at the top is a squared.
      const a = 10 ** (-cut / 40);
      const g = pitch * Math.sqrt(a);
      const a1 = 1 / (1 + g * (g + Math.SQRT2));
      const a2 = g * a1;
      const a3 = g * a2;
      const [m0, m1, m2] = [a * a, Math.SQRT2 * (1 - a) * a, 1 - a * a];
      for (const [side, s] of sides) {
        let one = state[s]!;
        let two = state[s + 1]!;
        for (let i = at; i < end; i++) {
          const x = side[i]!;
          const v3 = x - two;
          const v1 = a1 * one + a2 * v3;
          const v2 = two + a2 * one + a3 * v3;
          one = 2 * v1 - one;
          two = 2 * v2 - two;
          side[i] = m0 * x + m1 * v1 + m2 * v2;
        }
        state[s] = Math.abs(one) < 1e-18 ? 0 : one;
        state[s + 1] = Math.abs(two) < 1e-18 ? 0 : two;
      }
    }
    this.envelope = envelope;
  }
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

  run({ left, right }: Stereo, count: number, along?: Stereo): void {
    const { threshold, slope, makeup, attack, release } = this;
    let { envelope } = this;
    for (let i = 0; i < count; i++) {
      const level = Math.max(Math.abs(left[i]!), Math.abs(right[i]!));
      envelope += (level - envelope) * (level > envelope ? attack : release);
      const over = bent(envelope > 1e-6 ? 20 * Math.log10(envelope) - threshold : -100);
      const gain = makeup * (over ? 10 ** ((-over * slope) / 20) : 1);
      left[i]! *= gain;
      right[i]! *= gain;
      if (!along) continue;
      along.left[i]! *= gain;
      along.right[i]! *= gain;
    }
    this.envelope = envelope;
  }
}

type Tone = Pick<ClipAudio, 'highpass' | 'deHum' | 'humHz' | 'deEss' | 'eqLow' | 'eqMid' | 'eqHigh' | 'compress'>;

/** The filters that the settings of a clip or of a sound group ask for, in order. Empty when it plays as it is. The echo of a room is taken out before them (room.ts). */
export function toneChain(audio: Tone, loudness = -20): (Biquad | DeEsser | Compressor)[] {
  const { deHum = 0, humHz = 50, deEss = 0 } = audio;
  return [
    ...(audio.highpass > 0 ? [highpass(audio.highpass)] : []),
    ...(deHum > 0 ? Array.from({ length: OVERTONES }, (_, i) => slot(humHz * (i + 1), fromDb(-40 * deHum))) : []),
    ...(deEss > 0 ? [new DeEsser(deEss, loudness)] : []),
    ...(audio.eqLow ? [shelf(120, audio.eqLow, 'low')] : []),
    ...(audio.eqMid ? [bell(1800, audio.eqMid)] : []),
    ...(audio.eqHigh ? [shelf(7000, audio.eqHigh, 'high')] : []),
    ...(audio.compress > 0 ? [new Compressor(Math.min(1, audio.compress), loudness)] : []),
  ];
}
