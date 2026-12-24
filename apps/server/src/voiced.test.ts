import { describe, expect, it } from 'vitest';
import { VoiceFinder } from './voiced';

const RATE = 48_000;
type Sound = (t: number, i: number) => number;

/** The same noise on every run. */
function noise(seed = 1): () => number {
  let x = seed;
  return () => {
    x = (x * 48_271) % 2_147_483_647;
    return (x / 2_147_483_647) * 2 - 1;
  };
}

/** Three syllables a second, each with a pitch that falls, and with what rings above it. `hz` is where they begin. */
function voice(hz: number, says: (t: number) => boolean = () => true): Sound {
  let phase = 0;
  return (t) => {
    const at = (t * 3) % 1;
    phase += (hz * 2 ** (-(at * 3) / 12)) / RATE;
    const swell = at < 0.7 && says(t) ? Math.sin((Math.PI * at) / 0.7) : 0;
    let sum = 0;
    for (let k = 1; swell && k * hz < 3500; k++) sum += Math.sin(2 * Math.PI * k * phase) / k ** 1.2;
    return 0.2 * swell * sum;
  };
}
const hiss = (level: number, seed = 1): Sound => {
  const next = noise(seed);
  return () => level * next();
};
/** Deep and slow, as wind and traffic are. */
const rumble = (level: number): Sound => {
  const next = noise(5);
  let low = 0;
  return () => (low = 0.995 * low + 0.1 * level * next());
};
const both = (...sounds: Sound[]): Sound => (t, i) => sounds.reduce((sum, s) => sum + s(t, i), 0);

/** Heard in pieces of any length, as it comes out of a file. */
function shares(sound: Sound, seconds = 10, piece = 30_000): { all: number; most: number } {
  const all = Int16Array.from({ length: seconds * RATE * 2 }, () => 0);
  for (let i = 0; i < seconds * RATE; i++) all[2 * i] = all[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, sound(i / RATE, i))) * 32_767);
  const finder = new VoiceFinder();
  for (let at = 0; at < all.length; at += piece) finder.hear(all.subarray(at, at + piece));
  return finder.shares();
}
const share = (...heard: Parameters<typeof shares>): number => shares(...heard).all;

describe('how much of a recording sounds like a voice', () => {
  it('nearly all of it while somebody speaks, with a deep voice or a high one', () => {
    for (const hz of [85, 120, 220, 330]) expect(share(voice(hz)), `${hz} Hz`).toBeGreaterThan(0.85);
    expect(share(voice(180), 10, 1234)).toBe(share(voice(180)));
  });

  it('also when it is quiet, or something else is heard with it', () => {
    const softly: Sound = (() => {
      const loud = voice(200);
      return (t, i) => 0.02 * loud(t, i);
    })();
    expect(share(softly)).toBeGreaterThan(0.85);
    expect(share(both(voice(200), hiss(0.05)))).toBeGreaterThan(0.8);
    expect(share(both(voice(200), rumble(0.1)))).toBeGreaterThan(0.8);
  });

  it('as much as the seconds in which somebody speaks', () => {
    expect(share(voice(200, (t) => t < 3), 12)).toBeCloseTo(0.25, 1);
  });

  it('and one sentence in a long recording is found as well as in a short one', () => {
    const { all, most } = shares(both(voice(200, (t) => t >= 40 && t < 42.5), hiss(0.01)), 70);
    expect(all).toBeLessThan(0.05);
    expect(most).toBeCloseTo(0.1, 2);
    const short = shares(voice(200, (t) => t < 3), 12);
    expect(short.most).toBe(short.all);
  });

  it('nothing of wind, rain, a hum, a chord, birds and knocking', () => {
    const tone = (hz: number): Sound => (t) => 0.2 * Math.sin(2 * Math.PI * hz * t);
    const chirp: Sound = (t) => (t % 0.5 < 0.1 ? 0.3 * Math.sin(2 * Math.PI * (3000 * t + 400 * Math.sin(40 * t))) : 0);
    const knock: Sound = (t) => 0.8 * Math.exp(-60 * (t % 0.7)) * Math.sin(2 * Math.PI * 180 * (t % 0.7));
    const chord = both(tone(220), tone(277.18), tone(329.63), hiss(0.005));
    for (const [name, sound] of Object.entries({ rain: hiss(0.2), wind: rumble(1), hum: both(tone(50), tone(150), tone(250)), chord, chirp, knock, nothing: () => 0 })) expect(share(sound), name).toBeLessThan(0.02);
  });

  it('nothing of what is too short to be heard', () => {
    expect(share(voice(200), 0.02)).toBe(0);
    expect(new VoiceFinder().shares()).toEqual({ all: 0, most: 0 });
  });
});
