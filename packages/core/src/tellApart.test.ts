import { describe, expect, it } from 'vitest';
import { tellApart, VOICE_RATE as RATE, VoiceEar } from './tellApart';

const dice = (seed: number) => () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;

/** A person: how high they speak, and how long their throat and mouth are next to others. */
interface Person {
  pitch: number;
  size: number;
}
const MAYA: Person = { pitch: 205, size: 0.86 };
const TOM: Person = { pitch: 115, size: 1.04 };
const ANA: Person = { pitch: 175, size: 1.2 };

/** Where the vowels a, e, i, o and u are loud. */
const VOWELS = [[730, 1090, 2440], [530, 1840, 2480], [270, 2290, 3010], [570, 840, 2410], [300, 870, 2240]] as const;

/** One syllable: a hiss and a vowel, sung through three hollows. */
function syllable({ pitch, size }: Person, next: () => number): Float32Array {
  const length = Math.round((0.12 + next() * 0.12) * RATE);
  const hiss = Math.round(0.04 * RATE);
  const out = new Float32Array(length);
  const high = pitch * (0.9 + next() * 0.25);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    phase += high / RATE;
    if (phase >= 1) phase -= 1;
    out[i] = i < hiss ? (next() - 0.5) * 0.15 : (phase < 0.1 ? 1 : -0.1) * Math.sin((Math.PI * (i - hiss)) / (length - hiss)) + (next() - 0.5) * 0.01;
  }
  for (const [n, middle] of VOWELS[Math.floor(next() * VOWELS.length)]!.entries()) {
    const width = Math.exp((-Math.PI * (70 + n * 40)) / RATE);
    const turn = 2 * width * Math.cos((2 * Math.PI * middle) / size / RATE);
    let [a, b] = [0, 0];
    for (let i = 0; i < length; i++) {
      const v = out[i]! * (1 - width) + turn * a - width * width * b;
      [a, b] = [v, a];
      out[i] = v;
    }
  }
  return out;
}

/** A conversation: whose turn it is, and in how many words. */
function talk(turns: readonly [Person, words: number][], seed = 5): { ear: VoiceEar; words: { text: string; start: number; end: number }[]; said: Person[] } {
  const next = dice(seed);
  const words: { text: string; start: number; end: number }[] = [];
  const said: Person[] = [];
  const parts: Float32Array[] = [];
  let at = 0;
  const pause = (seconds: number) => {
    parts.push(new Float32Array(Math.round(seconds * RATE)));
    at += Math.round(seconds * RATE);
  };
  for (const [person, count] of turns) {
    pause(0.3);
    for (let w = 0; w < count; w++) {
      const start = at / RATE;
      for (let s = 1 + Math.floor(next() * 3); s > 0; s--) {
        const sound = syllable(person, next);
        parts.push(sound);
        at += sound.length;
      }
      words.push({ text: w === count - 1 ? 'end.' : 'word', start, end: at / RATE });
      said.push(person);
      pause(0.03);
    }
  }
  pause(0.5);
  const ear = new VoiceEar();
  for (const part of parts) ear.hear(part);
  return { ear, words, said };
}

const chat = (...people: Person[]): [Person, number][] => Array.from({ length: 24 }, (_, i) => [people[i % people.length]!, 4 + ((i * 5) % 9)]);
/** Numbers instead of people, in the order in which they are heard. */
const numbers = (said: Person[]): number[] => {
  const order = [...new Set(said)];
  return said.map((p) => order.indexOf(p));
};
const wrong = (who: number[], said: Person[]): number => who.filter((k, i) => k !== numbers(said)[i]).length / who.length;

describe('telling voices apart', () => {
  it('knows who says what when it is told how many speak', () => {
    const { ear, words, said } = talk(chat(TOM, MAYA));
    const told = tellApart(ear, words, 2)!;
    expect(told).toMatchObject({ voices: 2, alike: false });
    expect(wrong(told.who, said)).toBeLessThan(0.02);
  });

  it('finds out by itself how many there are', () => {
    const three = talk(chat(TOM, MAYA, ANA));
    const told = tellApart(three.ear, three.words)!;
    expect(told).toMatchObject({ voices: 3, alike: false });
    expect(wrong(told.who, three.said)).toBeLessThan(0.02);
    const one = talk(chat(MAYA));
    expect(tellApart(one.ear, one.words)).toEqual({ who: one.words.map(() => 0), voices: 1, alike: false });
  });

  it('hears a change of voice in the middle of a stretch without a pause or a full stop', () => {
    const { ear, words, said } = talk(chat(TOM, MAYA));
    const run = words.map((w) => ({ ...w, text: 'word' }));
    const joined = run.map((w, i) => (run[i + 1] ? { ...w, end: run[i + 1]!.start } : w));
    expect(wrong(tellApart(ear, joined, 2)!.who, said)).toBeLessThan(0.08);
  });

  it('says when two voices are hardly different, as when one person is taken for two', () => {
    const { ear, words } = talk(chat(MAYA));
    expect(tellApart(ear, words, 2)).toMatchObject({ alike: true });
  });

  it('numbers the voices in the order in which they are heard', () => {
    const { ear, words } = talk([[MAYA, 12], [TOM, 30], [MAYA, 14], [TOM, 25], [MAYA, 12], [TOM, 20]]);
    const { who } = tellApart(ear, words, 2)!;
    expect(who[0]).toBe(0);
    expect(who[14]).toBe(1);
  });

  it('does not guess when hardly anything is said', () => {
    const { ear, words } = talk([[MAYA, 2], [TOM, 2]]);
    expect(tellApart(ear, words, 2)).toBeNull();
    expect(tellApart(ear, words)).toMatchObject({ voices: 1 });
    expect(tellApart(ear, [], 2)).toBeNull();
    expect(tellApart(ear, [])).toEqual({ who: [], voices: 1, alike: false });
  });

  it('hears the same in small pieces as in one', () => {
    const sound = Float32Array.from({ length: RATE }, (_, i) => Math.sin(i / 7) * 0.3 + Math.sin(i / 31) * 0.2);
    const [whole, pieces] = [new VoiceEar(), new VoiceEar()];
    whole.hear(sound);
    for (let i = 0; i < sound.length; i += 777) pieces.hear(sound.subarray(i, i + 777));
    const word = [{ text: 'word', start: 0.1, end: 0.8 }];
    expect(pieces.count).toBe(whole.count);
    expect(pieces.voiced(word).rows).toEqual(whole.voiced(word).rows);
  });
});
