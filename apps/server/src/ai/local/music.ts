/**
 * Music beds made in code: drums, bass, chords and a small melody over a real arrangement, so they fit under a voice, have
 * any length and tempo, and end on a last chord instead of being cut off. Beat times are exact, because the beats are
 * where the notes were put.
 */
import { Filter, Room, Saw, TAU, add, between, breather, db, fall, mono, random, rise, samples, sides, stereo, type Random, type Track } from './synth';
import { RATE, WavWriter } from './wav';

// ---------------------------------------------------------------------------------------------------------------------
// Instruments. Each returns one note or one hit.

const hz = (note: number): number => 440 * 2 ** ((note - 69) / 12);
const noise = (rng: Random): number => rng() * 2 - 1;

function kick(punch: number): Track {
  let phase = 0;
  return mono(samples(0.42), (_, t) => {
    phase += (TAU * (47 + 120 * punch * fall(t, 0.028))) / RATE;
    return Math.tanh(1.4 * rise(t, 0.0012) * rise(0.42 - t, 0.05) * Math.sin(phase) * fall(t, 0.13)) * 0.95;
  });
}

function snare(rng: Random, { hiss = 1, body = 1, time = 0.09 } = {}): Track {
  const air = new Filter(2300, 0.7);
  return mono(samples(time * 5), (_, t) => rise(t, 0.0008) * (hiss * air.run(noise(rng)).high * fall(t, time) * 0.5 + body * Math.sin(TAU * (178 + 60 * fall(t, 0.012)) * t) * fall(t, time * 0.7) * 0.55));
}

/** Several hands, a few milliseconds apart. */
function clap(rng: Random): Track {
  const out = stereo(samples(0.4));
  for (const [delay, gain, pan] of [[0, 0.6, -0.3], [0.009, 0.7, 0.35], [0.019, 1, 0]] as const) {
    const air = new Filter(1350, 1.3);
    add(out, mono(samples(0.36), (_, t) => rise(t, 0.0006) * air.run(noise(rng)).band * fall(t, delay === 0.019 ? 0.07 : 0.012) * 1.5), samples(delay), gain, pan);
  }
  return out;
}

const hat = (rng: Random, time: number): Track => {
  const air = new Filter(8200, 0.8);
  return mono(samples(time * 6), (_, t) => rise(t, 0.0006) * air.run(noise(rng)).high * fall(t, time) * 0.5);
};

const shaker = (rng: Random): Track => {
  const air = new Filter(6200, 1.2);
  return mono(samples(0.13), (_, t) => rise(t, 0.022) * air.run(noise(rng)).band * fall(t, 0.032) * 1.1);
};

const crash = (rng: Random): Track => {
  const out = stereo(samples(2.6));
  for (const line of [out.left, out.right]) {
    const air = new Filter(5200, 0.6);
    for (let i = 0; i < line.length; i++) line[i] = rise(i / RATE, 0.002) * air.run(noise(rng)).high * fall(i / RATE, 0.55) * rise(2.6 - i / RATE, 0.4) * 0.34;
  }
  return out;
};

const tom = (note: number): Track => {
  let phase = 0;
  return mono(samples(0.7), (_, t) => {
    phase += (TAU * hz(note) * (1 + 0.5 * fall(t, 0.03))) / RATE;
    return rise(t, 0.001) * rise(0.7 - t, 0.1) * Math.sin(phase) * fall(t, 0.17) * 0.8;
  });
};

function bass(note: number, seconds: number, bright: number): Track {
  const filter = new Filter(200, 0.9);
  const saw = new Saw(0.5);
  const f = hz(note);
  return mono(samples(seconds + 0.06), (i, t) => {
    if (i % 16 === 0) filter.tune(90 + f * 1.5 + bright * 1300 * fall(t, 0.12));
    const tone = filter.run(saw.next(f)).low * 0.55 + Math.sin(TAU * f * t) * 0.6;
    return Math.tanh(tone * 1.3) * rise(t, 0.004) * rise(seconds + 0.06 - t, 0.05) * (0.55 + 0.45 * fall(t, 0.3)) * 0.8;
  });
}

