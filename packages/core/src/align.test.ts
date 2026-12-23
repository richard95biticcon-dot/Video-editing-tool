import { describe, expect, it } from 'vitest';
import { lateness, matchRecordings, type Recording } from './align';
import { seeded } from './commands/testing';
import { peakToByte } from './peaks';

const RATE = 16_000;

/** Something like talk: noise in syllables of different length and loudness, with pauses. */
function talk(seconds: number, seed: number): Float32Array {
  const random = seeded(seed);
  const out = new Float32Array(seconds * RATE);
  for (let at = 0; at < out.length; ) {
    const [length, loud] = [Math.round((0.08 + random() * 0.25) * RATE), random() < 0.2 ? 0 : 0.1 + random() * 0.4];
    let low = 0;
    for (let i = 0; i < length && at + i < out.length; i++) {
      low += 0.5 * (random() * 2 - 1 - low);
      out[at + i] = low * loud * Math.sin((Math.PI * i) / length);
    }
    at += length;
  }
  return out;
}

/** What another device recorded of it: from another moment on, quieter, with an echo, noise and a clock of its own. */
function heard(sound: Float32Array, from: number, seconds: number, { level = 0.2, noise = 0.02, pace = 1, seed = 5 } = {}): Float32Array {
  const random = seeded(seed);
  const at = (position: number) => {
    const i = Math.floor(position);
    return (sound[i] ?? 0) + ((sound[i + 1] ?? 0) - (sound[i] ?? 0)) * (position - i);
  };
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
    const position = from * RATE + i * pace;
    return level * (at(position) + 0.5 * at(position - 0.02 * RATE) + noise * (random() * 2 - 1) * 2);
  });
}

function recording(sound: Float32Array): Recording {
  const bucket = RATE / 100;
  const data = Uint8Array.from({ length: Math.ceil(sound.length / bucket) }, (_, i) => peakToByte(sound.subarray(i * bucket, (i + 1) * bucket).reduce((m, x) => Math.max(m, Math.abs(x)), 0)));
  return { peaks: { sampleRate: RATE, bucket, data }, rate: RATE, read: async (from, seconds) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => sound[Math.round(from * RATE) + i] ?? 0) };
}

const event = talk(150, 1);

describe('matchRecordings', () => {
  it('finds a recording that began later, to a tenth of a millisecond', async () => {
    const match = await matchRecordings(recording(event), recording(heard(event, 31.2345, 60)));
    expect(match!.offset).toBeCloseTo(31.2345, 4);
    expect(match!.places).toBeGreaterThanOrEqual(2);
  });

  it('finds one that began earlier and ends earlier', async () => {
    const match = await matchRecordings(recording(heard(event, 40, 100)), recording(heard(event, 12.5, 70, { seed: 8, noise: 0.1 })));
    expect(match!.offset).toBeCloseTo(-27.5, 4);
  });

  it('notices a clock that runs faster', async () => {
    const match = await matchRecordings(recording(event), recording(heard(event, 5, 140, { pace: 1.0001 })));
    expect((match!.pace - 1) * 1e6).toBeCloseTo(100, 0);
    expect(match!.offset).toBeCloseTo(5, 3);
  });

  it('is content with a few seconds', async () => {
    const match = await matchRecordings(recording(event), recording(heard(event, 80.1, 5)));
    expect(match!.offset).toBeCloseTo(80.1, 3);
  });

  it('says nothing about recordings of something else, or without any sound', async () => {
    expect(await matchRecordings(recording(event), recording(talk(60, 2)))).toBeNull();
    expect(await matchRecordings(recording(event), recording(new Float32Array(60 * RATE)))).toBeNull();
    expect(await matchRecordings(recording(event), recording(heard(event, 40, 60, { noise: 4 })))).toBeNull();
  });
});

describe('lateness', () => {
  /** Another voice: a tone in place of the noise, as loud from moment to moment, on a level of its own. */
  const voiced = (sound: Float32Array, pitch: number): Float32Array => {
    let level = 0;
    return sound.map((v, i) => (level = Math.max(Math.abs(v), level * 0.995)) * 0.4 * Math.sin((2 * Math.PI * pitch * i) / RATE));
  };
  /** Silence before it, or a beginning that is missing. */
  const shifted = (sound: Float32Array, seconds: number): Float32Array => {
    const by = Math.round(seconds * RATE);
    return Float32Array.from({ length: sound.length + by }, (_, i) => sound[i - by] ?? 0);
  };
  const speech = event.slice(0, 20 * RATE);

  it.each([0.12, 0.026, -0.045, 0.5])('finds a result that comes %f seconds late, also in another voice', (seconds) => {
    for (const made of [speech, voiced(speech, 240), heard(speech, 0, 20, { noise: 0.05 })]) expect(Math.abs(lateness(speech, shifted(made, seconds), RATE) - seconds)).toBeLessThan(0.0051);
  });

  it('leaves alone what is in step, or off by less than anybody notices', () => {
    for (const seconds of [0, 0.004, -0.005]) expect(lateness(speech, shifted(voiced(speech, 110), seconds), RATE)).toBe(0);
  });

  it('says nothing about a sound that has nothing to compare', () => {
    const tone = Float32Array.from({ length: 20 * RATE }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 300 * i) / RATE));
    for (const [a, b] of [[speech, talk(20, 9)], [speech, new Float32Array(20 * RATE)], [tone, shifted(tone, 0.1)], [new Float32Array(0), speech]] as const) expect(lateness(a, b, RATE)).toBe(0);
  });
});
