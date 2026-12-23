/** More sounds made in code: what is lit, poured, shaken and struck, what a machine does, and four more places. */
import { bell, ears, knock, noise, roundOf, type Sound } from './strikes';
import { Filter, Room, Saw, TAU, add, between, fall, mono, rise, samples, stereo, type Track } from './synth';

/** How much of the room is heard beside the sound itself. */
function inRoom(out: Track, size: number, soft: number, share: number): Track {
  const wet: Track = { left: out.left.slice(), right: out.right.slice() };
  new Room(size, soft).run(wet);
  add(out, wet, 0, share);
  return out;
}

/** Wood that splits: mostly tiny snaps, and seldom a loud one. `each` is how many there are in a second. */
function snaps(out: Track, { seconds, length, tone, rng }: Sound, each: number, gain: number, from = 0): void {
  for (let n = Math.round(seconds * each); n > 0; n--) {
    const force = rng() ** 5;
    const snap = knock(rng, between(rng, 1400, 7500) * tone * (1 - 0.5 * force), between(rng, 0.0008, 0.0025) + 0.004 * force, { q: 2.5, thump: 0.5 * force, thumpHz: between(rng, 160, 420), seconds: 0.05 });
    add(out, snap, Math.floor(between(rng, from, 1) * length), gain * (0.05 + force), between(rng, -0.7, 0.7));
  }
}

/** The head scrapes along the box, flares up and goes on burning. */
export function match(sound: Sound): Track {
  const { length, seconds, tone, rng } = sound;
  const out = stereo(length);
  const scrape = Math.min(0.2, seconds * 0.14);
  const [strip, grain] = [new Filter(3400 * tone, 0.7), new Filter(260, 0.9)];
  add(out, mono(samples(scrape), (_, t) => strip.run(noise(rng)).band * Math.min(1, 6 * Math.abs(grain.run(noise(rng)).band)) * rise(t, 0.015) * rise(scrape - t, 0.02)), 0, 0.8, -0.1);
  const lit = samples(scrape * 0.75);
  const [flare, body] = [new Filter(1500, 0.6), new Filter(170)];
  add(out, mono(Math.max(1, length - lit), (i, t) => {
    if (i % 32 === 0) flare.tune(tone * (1200 + 4200 * rise(t, 0.05) * fall(t, seconds * 0.16)));
    const x = noise(rng);
    return rise(t, 0.045) * (fall(t, seconds * 0.13) + 0.07) * (flare.run(x).band * 1.3 + body.run(x).low * 2.2 * fall(t, 0.2));
  }), lit);
  snaps(out, sound, 9, 0.25, 0.3);
  return out;
}