/** Three slightly different saws per note, spread to the sides. */
function pad(notes: number[], seconds: number, bright: number, attack: number): Track {
  const length = samples(seconds + 0.5);
  const out = stereo(length);
  const tones = [new Filter(bright, 0.6), new Filter(bright, 0.6)] as const;
  const saws = notes.flatMap((note, n) => [-0.09, 0, 0.09].map((detune, d) => ({ f: hz(note + detune), wave: new Saw((n * 0.37 + d * 0.29) % 1), l: 1 - d * 0.35, r: 0.3 + d * 0.35 })));
  for (let i = 0; i < length; i++) {
    let left = 0;
    let right = 0;
    for (const { f, wave, l, r } of saws) {
      const s = wave.next(f);
      left += s * l;
      right += s * r;
    }
    const t = i / RATE;
    const swell = (rise(t, attack) * rise(seconds + 0.5 - t, 0.5)) / (notes.length * 1.7);
    out.left[i] = tones[0].run(left).low * swell;
    out.right[i] = tones[1].run(right).low * swell;
  }
  return out;
}

/** An electric piano: one tone gently shaken by another. */
const keys = (notes: number[], seconds: number, soft: number): Track => {
  const length = samples(seconds + 0.25);
  const out = stereo(length);
  notes.forEach((note, n) => {
    const f = hz(note);
    const voice = mono(length, (_, t) => {
      const shake = Math.sin(TAU * f * t) * (1.5 - soft) * fall(t, 0.35) + Math.sin(TAU * f * 14 * t) * 0.09 * (1 - soft) * fall(t, 0.05);
      return rise(t, 0.003) * rise(seconds + 0.25 - t, 0.22) * Math.sin(TAU * f * t + shake) * fall(t, 1.1) * 0.62;
    });
    add(out, voice, samples(n * 0.007), 1 / Math.sqrt(notes.length), (n / Math.max(1, notes.length - 1) - 0.5) * 0.7);
  });
  return out;
};

/** A plucked string: a burst of noise that goes round in a loop as long as one wave of the note. */
function string(note: number, rng: Random, seconds = 1.6): Track {
  const loop = RATE / hz(note) - 0.5;
  const size = Math.floor(loop);
  const part = loop - size;
  const line = new Float32Array(size + 1);
  const soft = new Filter(3200);
  for (let i = 0; i < line.length; i++) line[i] = soft.run(noise(rng)).low;
  // The loop keeps everything that is not a wave of its own length as a constant shift to one side.
  const middle = line.reduce((sum, x) => sum + x, 0) / line.length;
  for (let i = 0; i < line.length; i++) line[i]! -= middle;
  let at = 0;
  let last = 0;
  return mono(samples(seconds), (_, t) => {
    const next = (at + 1) % line.length;
    const now = line[at]! * (1 - part) + line[next]! * part;
    line[at] = (now * 0.5 + last * 0.5) * 0.9965;
    last = now;
    at = next;
    return now * rise(t, 0.001) * rise(seconds - t, 0.25) * 0.75;
  });
}

const bell = (note: number): Track => mono(samples(0.9), (_, t) => rise(t, 0.002) * rise(0.9 - t, 0.2) * (Math.sin(TAU * hz(note) * t) * fall(t, 0.2) + 0.3 * Math.sin(TAU * hz(note) * 3 * t) * fall(t, 0.06)) * 0.5);

// ---------------------------------------------------------------------------------------------------------------------
// Moods

const MAJOR = [0, 4, 7];
const MINOR = [0, 3, 7];
const MAJOR7 = [0, 4, 7, 11];
const MINOR7 = [0, 3, 7, 10];
const NINTH = [0, 4, 7, 14];
const SHARP = [0, 1, 7];

type Chord = [root: number, kind: number[]];
/** Sixteen steps of a bar: x is a hit, o a soft one, a dot is nothing. */
type Steps = string;

