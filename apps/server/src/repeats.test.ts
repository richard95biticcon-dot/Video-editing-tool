import { fitMusic, type Repeat } from '@cutroom/core';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findBeats } from './beats';
import { findRepeats } from './repeats';
import { tempDir } from './testing';
import { song, writeSong, type Song, type SongOptions } from './testingSong';

const dir = tempDir('repeats');
let files = 0;

async function hear(sections: string, options: SongOptions = {}) {
  const music = song(sections, options);
  const path = writeSong(join(dir, `${++files}.wav`), music);
  const beats = (await findBeats(path))?.beats ?? [];
  return { music, beats, repeats: (await findRepeats(path, beats))! };
}

/** Which section a moment lies in, and how far into it, in beats. */
const placeOf = (sections: string, { starts, beat }: Song, time: number) => {
  const s = starts.findLastIndex((start) => start <= time + beat / 4);
  return { section: sections[s], into: Math.round((time - starts[s]!) / beat) };
};
const apart = ({ a, b }: Repeat, { beat }: Song): number => (b - a) / beat;

describe('what sounds alike in a song', () => {
  it('is the same moment of a section that comes back, exact to a tenth of a millisecond', async () => {
    const { music, repeats } = await hear('AABAC');
    const same = repeats.places.filter((p) => p.likeness > 0.95);
    expect(same.length).toBeGreaterThan(4);
    for (const place of same) {
      const [a, b] = [placeOf('AABAC', music, place.a), placeOf('AABAC', music, place.b)];
      expect([a.section, b.section, a.into - b.into]).toEqual(['A', 'A', 0]);
      expect(Math.abs(apart(place, music) - Math.round(apart(place, music))) * music.beat).toBeLessThan(1e-4);
      expect(place.same).toBeGreaterThan(0.98);
    }
    // The first with the second, the first with the third, the second with the third.
    expect(new Set(same.map((p) => Math.round(apart(p, music))))).toEqual(new Set([16, 32, 48]));
  });

  it('is found in a band that never plays a note twice the same way', async () => {
    const { music, repeats } = await hear('AABAC', { loose: 1 });
    const [best, ...others] = [...repeats.places].sort((x, y) => y.likeness - x.likeness);
    expect(best!.likeness).toBeGreaterThan(0.7);
    for (const place of [best!, ...others.slice(0, 3)]) {
      expect([16, 32, 48]).toContain(Math.round(apart(place, music)));
      expect(Math.abs(apart(place, music) - Math.round(apart(place, music))) * music.beat, 'no stumble').toBeLessThan(0.009);
    }
  });

  it('is less alike with another tune over the same chords, and less still with other chords', async () => {
    const { music, repeats } = await hear('AABABC', { verses: true, loose: 0.3 });
    const most = (wanted: (a: ReturnType<typeof placeOf>, b: ReturnType<typeof placeOf>) => boolean) =>
      Math.max(...repeats.places.filter((p) => wanted(placeOf('AABABC', music, p.a), placeOf('AABABC', music, p.b))).map((p) => p.likeness));
    const verse = most((a, b) => a.section === b.section && a.into === b.into);
    const elsewhere = most((a, b) => a.section !== b.section);
    expect(verse).toBeGreaterThan(0.7);
    expect(elsewhere).toBeLessThan(verse - 0.1);
  });

  it('counts bars of four and of three, from where one begins', async () => {
    const four = await hear('AABAC', { bpm: 128 });
    expect(four.repeats.bar).toBe(4);
    expect(placeOf('AABAC', four.music, four.repeats.one).into % 4).toBe(0);
    const three = await hear('AABA', { meter: 3, bpm: 150, bars: 8 });
    expect(three.repeats.bar).toBe(3);
    expect(placeOf('AABA', three.music, three.repeats.one).into % 3).toBe(0);
  });

  it('knows when the last chord has died away, whatever silence is around the music', async () => {
    const { music, repeats } = await hear('AB', { before: 0.7, after: 2.5 });
    expect(repeats.end).toBeGreaterThan(music.end - 0.5);
    expect(repeats.end).toBeLessThanOrEqual(music.end + 0.05);
    expect(repeats.fades).toBeGreaterThan(music.starts.at(-1)! + 0.5);
    expect(repeats.fades).toBeLessThan(repeats.end - 0.3);
  });

  it('is nothing in silence and in a recording without a beat', async () => {
    const quiet = writeSong(join(dir, 'quiet.wav'), { left: new Float32Array(48_000 * 6), right: new Float32Array(48_000 * 6) });
    expect(await findRepeats(quiet, [])).toBeNull();
    const hum = Float32Array.from({ length: 48_000 * 6 }, (_, i) => 0.2 * Math.sin(i / 40));
    expect((await findRepeats(writeSong(join(dir, 'hum.wav'), { left: hum, right: hum }), []))!.places).toEqual([]);
  });

  it('is enough to cut the song to many lengths with its own ending', async () => {
    const { beats, repeats, music } = await hear('AABAC', { bars: 8 });
    const whole = repeats.end;
    for (const sections of [1, 2, 3]) {
      const seconds = whole - sections * 32 * music.beat;
      const [fit] = fitMusic(beats, repeats, { from: 0, seconds });
      expect(fit!.over).toBe(0);
      expect(fit!.jumps.every((j) => j.likeness > 0.95 && j.even), `${sections} sections less`).toBe(true);
    }
    for (let seconds = 14; seconds < whole * 2; seconds += 5.3) expect(Math.abs(fitMusic(beats, repeats, { from: 0, seconds, later: 0.8 })[0]!.over), `${seconds} s`).toBeLessThan(0.1);
  });
});
