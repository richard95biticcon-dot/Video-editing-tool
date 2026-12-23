import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromUs } from '../ffmpeg';
import { tempDir, testFfmpeg } from '../testing';
import { makeMusic, moods, plan } from './local/music';
import { SOUNDS, makeSound, soundFor, type SoundName } from './local/sounds';
import { speakLocally } from './local/speech';
import type { Track } from './local/synth';
import { RATE, readSamples } from './local/wav';

const peak = (samples: Float32Array): number => samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
const decibels = (value: number): number => 20 * Math.log10(value);
const level = (samples: Float32Array): number => decibels(Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length));
/** The left side alone, because a mix of both sides to one is louder than either. */
const listen = (path: string): Promise<Float32Array> => readSamples(testFfmpeg, [...fromUs(path), '-af', 'pan=mono|c0=c0'], RATE);
const both = ({ left, right }: Track) => [left, right];

describe.each(Object.keys(SOUNDS) as SoundName[])('the sound of a %s', (name) => {
  it.each([[0, 0], [0.5, 0], [1, 0], [0.5, 3]])('is loud enough, never clips, and starts and ends in silence (brightness %f, %f s)', (brightness, seconds) => {
    const track = makeSound(name, { brightness, seconds });
    expect(decibels(Math.max(...both(track).map(peak)))).toBeCloseTo(-3, 0);
    if (seconds) expect(track.left.length).toBe(seconds * RATE);
    for (const side of both(track)) {
      expect(side.every(Number.isFinite)).toBe(true);
      // A jump at either end would be heard as a click.
      expect(Math.abs(side[0]!)).toBeLessThan(0.001);
      expect(Math.abs(side.at(-1)!)).toBeLessThan(0.001);
      expect(peak(side.subarray(-48))).toBeLessThan(0.02);
      expect(Math.abs(side.reduce((sum, v) => sum + v, 0) / side.length)).toBeLessThan(0.01);
    }
  });

  it('comes out the same for the same seed, and duller or brighter when asked', () => {
    expect(makeSound(name, { seed: 7 }).left).toEqual(makeSound(name, { seed: 7 }).left);
    // How much changes from one sample to the next, compared with the level, grows with the high frequencies.
    const height = (brightness: number) => {
      const { left } = makeSound(name, { brightness });
      return left.reduce((sum, v, i) => sum + Math.abs(v - (left[i - 1] ?? 0)), 0) / left.reduce((sum, v) => sum + Math.abs(v), 0);
    };
    expect(height(1)).toBeGreaterThan(height(0));
  });
});

it.each(['room', 'rain', 'wind', 'sea', 'fire', 'pan', 'crickets'] as const)('a background of %s stands at the end of its round where it stood at the beginning', (name) => {
  const { left } = makeSound(name);
  // The last second lies over the first one when it begins again.
  const at = (seconds: number) => level(left.subarray(Math.round(seconds * RATE), Math.round((seconds + 1) * RATE)));
  const round = left.length / RATE - 1;
  expect(round).toBeGreaterThanOrEqual(9);
  expect(Math.abs(at(round) - at(0))).toBeLessThan(2.5);
});

it('finds a sound from a description', () => {
  expect(['a fast swoosh', 'cha-ching', 'keyboard typing', 'wrong answer buzzer', 'photo being taken'].map(soundFor)).toEqual(['whoosh', 'cash register', 'typing', 'error', 'shutter'].map((label) => Object.entries(SOUNDS).find(([key, s]) => key === label || s.label.toLowerCase() === label)?.[0]));
  expect(soundFor('a whale singing')).toBeNull();
  expect(['Light rain on leaves', 'waves on a beach', 'a breeze', 'the quiet of a room'].map(soundFor)).toEqual(['rain', 'sea', 'wind', 'room']);
  expect(['a bell', 'Christmas bells', 'a ticking clock', 'mouse tick', 'vinyl scratch', 'bass drop', 'someone lights a candle', 'cosy fireplace', 'water into a glass', 'awkward silence at night'].map(soundFor))
    .toEqual(['ding', 'bells', 'clock', 'click', 'scratch', 'drop', 'match', 'fire', 'pour', 'crickets']);
});

describe('built-in music', () => {
  it.each(moods)('$value has a clean level, exact length and beats that can be trusted', async ({ value: mood }) => {
    const path = join(tempDir('music'), 'bed.wav');
    const { bpm, beats } = await makeMusic(path, { mood, seconds: 13.5 });
    const info = readFileSync(path);
    expect([info.readUInt32LE(24), info.readUInt16LE(22)]).toEqual([RATE, 2]);
    const sound = await listen(path);
    expect(sound.length).toBe(13.5 * RATE);
    expect(decibels(peak(sound))).toBeLessThan(-1);
    expect(level(sound)).toBeGreaterThan(-26);
    expect(level(sound)).toBeLessThan(-12);
    expect(peak(sound.subarray(-240))).toBeLessThan(0.01);
    expect(Math.abs(sound[0]!)).toBeLessThan(0.01);
    expect(beats.length).toBeGreaterThan(10);
    expect(beats.every((b, i) => b >= 0 && b < 13.5 && (i === 0 || Math.abs(b - beats[i - 1]! - 60 / bpm) < 0.002))).toBe(true);
  });

  it('keeps to a tempo that was asked for, near enough to end on a bar', () => {
    for (const seconds of [6, 15, 30, 61.3, 180]) for (const bpm of [80, 100, 128]) expect(Math.abs(plan('upbeat', seconds, bpm).bpm / bpm - 1), `${seconds} s at ${bpm}`).toBeLessThan(0.16);
  });
});

it('speaks a placeholder voice with word times, and takes nothing in the script for a command', async () => {
  const dir = tempDir('speech');
  const script = 'Stop scrolling. This pan is "half" the weight; $(touch /tmp/no) and it never sticks!';
  const { words } = await speakLocally(testFfmpeg, script, join(dir, 'voice.wav'), { speed: 1, temp: (ext) => join(dir, `${Math.random()}.${ext}`), signal: new AbortController().signal });
  const sound = await listen(join(dir, 'voice.wav'));
  const seconds = sound.length / RATE;
  expect(seconds).toBeGreaterThan(3);
  expect(decibels(peak(sound))).toBeCloseTo(-3, 0);
  expect(words.slice(0, 3).map((w) => w.text)).toEqual(['Stop', 'scrolling.', 'This']);
  expect(words.every((w, i) => w.end > w.start && w.end <= seconds + 0.01 && (i === 0 || w.start >= words[i - 1]!.end - 0.001))).toBe(true);
});
