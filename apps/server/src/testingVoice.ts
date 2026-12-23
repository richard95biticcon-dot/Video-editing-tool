/** Made-up speech for tests, whose faults are known: sentences of a deep voice with S sounds in them, and a pause for breath after each. */
import { SAMPLE_RATE } from './sound';

export interface VoiceOptions {
  seconds?: number;
  /** Decibels that every second sentence is quieter by. */
  swing?: number;
  /** Decibels by which S sounds are louder than usual. */
  sharp?: number;
  /** Seconds until the room is quiet again, 60 dB down, and how loud it is next to the voice, dB. */
  room?: { ring: number; level: number };
  /** White noise, steps and wind, and mains current with the three tones above it, each 6 dB below the last: RMS in dB of full scale. */
  hiss?: number;
  rumble?: number;
  hum?: { hz: number; level: number };
  /** Nobody ever pauses for breath. */
  breathless?: boolean;
}

const TAU = 2 * Math.PI;
const db = (level: number): number => 10 ** (level / 20);
/** Middle and strength of what makes a vowel: "a", "e" and "o". */
const VOWELS = [[[730, 1], [1090, 0.6], [2440, 0.2]], [[530, 1], [1840, 0.5], [2480, 0.3]], [[570, 1], [840, 0.8], [2410, 0.1]]] as const;
const [SENTENCE, BREATH, SYLLABLE] = [2.1, 0.6, 0.21];

let seed = 11;
const noise = (): number => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647) * 2 - 1;
/** What was said before, because it takes a second to work out. */
const said = new Map<string, Float32Array>();

function say(seconds: number, swing: number, sharp: number, breathless: boolean): Float32Array {
  const cycle = SENTENCE + (breathless ? 0 : BREATH);
  let [phase, soft] = [0, 0];
  return Float32Array.from({ length: Math.round(seconds * SAMPLE_RATE) }, (_, i) => {
    const t = i / SAMPLE_RATE;
    const [sentence, into] = [Math.floor(t / cycle), t % cycle];
    const pitch = 112 + 14 * Math.sin(TAU * 0.6 * t) + 6 * Math.sin(TAU * 2.3 * t);
    phase += pitch / SAMPLE_RATE;
    soft += (noise() - soft) * 0.2;
    if (into >= SENTENCE) return 0;
    const [syllable, at] = [Math.floor(into / SYLLABLE), (into % SYLLABLE) / SYLLABLE];
    const level = 0.1 * db(sentence % 2 ? -swing : 0);
    // Every fourth syllable is an S. The others swell and die away within a few hundredths of a second.
    const swell = Math.min(1, at * 8, Math.max(0, (0.86 - at) * 9));
    if (syllable % 4 === 3) return level * swell * db(sharp) * 0.9 * soft * Math.sin(TAU * 6500 * t);
    const vowel = VOWELS[(syllable + sentence) % VOWELS.length]!;
    let sum = 0;
    for (let n = 1; n <= 24; n++) sum += vowel.reduce((all, [hz, strength]) => all + strength / (1 + ((n * pitch - hz) / 90) ** 2), 0.02) * Math.sin(TAU * n * phase);
    return level * swell * sum;
  });
}

export function speech({ seconds = 8.2, swing = 0, sharp = 0, room, hiss, rumble, hum, breathless = false }: VoiceOptions = {}): { left: Float32Array; right: Float32Array } {
  const key = [seconds, swing, sharp, breathless].join();
  const dry = said.get(key) ?? say(seconds, swing, sharp, breathless);
  said.set(key, dry);
  const wet = room ? echo(dry, room.ring, room.level) : dry;
  const more = (level: number | undefined, wave: (t: number) => number) => (level === undefined ? null : { gain: db(level), wave });
  const faults = [
    more(hiss, () => noise() * Math.sqrt(3)),
    more(rumble, (t) => Math.sqrt(2 / 3) * (Math.sin(TAU * 23 * t) + Math.sin(TAU * 31 * t) + Math.sin(TAU * 43 * t))),
    more(hum?.level, (t) => Math.SQRT2 * [1, 0.5, 0.25, 0.125].reduce((sum, gain, n) => sum + gain * Math.sin(TAU * hum!.hz * (n + 1) * t), 0)),
  ].filter((fault) => fault !== null);
  const left = wet.map((x, i) => faults.reduce((sum, { gain, wave }) => sum + gain * wave(i / SAMPLE_RATE), x));
  return { left, right: left.slice() };
}

/** Echoes that feed themselves, each at a distance of its own. */
function echo(dry: Float32Array, ring: number, level: number): Float32Array {
  const out = dry.slice();
  const distances = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0613];
  for (const seconds of distances) {
    const back = Math.round(seconds * SAMPLE_RATE);
    const keep = 10 ** ((-3 * seconds) / ring);
    const line = new Float32Array(dry.length);
    // As loud as asked for, all of them together.
    const gain = db(level) * Math.sqrt((1 - keep * keep) / distances.length);
    for (let i = back; i < dry.length; i++) {
      line[i] = dry[i - back]! + keep * line[i - back]!;
      out[i]! += gain * line[i]!;
    }
  }
  return out;
}
