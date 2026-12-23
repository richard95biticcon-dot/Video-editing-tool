/** Sound effects and backgrounds made in code: no key, no internet, no licence. Each one is built from filtered noise and falling tones. */
import { BRASS, WOOD, bell, ears, knock, noise, roundOf, type Sound } from './strikes';
import { Filter, Room, Saw, TAU, add, between, db, fall, mono, random, rise, samples, stereo, type Track } from './synth';
import { applause, bassDrop, beep, birds, clock, crickets, drumRoll, fire, fryingPan, glitch, heartbeat, match, pour, scratch, sleighBells, sparkle } from './things';

interface Recipe {
  label: string;
  /** Length when nobody asks for another one. */
  seconds: number;
  /** Words in a description that mean this sound. */
  words: RegExp;
  /** Ends at full strength, where the cut is, instead of fading. */
  sharp?: boolean;
  make(sound: Sound): Track;
}

function whoosh({ length, tone, rng }: Sound): Track {
  const out = stereo(length);
  const air = [new Filter(400, 1.1), new Filter(400, 1.1)] as const;
  const wind = [new Filter(180), new Filter(180)] as const;
  for (let i = 0; i < length; i++) {
    const p = i / length;
    // Comes nearer for a little longer than it goes away.
    const swell = Math.sin((Math.PI / 2) * (p < 0.58 ? p / 0.58 : (1 - p) / 0.42)) ** 2.4;
    if (i % 32 === 0) for (const filter of air) filter.tune(tone * (260 + 3600 * swell ** 1.5));
    const pan = (p - 0.5) * 1.1;
    out.left[i] = swell * (air[0].run(noise(rng)).band * (1 - pan) + wind[0].run(noise(rng)).low * 1.4);
    out.right[i] = swell * (air[1].run(noise(rng)).band * (1 + pan) + wind[1].run(noise(rng)).low * 1.4);
  }
  return out;
}

function pop({ length, seconds, tone }: Sound): Track {
  let phase = 0;
  return mono(length, (_, t) => {
    phase += (TAU * 400 * tone ** 0.6 * (1 + 1.7 * (1 - fall(t, 0.011)))) / 48_000;
    return rise(t, 0.0012) * fall(t, seconds / 6.5) * (Math.sin(phase) + 0.18 * Math.sin(2 * phase));
  });
}

/** Down, and up again a moment later however long the sound is. */
function click({ length, tone, rng }: Sound): Track {
  const out = stereo(length);
  add(out, knock(rng, 2900 * tone, 0.0022, { thump: 0.25, thumpHz: 420 }), 0);
  add(out, knock(rng, 3800 * tone, 0.0014, { thump: 0.1, thumpHz: 600 }), Math.min(samples(0.08), Math.round(length * 0.55)), 0.5);
  return out;
}

const ding = ({ length, seconds, tone }: Sound): Track => bell(length, 1318.5 * tone ** 0.5, seconds / 3.6, BRASS);

