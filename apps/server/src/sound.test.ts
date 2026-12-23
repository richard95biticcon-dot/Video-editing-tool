import { decodePeaks, PEAKS_BUCKET } from '@cutroom/core';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findBeats } from './beats';
import { measureSound, SAMPLE_RATE } from './sound';
import { make, tempDir, trusted } from './testing';

const dir = tempDir('sound');

/** Writes a 48 kHz stereo WAV; `level` gives the sample -1..1 at each moment. */
function wav(name: string, seconds: number, level: (t: number, i: number) => number): string {
  const count = Math.round(seconds * SAMPLE_RATE);
  const bytes = Buffer.alloc(44 + count * 4);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + count * 4, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(SAMPLE_RATE, 24);
  bytes.writeUInt32LE(SAMPLE_RATE * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(count * 4, 40);
  for (let i = 0; i < count; i++) {
    const value = Math.round(Math.max(-1, Math.min(1, level(i / SAMPLE_RATE, i))) * 32_767);
    bytes.writeInt16LE(value, 44 + i * 4);
    bytes.writeInt16LE(value, 46 + i * 4);
  }
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
}

/** The same noise on every run. */
function noise(seed = 1): () => number {
  let x = seed;
  return () => {
    x = (x * 48_271) % 2_147_483_647;
    return (x / 2_147_483_647) * 2 - 1;
  };
}
const tone = (t: number, hz: number) => Math.sin(2 * Math.PI * hz * t);
/** Something like speech: a buzzing voice in syllables, silent outside the given stretches. */
const voice = (t: number, spoken: [number, number][]) => (spoken.some(([a, b]) => t >= a && t < b) ? (0.6 + 0.4 * tone(t, 4)) * 0.3 * (tone(t, 220) + 0.6 * tone(t, 440) + 0.4 * tone(t, 1760)) : 0);

describe('waveform', () => {
  it('holds the loudest sample of every 10 ms', async () => {
    const { peaks, duration } = await measureSound(wav('ramp.wav', 1.005, (t) => (t < 0.5 ? 0.25 : t < 1 ? 1 : 0)));
    const { sampleRate, bucket, data } = decodePeaks(peaks);
    expect([sampleRate, bucket, data.length]).toEqual([SAMPLE_RATE, PEAKS_BUCKET, 101]);
    expect(duration).toBeCloseTo(1.005, 4);
    expect([data[0], data[49], data[50], data[99], data[100]]).toEqual([128, 128, 255, 255, 0]);
  });
});

describe('loudness', () => {
  const reference = (path: string) => Number(/I:\s+(-?[\d.]+) LUFS/.exec(spawnSync(trusted.ffmpeg, ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128', '-f', 'null', '-']).stderr.toString().split('Summary:')[1]!)![1]);

  it('agrees with the EBU R128 meter of ffmpeg', async () => {
    const hiss = noise();
    const files = [
      wav('tone.wav', 5, (t) => 0.1 * tone(t, 997)),
      wav('speech.wav', 8, (t) => voice(t, [[0.5, 2], [2.6, 5], [6, 7.5]])),
      wav('quiet-part.wav', 10, (t) => (t < 5 ? 0.2 : 0.01) * hiss()),
      make(join(dir, 'pink.wav'), '-f', 'lavfi', '-i', 'anoisesrc=d=5:c=pink:a=0.3:seed=2:r=48000', '-ac', '2', '-c:a', 'pcm_s16le'),
    ];
    for (const path of files) expect(Math.abs((await measureSound(path)).loudness! - reference(path)), path).toBeLessThanOrEqual(0.15);
  });

  it('has no number for silence', async () => {
    expect(await measureSound(wav('silent.wav', 2, () => 0))).toMatchObject({ loudness: null, silences: [[0, 2]] });
  });
});

describe('pauses', () => {
  const spoken: [number, number][] = [[0.6, 2.1], [2.7, 4.4], [5.4, 7], [7.12, 8.5]];
  const pauses: [number, number][] = [[0, 0.6], [2.1, 2.7], [4.4, 5.4], [8.5, 9.5]];
  const expectPauses = (found: [number, number][]) => {
    expect(found).toHaveLength(pauses.length);
    found.forEach((pause, i) => pause.forEach((time, side) => expect(Math.abs(time - pauses[i]![side]!), `${time}`).toBeLessThan(0.06)));
  };

  it.each<[where: string, background: (t: number, hiss: number) => number]>([
    ['a silent room', () => 0],
    ['a room with a fan', (_, hiss) => 0.006 * hiss],
    ['a loud street', (_, hiss) => 0.04 * hiss],
    ['mains hum', (t) => 0.05 * tone(t, 50) + 0.02 * tone(t, 100)],
  ])('are found in %s', async (where, background) => {
    const hiss = noise();
    expectPauses((await measureSound(wav(`${where}.wav`, 9.5, (t) => voice(t, spoken) + background(t, hiss())))).silences);
  });

  it('do not depend on how loud the recording is', async () => {
    const hiss = noise();
    expectPauses((await measureSound(wav('whisper.wav', 9.5, (t) => 0.03 * (voice(t, spoken) + 0.006 * hiss())))).silences);
  });

  it('are not cut in two by a click', async () => {
    expectPauses((await measureSound(wav('click.wav', 9.5, (t) => voice(t, spoken) + (t > 4.9 && t < 4.92 ? 0.3 * tone(t, 2000) : 0)))).silences);
  });

  it('are not invented in steady sound', async () => {
    const hiss = noise();
    expect((await measureSound(wav('steady.wav', 4, () => 0.2 * hiss()))).silences).toEqual([]);
  });
});

describe('beats', () => {
  const click = (bpm: number, start: number) => (t: number) => {
    const since = t < start ? Infinity : (t - start) % (60 / bpm);
    return since < 0.03 ? 0.8 * Math.exp(-since * 240) * tone(since, 1500) : 0;
  };

  it.each([[90, 0.2], [120, 0.35], [128, 0.111]])('are found on a click track of %i a minute', async (bpm, start) => {
    const found = (await findBeats(wav(`click${bpm}.wav`, 20, click(bpm, start))))!;
    expect(Math.abs(found.bpm - bpm)).toBeLessThanOrEqual(0.1);
    const clicks = Array.from({ length: Math.ceil(((20 - start) * bpm) / 60) }, (_, i) => start + (i * 60) / bpm);
    // Every click has its beat, less than a quarter of a video frame away.
    for (const time of clicks) expect(Math.min(...found.beats.map((beat) => Math.abs(beat - time))), `click at ${time.toFixed(2)}`).toBeLessThan(0.008);
    expect(found.beats.length - clicks.length).toBeLessThanOrEqual(1);
  });

  it('are found in music with drums and chords', async () => {
    const hiss = noise();
    const beat = 60 / 100;
    const song = (t: number) => {
      const [since, n] = [t % beat, Math.floor(t / beat)];
      const kick = 0.5 * Math.exp(-since * 19) * tone(since, 60);
      const snare = n % 2 ? 0.25 * Math.exp(-since * 32) * hiss() : 0;
      const hat = 0.12 * Math.exp(-(t % (beat / 2)) * 160) * hiss();
      return kick + snare + hat + 0.08 * (tone(t, [220, 196, 174.6, 261.6][Math.floor(n / 4) % 4]!));
    };
    const found = (await findBeats(wav('song.wav', 20, song)))!;
    expect(found.bpm).toBeCloseTo(100, 0);
    for (const [i, time] of found.beats.slice(1).entries()) expect(Math.abs(time / beat - Math.round(time / beat)) * beat, `beat ${i + 1}`).toBeLessThan(0.02);
  });

  it('say where the music is quiet and where it is full', async () => {
    const hiss = noise();
    // A held chord for eight seconds, and then drums with it.
    const song = (t: number) => {
      const since = t % 0.5;
      const drums = 0.5 * Math.exp(-since * 19) * tone(since, 60) + 0.2 * Math.exp(-(t % 0.25) * 90) * hiss();
      return (t < 8 ? 0.05 * Math.exp(-since * 4) : drums) + 0.12 * tone(t, [220, 196, 174.6, 261.6][Math.floor(t / 2) % 4]!);
    };
    const { beats, drive } = (await findBeats(wav('grows.wav', 16, song)))!;
    expect(drive).toHaveLength(beats.length);
    const part = (from: number, to: number) => drive.filter((_, i) => beats[i]! >= from && beats[i]! < to);
    expect(Math.max(...part(1, 7))).toBeLessThan(Math.min(...part(9, 15)) - 20);
    expect(drive.every((d) => Number.isInteger(d) && d >= 0 && d <= 100)).toBe(true);
  });

  it('are not invented in speech, noise and silence', async () => {
    const hiss = noise();
    expect(await findBeats(wav('hiss.wav', 8, () => 0.2 * hiss()))).toBeNull();
    expect(await findBeats(wav('nothing.wav', 8, () => 0))).toBeNull();
    expect(await findBeats(wav('short.wav', 1, click(120, 0)))).toBeNull();
    const words = Array.from({ length: 24 }, (_, i): [number, number] => [i * 0.5 + 0.23 * Math.sin(i * 7.3), i * 0.5 + 0.3 + 0.11 * Math.sin(i * 3.1)]);
    expect(await findBeats(wav('talk.wav', 12, (t) => voice(t, words)))).toBeNull();
  });
});