/** A glass being filled: hundreds of small bubbles, and a tone that rises as the room above the water gets smaller. */
export function pour({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  for (let n = Math.round(seconds * 95); n > 0; n--) {
    const t = rng() * seconds * 0.93;
    const hz = between(rng, 380, 1500) * (0.8 + (0.9 * t) / seconds) * tone ** 0.5;
    const time = between(rng, 9, 20) / hz;
    let phase = 0;
    add(out, mono(samples(time * 6), (_, u) => {
      phase += (TAU * hz * (1 + (0.15 * u) / time)) / 48_000;
      return Math.sin(phase) * rise(u, 0.001) * fall(u, time);
    }), samples(t), 0.1 + 0.5 * rng() ** 3, between(rng, -0.35, 0.35));
  }
  const [glass, splash] = [new Filter(420, 5), new Filter(2400 * tone, 0.7)];
  add(out, mono(length, (i, t) => {
    if (i % 64 === 0) glass.tune((420 + 900 * (t / seconds) ** 1.6) * tone ** 0.3);
    const x = noise(rng);
    return rise(t, 0.08) * rise(seconds * 0.95 - t, 0.12) * (glass.run(x).band * 0.9 + splash.run(x).band * 0.12);
  }), 0, 0.5);
  return out;
}

const SMALL: [number, number, number][] = [[1, 1, 1], [1.47, 0.7, 0.7], [2.09, 0.4, 0.5]];
/** A strap of small bells, shaken in time: a strong shake and a weak one. */
export function sleighBells({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const strap = Array.from({ length: 14 }, () => ({ bell: bell(samples(0.35), between(rng, 3600, 6800) * tone ** 0.4, between(rng, 0.05, 0.09), SMALL), pan: between(rng, -0.5, 0.5) }));
  for (let shake = 0; shake === 0 || shake * 0.21 < seconds - 0.25; shake++) {
    for (let n = 0; n < 20; n++) {
      const one = strap[Math.floor(rng() * strap.length)]!;
      add(out, one.bell, samples(shake * 0.21 + 0.05 * rng() ** 1.5), (shake % 2 ? 0.5 : 1) * between(rng, 0.2, 1), one.pan);
    }
  }
  return inRoom(out, 0.35, 0.3, 0.35);
}

const CHIME: [number, number, number][] = [[1, 1, 1], [2.76, 0.35, 0.5], [5.4, 0.12, 0.25]];
const FIVE_NOTES = [0, 2, 4, 7, 9];
/** Small chimes that run upwards and hang in the air. */
export function sparkle({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const count = 16;
  for (let i = 0; i < count; i++) {
    const p = i / (count - 1);
    // Every third one steps back, so that it glitters instead of climbing a ladder.
    const step = Math.max(0, Math.round(p * 14) - (i % 3 === 2 ? 2 : 0));
    const hz = 1046.5 * tone ** 0.3 * 2 ** (Math.floor(step / 5) + FIVE_NOTES[step % 5]! / 12);
    add(out, bell(samples(seconds * 0.6), hz, seconds * between(rng, 0.09, 0.14), CHIME), Math.round(length * 0.5 * p ** 0.85), 0.75 - 0.35 * p, between(rng, -0.7, 0.7));
  }
  return inRoom(out, 0.8, 0.15, 0.6);
}

/** Two sticks on a snare drum, louder and louder, and then the stroke everybody has waited for. */
export function drumRoll({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const stroke = (ring: number) => {
    const [wires, skin] = [new Filter(2100 * tone, 0.5), new Filter(330, 1.2)];
    return mono(samples(0.12 * ring), (_, t) => {
      const x = noise(rng);
      // The wires are turned around, because between the two the filters would take each other's sound away.
      return rise(t, 0.0006) * (skin.run(x).band * fall(t, 0.03) - wires.run(x).high * fall(t, 0.026 * ring) * 0.75 + 0.4 * Math.sin(TAU * (175 + 60 * fall(t, 0.012)) * t) * fall(t, 0.03 * ring));
    });
  };
  const last = seconds * 0.7;
  for (let t = 0, n = 0; t < last - 0.03; t += between(rng, 0.04, 0.048), n++) {
    add(out, stroke(1), samples(t), (0.16 + 0.5 * (t / last) ** 1.7) * between(rng, 0.85, 1.1), n % 2 ? 0.15 : -0.15);
  }
  add(out, stroke(3), samples(last), 1.3);
  let phase = 0;
  add(out, mono(samples(0.4), (_, t) => {
    phase += (TAU * (48 + 90 * fall(t, 0.03))) / 48_000;
    return Math.sin(phase) * rise(t, 0.001) * fall(t, 0.11);
  }), samples(last), 1.1);
  const cymbal = new Filter(5200 * tone, 0.6);
  add(out, mono(Math.max(1, length - samples(last)), (_, t) => cymbal.run(noise(rng)).high * rise(t, 0.001) * fall(t, seconds * 0.1)), samples(last), 0.4);
  return inRoom(out, 0.5, 0.5, 0.35);
}

/** Forty people in a hall. They begin almost together and stop one by one. */
export function applause({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  for (let person = 0; person < 40; person++) {
    const hands = { hz: between(rng, 850, 2300) * tone, time: between(rng, 0.004, 0.009), pan: between(rng, -0.9, 0.9), gain: 0.15 + 0.85 * rng() ** 2, pace: between(rng, 0.19, 0.3) };
    const until = seconds * between(rng, 0.7, 0.98);
    for (let t = seconds * 0.12 * rng(); t < until; t += hands.pace * between(rng, 0.88, 1.12)) {
      add(out, knock(rng, hands.hz * between(rng, 0.92, 1.08), hands.time, { q: 1.1, seconds: 0.05 }), samples(t), hands.gain * between(rng, 0.7, 1), hands.pan);
    }
  }
  return inRoom(out, 0.7, 0.5, 0.8);
}

/** Every second one sounds lower. */
export function clock({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  for (let n = 0; n === 0 || n * 0.5 < seconds - 0.06; n++) {
    const low = n % 2 === 1;
    add(out, knock(rng, (low ? 1900 : 2700) * tone, 0.0025, { thump: 0.5, thumpHz: low ? 620 : 880, seconds: 0.06 }), samples(n * 0.5));
    add(out, knock(rng, 5200 * tone, 0.0012), samples(n * 0.5 + 0.018), 0.35);
  }
  return inRoom(out, 0.1, 0.6, 0.5);
}

/** The first beat is the deeper and longer one. Loud enough at its edges to be heard on a phone. */
export function heartbeat({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const beat = (hz: number, time: number) => {
    const skin = new Filter(240 * tone);
    let phase = 0;
    return mono(samples(0.35), (_, t) => {
      phase += (TAU * hz * (1 + 0.9 * fall(t, 0.018))) / 48_000;
      return Math.tanh(2.4 * (Math.sin(phase) * fall(t, time) + skin.run(noise(rng)).low * fall(t, 0.02) * 1.5)) * rise(t, 0.003);
    });
  };
  for (let t = 0; t === 0 || t < seconds - 0.4; t += 0.82) {
    add(out, beat(52, 0.075), samples(t));
    add(out, beat(66, 0.05), samples(t + 0.27), 0.7);
  }
  return out;
}

/** From, to (as parts of the length), and how fast the hand is in the middle of it. */
const HAND: [from: number, to: number, speed: number][] = [[0, 0.2, 3.4], [0.2, 0.52, -4.6], [0.56, 0.72, 3.8], [0.72, 1, -2.4]];
/** A record that is pushed on, pulled back and stopped. The needle reads what is on it at the speed of the hand. */
export function scratch({ length, tone, rng }: Sound): Track {
  const groove = new Float32Array(48_000);
  const [crisp, saws] = [new Filter(1700 * tone, 0.7), [new Saw(0), new Saw(0.4)] as const];
  for (let i = 0; i < groove.length; i++) groove[i] = crisp.run(noise(rng) * 0.8 + saws[0].next(155) + saws[1].next(233)).band;
  let at = 0;
  return mono(length, (i) => {
    const p = i / length;
    const move = HAND.find(([from, to]) => p >= from && p < to);
    const speed = move ? move[2] * Math.sin((Math.PI * (p - move[0])) / (move[1] - move[0])) : 0;
    at = (at + speed + groove.length) % groove.length;
    const [whole, rest] = [Math.floor(at), at % 1];
    return (groove[whole]! * (1 - rest) + groove[(whole + 1) % groove.length]! * rest) * Math.min(1, Math.abs(speed) / 1.5);
  });
}

/** A file that is broken: held samples, tones that got stuck, and holes. */
export function glitch({ length, tone, rng }: Sound): Track {
  const out = stereo(length);
  for (let from = 0; from < length; ) {
    const size = Math.min(samples(between(rng, 0.012, 0.06)), length - from);
    const kind = rng();
    const [hold, half, round] = [samples(1 / (between(rng, 900, 7000) * tone)), samples(0.5 / (between(rng, 120, 1800) * tone)), samples(between(rng, 0.003, 0.011))];
    const stuck = Array.from({ length: round }, () => noise(rng));
    let held = 0;
    const part = mono(size, (i) => {
      if (i % hold === 0) held = noise(rng);
      const edge = Math.min(1, i / 20, (size - 1 - i) / 20);
      return edge * (kind < 0.18 && from ? 0 : kind < 0.55 ? held : kind < 0.8 ? (Math.floor(i / half) % 2 ? 0.6 : -0.6) : stuck[i % round]! * 0.8);
    });
    add(out, part, from, between(rng, 0.5, 1), between(rng, -0.5, 0.5));
    from += size;
  }
  return out;
}

/** A deep tone that falls away under everything. */
export function bassDrop({ length, seconds, tone }: Sound): Track {
  let phase = 0;
  return mono(length, (_, t) => {
    const left = Math.max(0, 1 - t / seconds);
    phase += (TAU * (30 + 95 * left ** 2.4)) / 48_000;
    return Math.tanh((1.2 + tone) * Math.sin(phase)) * rise(t, 0.008) * left ** 0.8;
  });
}

export const beep = ({ length, seconds, tone }: Sound): Track => mono(length, (_, t) => Math.sin(TAU * 1000 * tone ** 0.4 * t) * rise(t, 0.004) * rise(seconds - t, Math.min(0.012, seconds / 4)));

// ---------------------------------------------------------------------------------------------------------------------
// Places. They begin again when they are over, so their end stands where their beginning did.

/** Something between 0 and 2, around 1, that never stands still: how strongly a flame licks or fat boils. */
function flicker(hz: number): (x: number) => number {
  const slow = new Filter(hz);
  // Of noise, a filter this low leaves so little that it has to be brought back.
  const gain = 1 / (0.46 * Math.sqrt((Math.PI * hz) / 48_000));
  return (x) => Math.min(2.2, Math.abs(slow.run(x).low) * gain);
}

/** Low flames that flutter, a little hiss, and wood that snaps. */
export function fire(sound: Sound): Track {
  const { tone, rng } = sound;
  const out = ears(sound);
  for (const line of [out.left, out.right]) {
    const [flames, body, hiss] = [new Filter(130), new Filter(520 * tone, 0.7), new Filter(2600, 0.6)];
    const [lick, breath] = [flicker(9), flicker(2.5)];
    for (const [i, x] of line.entries()) {
      const [quick, slow] = [lick(noise(rng)), breath(noise(rng))];
      line[i] = flames.run(x).low * (0.5 + quick) * 0.9 + body.run(x).band * (0.3 + quick) * 0.24 - hiss.run(x).high * (0.4 + 0.6 * slow) * 0.045 * tone;
    }
  }
  snaps(out, sound, 26, 1);
  return out;
}

/** Water that jumps out of hot fat: a hiss that never stands still, with spits in it. */
export function fryingPan(sound: Sound): Track {
  const { seconds, length, tone, rng } = sound;
  const out = ears(sound);
  for (const line of [out.left, out.right]) {
    const [hiss, body, boil] = [new Filter(4200 * tone, 0.6), new Filter(1300 * tone, 0.8), flicker(24)];
    for (const [i, x] of line.entries()) {
      const force = boil(noise(rng));
      line[i] = hiss.run(x).high * (0.05 + 0.06 * force) + body.run(x).band * 0.05 * force;
    }
  }
  for (let n = Math.round(seconds * 60); n > 0; n--) {
    add(out, knock(rng, between(rng, 1500, 6500) * tone, between(rng, 0.001, 0.004), { q: 2, seconds: 0.03 }), Math.floor(rng() * length), 0.03 + 0.35 * rng() ** 6, between(rng, -0.6, 0.6));
  }
  return out;
}

/** From, to (times the pitch of the bird), how long, and the pause after it. */
type Syllable = [from: number, to: number, seconds: number, pause: number];
const twice = (part: Syllable[], times = 2): Syllable[] => Array.from({ length: times }, () => part).flat();
const BIRDS: { hz: number; pan: number; gain: number; every: number; song: Syllable[] }[] = [
  { hz: 3400, pan: -0.6, gain: 0.5, every: 3.1, song: [...twice([[1, 1.28, 0.07, 0.05], [1.28, 0.9, 0.1, 0.07]]), [1.1, 1.08, 0.16, 0]] },
  { hz: 4300, pan: 0.5, gain: 0.32, every: 4.3, song: twice([[1.25, 1, 0.045, 0.035]], 8) },
  { hz: 2900, pan: 0.1, gain: 0.6, every: 5.2, song: [[1.2, 1.17, 0.26, 0.09], [1, 0.98, 0.34, 0]] },
  { hz: 5100, pan: -0.2, gain: 0.2, every: 2.3, song: twice([[0.9, 1.4, 0.05, 0.03], [1.4, 1.05, 0.06, 0.1]]) },
];
/** Four birds, each with a song of its own, some nearer and some farther away. */
export function birds(sound: Sound): Track {
  const { seconds, length, tone, rng } = sound;
  const out = stereo(length);
  for (const { hz, pan, gain, every, song } of BIRDS) {
    const lasts = song.reduce((sum, [, , time, pause]) => sum + time + pause, 0);
    for (let t = between(rng, 0.1, 0.5) * Math.min(every, Math.max(0, seconds - lasts)); t === 0 || t + lasts < seconds; t += every * between(rng, 0.7, 1.4)) {
      const loud = gain * between(rng, 0.5, 1);
      let at = t;
      for (const [from, to, time, pause] of song) {
        let phase = 0;
        add(out, mono(samples(time), (_, u) => {
          phase += (TAU * hz * tone ** 0.3 * (from + (to - from) * (u / time))) / 48_000;
          return Math.sin((Math.PI * u) / time) ** 0.7 * (Math.sin(phase) + 0.08 * Math.sin(2 * phase));
        }), samples(at), loud, pan);
        at += time + pause;
      }
    }
  }
  inRoom(out, 0.75, 0.35, 0.45);
  const air = ears(sound);
  for (const line of [air.left, air.right]) {
    const leaves = new Filter(700 * tone, 0.6);
    for (const [i, x] of line.entries()) line[i] = leaves.run(x).low;
  }
  add(out, air, 0, 0.05);
  return out;
}

/** One close by, more of them far away, and the air of a warm night. */
export function crickets(sound: Sound): Track {
  const { seconds, length, tone, rng } = sound;
  const out = ears(sound);
  for (const line of [out.left, out.right]) {
    const night = new Filter(260 * tone);
    for (const [i, x] of line.entries()) line[i] = night.run(x).low * 0.08;
  }
  for (const { hz, times, pulses, gain, pan } of [
    { hz: 4450, times: 1.9, pulses: 3, gain: 0.5, pan: 0.35 }, { hz: 4700, times: 2.6, pulses: 4, gain: 0.13, pan: -0.7 },
    { hz: 4180, times: 1.4, pulses: 3, gain: 0.1, pan: 0.8 }, { hz: 5050, times: 3.3, pulses: 2, gain: 0.07, pan: -0.25 },
  ]) {
    const chirps = Math.max(1, Math.round(roundOf(seconds) * times));
    const period = roundOf(seconds) / chirps;
    const pulse = mono(samples(0.019), (_, u) => Math.sin(TAU * hz * tone ** 0.3 * u) * Math.sin((Math.PI * u) / 0.019) ** 0.8);
    const first = rng() * period * 0.5;
    for (let n = 0; first + n * period < seconds; n++) {
      const loud = gain * between(rng, 0.8, 1);
      for (let k = 0; k < pulses; k++) add(out, pulse, Math.min(length, samples(first + n * period + k * 0.034)), loud * (0.7 + (0.3 * k) / pulses), pan);
    }
  }
  return out;
}
