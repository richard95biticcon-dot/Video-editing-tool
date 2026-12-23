/** Made-up music for tests, whose bars and sections are known: "AABAC" is two times the first section, another one, the first again, an end part, and a last chord that rings out. */
import { writeFileSync } from 'node:fs';
import { SAMPLE_RATE } from './sound';

export interface SongOptions {
  bpm?: number;
  /** In every section. */
  bars?: number;
  /** Beats in a bar. */
  meter?: 3 | 4;
  /** 0 is a machine that plays every repeat the same to the sample; 1 is a band: every note a little late, loud or soft, and no two drum hits alike. */
  loose?: number;
  /** Another tune over the same chords each time a section comes back, like the verses of a song. */
  verses?: boolean;
  /** Seconds of silence before the first and after the last sound. */
  before?: number;
  after?: number;
}

export interface Song {
  left: Float32Array;
  right: Float32Array;
  /** Seconds. */
  beat: number;
  /** Where each section begins, and at the end where the last chord is struck. */
  starts: number[];
  /** When the last chord has died away. */
  end: number;
}

const SECTIONS: Record<string, { chords: number[][]; tune: number[]; kick: string; snare: string; bass: string }> = {
  A: { chords: [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]], tune: [0, 2, 1, 2, 0, 1, 2, 1], kick: 'x...x...x...x...', snare: '....x.......x...', bass: 'x.x...x.x.x...x.' },
  B: { chords: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], tune: [2, 2, 1, 0, 2, 0, 1, 0], kick: 'x.....x...x.....', snare: '........x.......', bass: 'x.......x.....x.' },
  C: { chords: [[45, 48, 52], [41, 45, 48], [48, 52, 55], [43, 47, 50]], tune: [1, 0, 1, 2, 2, 2, 0, 0], kick: 'x..x..x...x.x...', snare: '....x..x.x..x...', bass: 'x..x..x...x.x...' },
};
const LAST = [48, 52, 55, 60];
const RING = 3;
const TAU = 2 * Math.PI;
const hz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

export function song(sections: string, { bpm = 112, bars = 4, meter = 4, loose = 0, verses = false, before = 0, after = 0 }: SongOptions = {}): Song {
  let seed = 7;
  const noise = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647) * 2 - 1;
  const beat = 60 / bpm;
  const bar = beat * meter;
  const starts = [...sections, ''].map((_, i) => before + i * bars * bar);
  const end = starts.at(-1)! + RING;
  const length = Math.round((end + after) * SAMPLE_RATE);
  const [left, right] = [new Float32Array(length), new Float32Array(length)];
  const kept = new Map<string, Float32Array>();
  const play = (key: string, seconds: number, at: number, gain: number, pan: number, wave: (t: number) => number) => {
    const late = loose * 0.006 * noise();
    const level = gain * (1 + loose * 0.25 * noise());
    const sound = (!loose && kept.get(key)) || new Float32Array(Math.round(seconds * SAMPLE_RATE));
    if (loose || !kept.has(key)) for (let i = 0; i < sound.length; i++) sound[i] = wave(i / SAMPLE_RATE) * Math.min(1, (seconds - i / SAMPLE_RATE) * 60);
    kept.set(key, sound);
    const from = Math.round((at + late) * SAMPLE_RATE);
    for (let i = Math.max(0, -from); i < sound.length && from + i < length; i++) {
      left[from + i]! += sound[i]! * level * (1 - pan);
      right[from + i]! += sound[i]! * level * (1 + pan);
    }
  };
  const kick = (at: number) => play('kick', 0.3, at, 0.5, 0, (t) => Math.sin(TAU * (48 * t + 9 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 13));
  const snare = (at: number) => play('snare', 0.2, at, 0.22, 0, (t) => (noise() * 0.8 + Math.sin(TAU * 190 * t)) * Math.exp(-t * 24));
  const hat = (at: number, gain: number) => play('hat', 0.06, at, gain, 0.3, (t) => noise() * Math.exp(-t * 90));
  const bass = (at: number, note: number, seconds: number) => play(`bass${note},${seconds}`, seconds, at, 0.3, 0, (t) => [1, 2, 3, 4].reduce((sum, k) => sum + Math.sin(TAU * hz(note) * k * t) / k, 0) * Math.exp(-t * 2.5) * Math.min(1, t * 300));
  const pad = (at: number, notes: number[], seconds: number, fall = 0) => play(`pad${notes},${seconds}`, seconds, at, 0.075, -0.2, (t) => notes.reduce((sum, n) => sum + Math.sin(TAU * hz(n + 12) * t) + 0.4 * Math.sin(TAU * hz(n + 12) * 2.003 * t), 0) * Math.min(1, t * 25) * Math.exp(-t * fall));
  const bell = (at: number, note: number) => play(`bell${note}`, 0.5, at, 0.13, 0.35, (t) => (Math.sin(TAU * hz(note) * t) + 0.3 * Math.sin(TAU * hz(note) * 3 * t)) * Math.exp(-t * 7) * Math.min(1, t * 400));
  const visits = new Map<string, number>();
  [...sections].forEach((name, s) => {
    const { chords, tune, kick: kicks, snare: snares, bass: line } = SECTIONS[name]!;
    const visit = visits.get(name) ?? 0;
    visits.set(name, visit + 1);
    for (let b = 0; b < bars; b++) {
      const at = starts[s]! + b * bar;
      const chord = chords[b % chords.length]!;
      const hits = (steps: string, hit: (at: number) => void) => [...steps.slice(0, meter * 4)].forEach((mark, i) => mark === 'x' && hit(at + (i * beat) / 4));
      hits(kicks, kick);
      hits(snares, snare);
      hits(line, (time) => bass(time, chord[0]! - 12, beat * 0.9));
      for (let i = 0; i < meter * 2; i++) hat(at + (i * beat) / 2, i % 2 ? 0.05 : 0.09);
      pad(at, chord, bar);
      for (let i = 0; i < meter * 2; i++) {
        const pick = verses ? (tune[i % 8]! + visit * (1 + (i % 3)) + b * visit) % 3 : tune[i % 8]!;
        bell(at + (i * beat) / 2, chord[pick]! + 24 + (verses && visit % 2 ? 12 : 0));
      }
    }
  });
  const last = starts.at(-1)!;
  kick(last);
  bass(last, LAST[0]! - 12, RING);
  pad(last, LAST, RING, 1.6);
  LAST.forEach((n) => bell(last, n + 24));
  return { left, right, beat, starts, end };
}

/** As a 48 kHz stereo WAV. */
export function writeSong(path: string, { left, right }: Pick<Song, 'left' | 'right'>): string {
  const bytes = Buffer.alloc(44 + left.length * 4);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + left.length * 4, 4);
  bytes.write('WAVEfmt ', 8);
  [[16, 4], [1, 2], [2, 2], [SAMPLE_RATE, 4], [SAMPLE_RATE * 4, 4], [4, 2], [16, 2]].reduce((at, [value, size]) => bytes.writeUIntLE(value!, at, size!), 16);
  bytes.write('data', 36);
  bytes.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    bytes.writeInt16LE(Math.round(Math.tanh(left[i]!) * 32_000), 44 + i * 4);
    bytes.writeInt16LE(Math.round(Math.tanh(right[i]!) * 32_000), 46 + i * 4);
  }
  writeFileSync(path, bytes);
  return path;
}