interface Mood {
  label: string;
  about: string;
  bpm: number;
  /** Midi note of the key. */
  key: number;
  chords: Chord[];
  /** How late every second step comes, as a share of a step. */
  swing: number;
  punch: number;
  drums: { kick: Steps; snare: Steps; clap?: Steps; hat: Steps; open?: Steps; shaker?: Steps };
  bass: { steps: Steps; bright: number; /** In steps. */ hold: number; gain: number };
  /** What carries the harmony, and how loud. */
  chordsBy: { voice: 'pad' | 'keys' | 'string'; steps: Steps; gain: number };
  pad: { bright: number; gain: number };
  melody: { voice: 'bell' | 'string' | 'keys'; steps: Steps; gain: number };
  /** How far chords and pad step back at every kick. */
  duck: number;
  /** Ends in a ringing chord of about this many seconds. */
  tail: number;
  /** Brings every mood to about -16 LUFS: a bed under a voice, with room for its peaks. */
  level: number;
}

const MOODS = {
  upbeat: {
    label: 'Upbeat', about: 'bright pop, for product reveals and lists', bpm: 118, key: 48, chords: [[0, MAJOR], [7, MAJOR], [9, MINOR], [5, MAJOR]], swing: 0, punch: 1,
    drums: { kick: 'x...x...x...x...', snare: '................', clap: '....x.......x...', hat: 'o.x.o.x.o.x.o.xo', open: '..............o.' },
    bass: { steps: 'x.x...x.x.x...x.', bright: 0.8, hold: 1.6, gain: 0.62 }, chordsBy: { voice: 'keys', steps: 'x..x..x...x..x..', gain: 0.5 }, pad: { bright: 1500, gain: 0.32 },
    melody: { voice: 'bell', steps: 'x..x..x.x..x..x.', gain: 0.26 }, duck: 0.45, tail: 1.8, level: 0.36,
  },
  chill: {
    label: 'Chill', about: 'laid-back lo-fi, for tutorials and routines', bpm: 82, key: 50, chords: [[2, MINOR7], [7, MAJOR7], [0, MAJOR7], [9, MINOR7]], swing: 0.3, punch: 0.6,
    drums: { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.oo' },
    bass: { steps: 'x......x..x.....', bright: 0.25, hold: 3, gain: 0.66 }, chordsBy: { voice: 'keys', steps: 'x.........o.....', gain: 0.72 }, pad: { bright: 800, gain: 0.2 },
    melody: { voice: 'keys', steps: '..x...x..x..x...', gain: 0.24 }, duck: 0.2, tail: 2.6, level: 0.5,
  },
  driving: {
    label: 'Driving', about: 'fast and punchy, for sport, tech and quick cuts', bpm: 126, key: 45, chords: [[0, MINOR], [8, MAJOR], [3, MAJOR], [10, MAJOR]], swing: 0, punch: 1.2,
    drums: { kick: 'x...x...x...x...', snare: '................', clap: '....x.......x...', hat: 'oooooooooooooooo', open: '..x...x...x...x.' },
    bass: { steps: '.xxx.xxx.xxx.xxx', bright: 1, hold: 0.9, gain: 0.6 }, chordsBy: { voice: 'pad', steps: 'x...............', gain: 0.5 }, pad: { bright: 1900, gain: 0.3 },
    melody: { voice: 'bell', steps: 'x.xx.xx.x.xx.xx.', gain: 0.2 }, duck: 0.65, tail: 1.8, level: 0.43,
  },
  warm: {
    label: 'Warm', about: 'acoustic and friendly, for stories and testimonials', bpm: 94, key: 48, chords: [[0, NINTH], [5, MAJOR7], [9, MINOR7], [7, MAJOR]], swing: 0.08, punch: 0.55,
    drums: { kick: 'x.......x.......', snare: '................', hat: '................', shaker: 'x.oox.oox.oox.oo' },
    bass: { steps: 'x.......x.....o.', bright: 0.1, hold: 6, gain: 0.6 }, chordsBy: { voice: 'string', steps: 'x.x.x.x.x.x.x.x.', gain: 0.62 }, pad: { bright: 900, gain: 0.34 },
    melody: { voice: 'string', steps: '....x..x....x...', gain: 0.3 }, duck: 0.12, tail: 2.8, level: 0.55,
  },
  tense: {
    label: 'Tense', about: 'dark pulse, for problems and countdowns', bpm: 100, key: 45, chords: [[0, MINOR], [0, SHARP], [8, MAJOR], [7, SHARP]], swing: 0, punch: 1.1,
    drums: { kick: 'x.......x..x....', snare: '................', hat: 'x.x.x.x.x.x.x.x.' },
    bass: { steps: 'xoxoxoxoxoxoxoxo', bright: 0.5, hold: 0.8, gain: 0.62 }, chordsBy: { voice: 'pad', steps: 'x...............', gain: 0.6 }, pad: { bright: 700, gain: 0.44 },
    melody: { voice: 'bell', steps: 'x.....x.........', gain: 0.22 }, duck: 0.3, tail: 2.6, level: 0.47,
  },
} satisfies Record<string, Mood>;

export type MoodName = keyof typeof MOODS;
export const moods = Object.entries(MOODS).map(([value, { label, about, bpm }]) => ({ value: value as MoodName, label, about, bpm }));

const WORDS: Record<MoodName, RegExp> = {
  chill: /\b(chill|lo-?fi|calm|relax\w*|slow|soft|laid|mellow|night|sleep|spa|easy)\b/i,
  driving: /\b(driv\w+|energetic|sport\w*|workout|gym|fast|power\w*|techno|house|edm|intense|hype|electronic)\b/i,
  warm: /\b(warm|acoustic|guitar|folk|friendly|emotional|heart\w*|family|story|gentle|piano|hopeful|inspir\w+)\b/i,
  tense: /\b(tense|tension|dark|suspense\w*|countdown|problem|scary|dramatic|horror|thriller|urgent)\b/i,
  upbeat: /\b(upbeat|happy|pop|fun|bright|summer|cheerful|playful|positive|dance)\b/i,
};

/** The mood somebody describes, by the first word that fits one. */
export function moodFor(description: string): MoodName | null {
  const found = (Object.entries(WORDS) as [MoodName, RegExp][]).map(([name, words]) => ({ name, at: description.search(words) })).filter(({ at }) => at >= 0);
  return found.sort((a, b) => a.at - b.at)[0]?.name ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Arrangement

const MIN_TAIL = 1;
/** How far the tempo may move so that the last bar ends where the last chord should come. */
const STRETCH = 0.07;

/** Tempo and number of bars before the last chord. */
export function plan(mood: MoodName, seconds: number, bpm = 0): { bpm: number; bars: number } {
  const { bpm: natural, tail } = MOODS[mood];
  if (!bpm) {
    const bars = Math.max(1, Math.round(((seconds - tail) * natural) / 240));
    const fitted = (240 * bars) / (seconds - tail);
    if (Math.abs(fitted / natural - 1) <= STRETCH) return { bpm: fitted, bars };
  }
  const tempo = bpm || natural;
  return { bpm: tempo, bars: Math.max(1, Math.floor(((seconds - MIN_TAIL) * tempo) / 240 + 1e-6)) };
}

interface Layers {
  drums: number;
  bass: boolean;
  chords: boolean;
  melody: boolean;
  crash: boolean;
  fill: boolean;
}

/** Starts with less, opens up, drops back once before the end, and finishes with everything. */
function layers(bar: number, bars: number): Layers {
  const intro = bars >= 24 ? 4 : bars >= 10 ? 2 : bars >= 5 ? 1 : 0;
  const rest = bars >= 16 ? Math.round(bars * 0.62) : -1;
  const restBars = bars >= 40 ? 4 : 2;
  const resting = bar >= rest && bar < rest + restBars && rest > 0;
  const starts = (bar === intro && intro > 0) || (rest > 0 && bar === rest + restBars);
  const last = bar === bars - 1;
  const phrase = Math.floor((bar - intro) / 8);
  return {
    drums: bar < intro ? 0.35 : resting ? 0.25 : 1,
    bass: bar >= intro && !(resting && bar < rest + restBars - 1),
    chords: true,
    melody: !resting && bar >= intro && (bars < 8 || bar >= bars * 0.6 || phrase % 2 === 1),
    crash: starts,
    fill: (last && bars > 2) || bar === rest + restBars - 1 || (bar >= intro && (bar - intro) % 8 === 7),
  };
}

type Bus = 'dry' | 'soft' | 'room';

interface Hit {
  /** Made when it is needed, one at a time, so that other work can happen in between. */
  track(): Track;
  /** Seconds from the start of the music. */
  at: number;
  gain: number;
  pan?: number;
  bus: Bus;
  /** Chords and bass make room for this one. */
  kick?: boolean;
}

/** Puts every note close to the middle of the range, so that chords move by small steps instead of jumping. */
const voicing = (key: number, [root, kind]: Chord, low: number): number[] => kind.map((n) => low + ((((key + root + n - low) % 12) + 12) % 12)).sort((a, b) => a - b);

class Band {
  private readonly cache = new Map<string, Track>();
  private readonly rng: Random;
  private readonly key: number;
  readonly step: number;

  constructor(private readonly mood: Mood, readonly bpm: number, private readonly bars: number, seed: number) {
    this.rng = random(seed);
    this.key = mood.key + Math.floor(this.rng() * 5);
    this.step = 15 / bpm;
  }

  /** The same note sounds the same every time, so it is made once. */
  private once(name: string, make: () => Track): () => Track {
    return () => {
      const known = this.cache.get(name) ?? make();
      this.cache.set(name, known);
      return known;
    };
  }

  private time(bar: number, step: number): number {
    return (bar * 16 + step + (step % 2 ? this.mood.swing : 0)) * this.step;
  }

  private steps(bar: number, steps: Steps, play: (at: number, gain: number, step: number) => void): void {
    [...steps].forEach((mark, step) => {
      if (mark !== '.') play(this.time(bar, step), (mark === 'x' ? 1 : 0.5) * between(this.rng, 0.92, 1.04), step);
    });
  }

  bar(bar: number): Hit[] {
    const { mood, rng, step } = this;
    const { drums, bass: line, chordsBy, melody, pad: bed } = mood;
    const on = layers(bar, this.bars);
    const chord = mood.chords[bar % mood.chords.length]!;
    const root = 33 + ((((this.key + chord[0] - 33) % 12) + 12) % 12);
    const notes = voicing(this.key, chord, 55);
    const out: Hit[] = [];
    const hit = (track: () => Track, at: number, gain: number, bus: Bus = 'dry', pan = 0) => void out.push({ track, at, gain, bus, pan });

    const quiet = on.drums < 1;
    const kicks = quiet ? drums.kick.replace(/(?<=.)x/g, '.') : drums.kick;
    if (on.drums > 0.3 || bar === 0) this.steps(bar, kicks, (at, gain) => void out.push({ track: this.once('kick', () => kick(mood.punch)), at, gain: gain * 0.78, bus: 'dry', kick: true }));
    if (!quiet) {
      this.steps(bar, drums.snare, (at, gain) => hit(this.once('snare', () => snare(rng, { hiss: 0.8 })), at, gain * 0.5, 'room'));
      this.steps(bar, drums.clap ?? '', (at, gain) => hit(this.once('clap', () => clap(rng)), at, gain * 0.46, 'room'));
      this.steps(bar, drums.open ?? '', (at, gain) => hit(this.once('open', () => hat(rng, 0.09)), at, gain * 0.24, 'dry', -0.2));
    }
    this.steps(bar, drums.hat, (at, gain) => hit(this.once('hat', () => hat(rng, 0.022)), at, gain * 0.3 * (quiet ? 0.6 : 1), 'dry', 0.25));
    this.steps(bar, drums.shaker ?? '', (at, gain) => hit(this.once('shaker', () => shaker(rng)), at, gain * 0.3 * (quiet ? 0.7 : 1), 'dry', 0.3));
    if (on.crash) hit(this.once('crash', () => crash(rng)), this.time(bar, 0), 0.5, 'dry');
    if (on.fill) [10, 12, 13, 14, 15].forEach((s, i) => hit(this.once(`tom${i >> 1}`, () => tom(50 - (i >> 1) * 4)), this.time(bar, s), 0.26 + i * 0.045, 'room', 0.4 - i * 0.2));

    if (on.bass) this.steps(bar, line.steps, (at, gain, s) => {
      // A little movement at the end of the bar leads into the next chord.
      const note = s >= 14 && line.hold < 4 ? root + 7 : root;
      hit(this.once(`bass${note}`, () => bass(note, line.hold * step, line.bright)), at, gain * line.gain, 'soft');
    });
    if (on.chords) {
      hit(this.once(`bed${notes}`, () => pad(notes, 16 * step, bed.bright, 0.12)), this.time(bar, 0), bed.gain, 'room');
      if (chordsBy.voice === 'string') this.steps(bar, chordsBy.steps, (at, gain, s) => {
        const picked = [root + 12, ...notes, notes[1]! + 12, notes[0]! + 12];
        const note = picked[[0, 2, 3, 4, 1, 3, 2, 4][(s >> 1) % 8]! % picked.length]!;
        hit(this.once(`string${note}`, () => string(note, rng)), at, gain * chordsBy.gain, 'room', ((s >> 1) % 2 ? 1 : -1) * 0.35);
      });
      else if (chordsBy.voice === 'keys') this.steps(bar, chordsBy.steps, (at, gain, s) => {
        const next = [...chordsBy.steps].findIndex((mark, i) => i > s && mark !== '.');
        const hold = ((next < 0 ? 16 : next) - s) * step;
        hit(this.once(`keys${notes},${hold.toFixed(3)}`, () => keys(notes, hold, mood.swing > 0.1 ? 0.8 : 0.35)), at, gain * chordsBy.gain, 'room');
      });
    }
    if (on.melody) this.steps(bar, melody.steps, (at, gain, s) => {
      const high = notes.map((n) => n + 12);
      const note = high[(s * 3 + bar) % high.length]! + (melody.voice === 'bell' ? 12 : 0);
      const track = this.once(`${melody.voice}!${note}`, () => (melody.voice === 'bell' ? bell(note) : melody.voice === 'string' ? string(note, rng) : keys([note], step * 3, 0.9)));
      hit(track, at, gain * melody.gain, 'room', ((s % 5) - 2) * 0.2);
    });
    return out;
  }

  /** The last chord, on the first beat after the last bar. */
  end(seconds: number): Hit[] {
    const { mood, rng } = this;
    const home = mood.chords.reduce((best, chord) => (chord[0] === 0 && best[0] !== 0 ? chord : best), mood.chords[0]!);
    const notes = voicing(this.key, home, 55);
    const at = this.time(this.bars, 0);
    const hold = seconds - at;
    const root = 33 + ((((this.key + home[0] - 33) % 12) + 12) % 12);
    return [
      { track: () => kick(mood.punch), at, gain: 0.8, bus: 'dry', kick: true },
      { track: () => crash(rng), at, gain: mood.drums.shaker ? 0.2 : 0.42, bus: 'dry' },
      { track: () => bass(root, Math.min(hold, 1.6), mood.bass.bright * 0.5), at, gain: mood.bass.gain, bus: 'dry' },
      { track: () => pad(notes, hold, mood.pad.bright, 0.02), at, gain: mood.pad.gain * 1.3, bus: 'room' },
      ...(mood.chordsBy.voice === 'string' ? notes.map((n, i) => ({ track: () => string(n, rng, Math.max(1, hold)), at: at + i * 0.03, gain: 0.6, bus: 'room' as const })) : [{ track: () => keys(notes, hold, 0.5), at, gain: 0.7, bus: 'room' as const }]),
    ];
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Mixing

const CEILING = db(-1.5);
const KNEE = 0.55;
/** Lets everything below the knee through untouched and bends the rest, so that no peak passes the ceiling. */
const limit = (x: number): number => {
  const size = Math.abs(x);
  return size <= KNEE ? x : Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh((size - KNEE) / (CEILING - KNEE)));
};

/** Longest note plus some room, in seconds. Notes reach over the end of the bar in which they start. */
const REACH = 6;

export interface MusicOptions {
  mood: MoodName;
  seconds: number;
  /** 0 takes one that suits the mood and lets the music end exactly in time. */
  bpm?: number;
  seed?: number;
  signal?: AbortSignal;
  progress?(done: number): void;
}

/** Writes the music to a wav file and says where its beats are. */
export async function makeMusic(path: string, { mood: name, seconds, bpm: wanted = 0, seed = 1, signal, progress }: MusicOptions): Promise<{ bpm: number; beats: number[] }> {
  const mood: Mood = MOODS[name];
  const { bpm, bars } = plan(name, seconds, wanted);
  const band = new Band(mood, bpm, bars, seed);
  const total = samples(seconds);
  const starts = Array.from({ length: bars + 1 }, (_, bar) => Math.round(bar * 16 * band.step * RATE));
  const capacity = Math.max(starts[1]!, total - starts.at(-1)!) + samples(REACH);
  const bus: Record<Bus, Track> = { dry: stereo(capacity), soft: stereo(capacity), room: stereo(capacity) };
  const room = new Room(0.45, 0.45);
  const rumble = [new Filter(28), new Filter(28)] as const;
  const rest = breather();
  const fade = samples(Math.min(1.4, seconds - bars * 16 * band.step));
  const writer = await WavWriter.create(path);
  let sinceKick = RATE;
  try {
    for (let bar = 0; bar <= bars; bar++) {
      const from = starts[bar]!;
      const length = (starts[bar + 1] ?? total) - from;
      const kicks = new Set<number>();
      for (const { track, at, gain, pan, bus: to, kick: ducks } of bar < bars ? band.bar(bar) : band.end(seconds)) {
        const offset = Math.round(at * RATE) - from;
        add(bus[to], track(), offset, gain, pan);
        if (ducks) kicks.add(offset);
        await rest();
      }
      const wet = { left: bus.room.left.slice(0, length), right: bus.room.right.slice(0, length) };
      room.run(wet);
      const left = new Float32Array(length);
      const right = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        sinceKick = kicks.has(i) ? 0 : sinceKick + 1;
        const back = 1 - mood.duck * fall(sinceKick / RATE, 0.11) * rise(sinceKick / RATE, 0.006);
        const down = rise(total - 1 - from - i, fade) * mood.level;
        left[i] = limit(down * rumble[0].run(bus.dry.left[i]! + back * (bus.soft.left[i]! + bus.room.left[i]! + wet.left[i]! * 1.1)).high);
        right[i] = limit(down * rumble[1].run(bus.dry.right[i]! + back * (bus.soft.right[i]! + bus.room.right[i]! + wet.right[i]! * 1.1)).high);
      }
      await writer.write(left, right);
      for (const { left: l, right: r } of Object.values(bus)) for (const line of [l, r]) line.copyWithin(0, length).fill(0, capacity - length);
      signal?.throwIfAborted();
      progress?.((bar + 1) / (bars + 1));
      await rest();
    }
  } finally {
    await writer.close();
  }
  return { bpm: Number(bpm.toFixed(3)), beats: Array.from({ length: bars * 4 + 1 }, (_, i) => Number(((i * 60) / bpm).toFixed(4))) };
}