/** The lever, two bells and the coins. */
function cash({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const at = (share: number) => Math.round(length * share);
  add(out, knock(rng, 1500 * tone, 0.007, { thump: 0.8, thumpHz: 140 }), 0, 0.7);
  add(out, knock(rng, 2400 * tone, 0.006, { thump: 0.4, thumpHz: 230 }), at(0.07), 0.6);
  add(out, bell(length, 1975 * tone ** 0.5, seconds / 5, BRASS), at(0.12), 0.55, -0.15);
  add(out, bell(length, 2637 * tone ** 0.5, seconds / 4, BRASS), at(0.2), 0.6, 0.15);
  for (let i = 0; i < 9; i++) add(out, bell(samples(0.12), between(rng, 4200, 7800) * tone ** 0.3, 0.022, [[1, 1, 1], [1.53, 0.6, 0.7], [2.2, 0.3, 0.5]]), at(between(rng, 0.24, 0.62)), between(rng, 0.05, 0.16), between(rng, -0.6, 0.6));
  return out;
}

function riser({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const air = [new Filter(200, 1.6), new Filter(200, 1.6)] as const;
  const body = [new Filter(300), new Filter(300)] as const;
  const saws = [[new Saw(0), new Saw(0.3)], [new Saw(0.5), new Saw(0.8)]] as const;
  let flutter = 0;
  for (let i = 0; i < length; i++) {
    const p = i / length;
    if (i % 32 === 0) {
      for (const filter of air) filter.tune(tone * 220 * 40 ** p);
      for (const filter of body) filter.tune(tone * 200 * 22 ** p);
    }
    flutter += (TAU * (3 + 13 * p ** 2)) / 48_000;
    const swell = (0.04 + 0.96 * p ** 2.1) * (1 - 0.35 * p * (0.5 - 0.5 * Math.cos(flutter)));
    const hz = 98 * 4 ** p;
    out.left[i] = swell * (air[0].run(noise(rng)).band * 1.5 + 0.34 * body[0].run(saws[0][0].next(hz) + saws[0][1].next(hz * 1.007)).low);
    out.right[i] = swell * (air[1].run(noise(rng)).band * 1.5 + 0.34 * body[1].run(saws[1][0].next(hz * 0.995) + saws[1][1].next(hz * 1.004)).low);
  }
  // Stops where the cut is. A long fade would take the tension out of it.
  const last = Math.min(length, samples(Math.min(0.03, seconds / 10)));
  for (let i = 0; i < last; i++) {
    const down = rise(i / 48_000, last / 48_000);
    out.left[length - 1 - i]! *= down;
    out.right[length - 1 - i]! *= down;
  }
  return out;
}

function impact({ length, seconds, tone, rng }: Sound): Track {
  const dry = new Filter(850 * tone, 0.8);
  let phase = 0;
  const hit = mono(length, (_, t) => {
    phase += (TAU * (36 + 95 * fall(t, 0.045))) / 48_000;
    const boom = Math.sin(phase) * fall(t, seconds / 5) * 1.1;
    const crack = dry.run(noise(rng)).low * fall(t, 0.06) * 1.5 + noise(rng) * fall(t, 0.0025) * 0.5 * tone;
    return Math.tanh(1.7 * rise(t, 0.0008) * (boom + crack));
  });
  const out = stereo(length);
  add(out, hit, 0);
  new Room(0.75, 0.35).run(out);
  for (const line of [out.left, out.right]) for (let i = 0; i < length; i++) line[i] = line[i]! * 1.6 + hit.left[i]!;
  return out;
}

function shutter({ length, seconds, tone, rng }: Sound): Track {
  const out = stereo(length);
  const curtain = new Filter(2600 * tone, 0.9);
  const motor = new Filter(1100 * tone, 1.2);
  add(out, knock(rng, 3400 * tone, 0.0035, { thump: 0.35, thumpHz: 320 }), 0, 0.9);
  add(out, mono(samples(0.05), (_, t) => curtain.run(noise(rng)).band * rise(t, 0.012) * fall(t, 0.018)), samples(0.006), 0.8);
  const second = Math.round(length * 0.3);
  add(out, knock(rng, 2300 * tone, 0.005, { thump: 0.5, thumpHz: 240 }), second, 0.85);
  const wind = seconds * 0.55;
  add(out, mono(samples(wind), (_, t) => motor.run(noise(rng) * (0.6 + 0.4 * Math.sin(TAU * 95 * t))).band * rise(t, 0.02) * rise(wind - t, 0.05)), second + samples(0.02), 0.22);
  return out;
}

function typing({ length, tone, rng }: Sound): Track {
  const out = stereo(length);
  for (let t = 0; t < length / 48_000 - 0.06; ) {
    const space = rng() < 0.16;
    const pan = between(rng, -0.35, 0.35);
    const gain = between(rng, 0.65, 1) * (space ? 1.1 : 1);
    add(out, knock(rng, between(rng, 1900, 3100) * tone * (space ? 0.6 : 1), 0.0042, { thump: 0.55, thumpHz: space ? 130 : between(rng, 170, 230) }), samples(t), gain, pan);
    add(out, knock(rng, between(rng, 2800, 3900) * tone, 0.002), samples(t + between(rng, 0.05, 0.075)), gain * 0.3, pan);
    t += between(rng, 0.075, 0.15) + (space ? 0.05 : 0) + (rng() < 0.06 ? 0.22 : 0);
  }
  return out;
}

function wrong({ length, seconds, tone }: Sound): Track {
  const out = stereo(length);
  const buzz = (hz: number, time: number) => {
    const filter = new Filter(1500 * tone, 0.8);
    return mono(samples(time), (_, t) => {
      const wave = [1, 3, 5, 7, 9].reduce((sum, n) => sum + Math.sin(TAU * hz * n * t) / n, 0);
      return filter.run(wave).low * rise(t, 0.005) * rise(time - t, 0.05);
    });
  };
  add(out, buzz(311.1, seconds * 0.36), 0);
  add(out, buzz(233.1, seconds * 0.55), Math.round(length * 0.43));
  return out;
}

function success({ length, seconds, tone }: Sound): Track {
  const out = stereo(length);
  [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
    const last = i === 3;
    add(out, bell(length, hz * tone ** 0.3, last ? seconds / 4.5 : seconds / 8, WOOD), Math.round((length * i) / 9), last ? 1 : 0.7, (i - 1.5) * 0.2);
  });
  return out;
}

/** Air that stands still, and a trace of the hiss that every quiet recording has. */
function room(sound: Sound): Track {
  const out = ears(sound);
  for (const line of [out.left, out.right]) {
    const [low, mid, air] = [new Filter(140 * sound.tone), new Filter(800 * sound.tone), new Filter(5200 * sound.tone)];
    // Above its limit a filter turns the wave around, so what is added there has to be turned around as well.
    for (const [i, x] of line.entries()) line[i] = low.run(x).low * 3 + mid.run(x).low * 0.3 - air.run(x).band * 0.02;
  }
  return out;
}

/** Far drops that nobody can tell apart, near ones in front of them, and now and then a heavy one. */
function rain(sound: Sound): Track {
  const { length, seconds, tone, rng } = sound;
  const out = ears(sound);
  for (const line of [out.left, out.right]) {
    const [from, to, roof] = [new Filter(1100 * tone, 0.6), new Filter(7200 * tone), new Filter(380 * tone)];
    for (const [i, x] of line.entries()) line[i] = to.run(from.run(x).high).low * 0.16 + roof.run(x).low * 0.12;
  }
  const drops = (each: number, make: () => Track, gain: () => number) => {
    for (let n = Math.round(seconds * each); n > 0; n--) add(out, make(), Math.floor(rng() * length), gain(), between(rng, -0.8, 0.8));
  };
  drops(70, () => knock(rng, between(rng, 1800, 6500) * tone, between(rng, 0.0015, 0.005), { q: 2, seconds: 0.03 }), () => 0.03 + 0.3 * rng() ** 3);
  drops(4, () => knock(rng, between(rng, 700, 1500) * tone, 0.006, { thump: 0.4, thumpHz: between(rng, 350, 800), seconds: 0.07 }), () => between(rng, 0.08, 0.22));
  return out;
}

/** Gusts that come and go, with leaves in the strong ones. */
function wind(sound: Sound): Track {
  const { seconds, tone, rng } = sound;
  const out = ears(sound);
  const swings = [1, 2, 3, 5, 8].map((times) => ({ step: (TAU * times) / roundOf(seconds), from: rng() * TAU, share: 1 / Math.sqrt(times) }));
  const gust = (t: number) => 0.5 + 0.5 * Math.tanh(swings.reduce((sum, { step, from, share }) => sum + share * Math.sin(step * t + from), 0));
  // It reaches the right a little later, so that it passes by.
  for (const [line, late] of [[out.left, 0], [out.right, 0.18]] as const) {
    const [body, howl, leaves] = [new Filter(300), new Filter(600, 5), new Filter(4300 * tone, 0.8)];
    let force = 0;
    for (const [i, x] of line.entries()) {
      if (i % 64 === 0) {
        force = gust(i / 48_000 - late);
        body.tune(tone * (200 + 420 * force));
        howl.tune(tone * (380 + 420 * force));
      }
      line[i] = (0.45 + 0.55 * force) * (body.run(x).low + howl.run(x).band * 0.3) - force ** 2 * leaves.run(x).band * 0.07;
    }
  }
  return out;
}

/** One wave rolls in, breaks and runs back over the sand while the next is on its way. */
function sea(sound: Sound): Track {
  const { seconds, tone, rng } = sound;
  const out = ears(sound);
  const sizes = Array.from({ length: Math.max(1, Math.round(roundOf(seconds) / 7.5)) }, () => between(rng, 0.7, 1));
  const period = roundOf(seconds) / sizes.length;
  const breaks = 0.36;
  const after = (p: number) => Math.exp(-p / 0.2);
  for (const [line, late] of [[out.left, 0], [out.right, 0.12]] as const) {
    const [deep, water, sand] = [new Filter(110 * tone), new Filter(400), new Filter(2600 * tone)];
    let [swell, back] = [0, 0];
    for (const [i, x] of line.entries()) {
      if (i % 64 === 0) {
        // It begins where it is calm, just before a wave.
        const at = Math.max(0, i / 48_000 - late) / period + 0.95;
        const p = at % 1;
        const size = sizes[Math.floor(at) % sizes.length]!;
        swell = size * (p < breaks ? Math.max((p / breaks) ** 2.4, after(p + 1 - breaks)) : after(p - breaks));
        back = size * Math.exp(-(((p - 0.62) / 0.14) ** 2));
        water.tune(tone * (320 + 3400 * swell ** 1.5));
      }
      line[i] = deep.run(x).low + water.run(x).low * (0.2 + 0.8 * swell) - sand.run(x).high * back * 0.05;
    }
  }
  return out;
}

export const SOUNDS = {
  whoosh: { label: 'Whoosh', seconds: 0.6, words: /\b(whoo?sh(es)?|swoosh|swish|swipe|transition|fly ?by|air)\b/i, make: whoosh },
  pop: { label: 'Pop', seconds: 0.18, words: /\b(pops?|bubble|plop|blop|appear)\b/i, make: pop },
  click: { label: 'Click', seconds: 0.09, words: /\b(clicks?|mouse|button|tap|tick)\b/i, make: click },
  ding: { label: 'Ding', seconds: 1.4, words: /\b(dings?|bell|chime|notification|alert)\b/i, make: ding },
  cash: { label: 'Cash register', seconds: 1.3, words: /\b(cash|register|money|coins?|ka-?ching|cha-?ching|price|sale)\b/i, make: cash },
  riser: { label: 'Riser', seconds: 2, words: /\b(risers?|rising|build-?up|tension|suspense|sweep up)\b/i, sharp: true, make: riser },
  impact: { label: 'Impact', seconds: 1.6, words: /\b(impacts?|boom|hit|thud|slam|punch|explosion)\b/i, make: impact },
  drop: { label: 'Bass drop', seconds: 1.6, words: /\b((bass|sub) ?drop|drop|deep)\b/i, make: bassDrop },
  glitch: { label: 'Glitch', seconds: 0.5, words: /\b(glitch(es|y)?|static|digital|distort(ed|ion)|interference)\b/i, make: glitch },
  scratch: { label: 'Scratch', seconds: 0.7, words: /\b((record|vinyl|dj) ?(scratch)?|scratch(es|ing)?|turntable)\b/i, make: scratch },
  shutter: { label: 'Shutter', seconds: 0.32, words: /\b(camera|shutter|photo|snapshot)\b/i, make: shutter },
  typing: { label: 'Typing', seconds: 2, words: /\b(typing|types?|keyboard|keys)\b/i, make: typing },
  error: { label: 'Error', seconds: 0.55, words: /\b(errors?|wrong|fail(ure)?|buzzer|denied|no)\b/i, make: wrong },
  success: { label: 'Success', seconds: 0.9, words: /\b(success|correct|right|win|yes|complete|achievement|level up)\b/i, make: success },
  sparkle: { label: 'Sparkle', seconds: 1.6, words: /\b(sparkl(e|es|ing)|shimmer|magic(al)?|glitter|twinkl(e|ing)|fairy)\b/i, make: sparkle },
  drumroll: { label: 'Drum roll', seconds: 2.6, words: /\b(drum ?rolls?|drums?|reveal|ta-?da)\b/i, make: drumRoll },
  applause: { label: 'Applause', seconds: 4, words: /\b(applause|clap(s|ping)?|crowd|cheer(s|ing)?|audience|ovation)\b/i, make: applause },
  heartbeat: { label: 'Heartbeat', seconds: 3.3, words: /\b(heart ?(beat)?s?|pulse|nervous)\b/i, make: heartbeat },
  clock: { label: 'Ticking clock', seconds: 4, words: /\b(clock|tick(ing)?[- ]?tock|ticking|stopwatch|countdown)\b/i, make: clock },
  beep: { label: 'Beep', seconds: 0.5, words: /\b(beeps?|bleep|censor(ed)?)\b/i, sharp: true, make: beep },
  match: { label: 'Match', seconds: 1.8, words: /\b(match(es|stick)?|lighter|ignit(e|es|ing)|light(s|ing)? (a|the) candle)\b/i, make: match },
  pour: { label: 'Pouring', seconds: 3, words: /\b(pour(s|ed|ing)?|water|drinks?|liquid|splash|filling a glass)\b/i, make: pour },
  bells: { label: 'Sleigh bells', seconds: 2.6, words: /\b(sleigh|jingles?|bells|christmas|santa|festive)\b/i, make: sleighBells },
  room: { label: 'Quiet room', seconds: 10, words: /\b(room|indoors|office|ambien(ce|t)|atmosphere)\b/i, make: room },
  rain: { label: 'Rain', seconds: 12, words: /\b(rain(y|ing)?|drizzle)\b/i, make: rain },
  wind: { label: 'Wind', seconds: 16, words: /\b(wind(y)?|breeze|gusts?|storm)\b/i, make: wind },
  sea: { label: 'Sea', seconds: 16, words: /\b(sea|ocean|waves?|surf|beach|shore)\b/i, make: sea },
  fire: { label: 'Open fire', seconds: 16, words: /\b((camp ?)?fire(place|side)?|flames?|crackl(e|es|ing)|candle|burning|cosy|cozy)\b/i, make: fire },
  pan: { label: 'Frying pan', seconds: 12, words: /\b(sizzl(e|es|ing)|fry(ing)?|pan|grill(ing)?|cook(ing)?|kitchen)\b/i, make: fryingPan },
  birds: { label: 'Birds', seconds: 20, words: /\b(birds?|birdsong|garden|forest|park|spring|morning)\b/i, make: birds },
  crickets: { label: 'Crickets', seconds: 12, words: /\b(crickets?|night|cicadas?|awkward)\b/i, make: crickets },
} satisfies Record<string, Recipe>;

export type SoundName = keyof typeof SOUNDS;

/** The sound somebody means, by the first word that fits one. */
export function soundFor(description: string): SoundName | null {
  const found = Object.entries(SOUNDS).flatMap(([name, { words }]) => {
    const at = description.search(words);
    return at < 0 ? [] : [{ name: name as SoundName, at }];
  });
  return found.sort((a, b) => a.at - b.at)[0]?.name ?? null;
}

const PEAK = db(-3);

/** `seconds` 0 uses the natural length, `brightness` runs from 0 (dull) over 0.5 to 1 (sharp). */
export function makeSound(name: SoundName, { seconds = 0, brightness = 0.5, seed = 1 } = {}): Track {
  const recipe: Recipe = SOUNDS[name];
  const time = seconds || recipe.seconds;
  const out = recipe.make({ seconds: time, length: samples(time), tone: 2 ** ((brightness - 0.5) * 2.6), rng: random(seed) });
  finish(out, recipe.sharp ? 0 : Math.min(0.12, time * 0.2));
  return out;
}

/** Removes what is too low to hear, brings the end down to nothing and the loudest point to -3 dBFS. */
function finish({ left, right }: Track, fade: number): void {
  let peak = 0;
  const last = samples(fade);
  for (const line of new Set([left, right])) {
    const rumble = new Filter(22);
    for (let i = 0; i < line.length; i++) {
      const down = fade ? rise(line.length - 1 - i, last) : 1;
      line[i] = rumble.run(line[i]!).high * rise(i, 24) * down;
      peak = Math.max(peak, Math.abs(line[i]!));
    }
  }
  const gain = peak ? PEAK / peak : 0;
  for (const line of new Set([left, right])) for (let i = 0; i < line.length; i++) line[i]! *= gain;
}
