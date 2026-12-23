import { NOISE_BANDS } from '@cutroom/core';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { measureVoice } from './recording';
import { measureSound } from './sound';
import { tempDir } from './testing';
import { writeSong } from './testingSong';
import { speech, type VoiceOptions } from './testingVoice';

const dir = tempDir('recording');
let files = 0;

async function hear(options: VoiceOptions = {}) {
  const path = writeSong(join(dir, `${++files}.wav`), speech(options));
  const sound = await measureSound(path);
  return { loudness: sound.loudness!, ...(await measureVoice(path, sound))! };
}
/** What the noise is in the middle of the pitches, without the lowest, where hum and rumble are. */
const middle = (noise: number[]) => noise.filter((_, i) => NOISE_BANDS[i]! >= 12).sort((a, b) => a - b)[Math.floor(noise.length / 3)]!;

describe('a voice', () => {
  it('without any fault has none', async () => {
    const clean = await hear();
    expect(clean.hum).toBeUndefined();
    expect(clean.room).toBe(-99);
    expect(clean.rumble).toBe(-99);
    expect(Math.max(...clean.noise)).toBeLessThan(-100);
    expect(clean.sharp).toBeLessThan(-7);
    expect(clean.loud - clean.quiet).toBeLessThan(6);
  });

  it.each([-70, -55, -40])('with a noise of %i dB under it', async (level) => {
    const { noise, hum, rumble } = await hear({ hiss: level });
    expect(noise).toHaveLength(NOISE_BANDS.length);
    // Of the very lowest pitch there is only half as much to go by.
    expect(noise.slice(1).filter((db) => Math.abs(db - level) > 3)).toEqual([]);
    expect(hum).toBeUndefined();
    // White noise has next to nothing down there.
    expect(rumble).toBeLessThan(level);
  });

  it('that never pauses still tells its noise, if there is a steady one', async () => {
    expect(middle((await hear({ breathless: true, hiss: -45 })).noise)).toBeCloseTo(-45, -0.7);
    expect((await hear({ breathless: true })).noise).toEqual([]);
  });

  it.each([[50.03, -55], [59.97, -50], [49.9, -45]])('next to a mains of %d Hz', async (hz, level) => {
    const { hum, loudness, rumble } = await hear({ hum: { hz, level }, hiss: -80 });
    expect(hum!.hz).toBeCloseTo(hz, 1.3);
    // An ear hears its second to fourth tone best, which make it 21 to 18 dB less loud than its lowest is strong.
    const heard = hum!.level + loudness - level;
    expect(heard).toBeGreaterThan(-24);
    expect(heard).toBeLessThan(-15);
    expect(rumble, 'its lowest tone is no rumble').toBe(-99);
  });

  it('a hum that nobody hears is found to be faint', async () => {
    const { hum } = await hear({ hum: { hz: 50, level: -78 }, hiss: -90 });
    expect(hum?.level ?? -99).toBeLessThan(-68);
  });

  it('with steps and wind below it', async () => {
    const { rumble, loudness, hum } = await hear({ rumble: -35 });
    expect(rumble + loudness).toBeGreaterThan(-37);
    expect(rumble + loudness).toBeLessThan(-29);
    expect(hum).toBeUndefined();
  });

  it('in a room: the more it rings and the louder that is, the more is heard of it', async () => {
    const rooms = await Promise.all([{ ring: 0.2, level: -6 }, { ring: 0.5, level: -6 }, { ring: 0.9, level: -6 }, { ring: 0.9, level: 3 }].map((room) => hear({ room }).then((v) => v.room)));
    expect(rooms[0]).toBe(-99);
    expect(rooms[1]).toBeGreaterThan(-34);
    expect(rooms).toEqual([...rooms].sort((a, b) => a - b));
    expect(rooms[3]! - rooms[1]!).toBeGreaterThan(5);
  });

  it('with S sounds that stick out by as much as they do', async () => {
    const [usual, louder, loudest] = await Promise.all([0, 6, 12].map((sharp) => hear({ sharp }).then((v) => v.sharp + v.loudness)));
    expect(Math.abs(louder! - usual! - 6)).toBeLessThan(1);
    expect(Math.abs(loudest! - usual! - 12)).toBeLessThan(1);
  });

  it('that gets loud and quiet from sentence to sentence', async () => {
    const [even, uneven] = await Promise.all([0, 10].map((swing) => hear({ swing }).then((v) => v.loud - v.quiet)));
    expect(uneven! - even!).toBeGreaterThan(8);
    expect(uneven! - even!).toBeLessThan(11);
  });
});

it('nobody there: nothing to tell', async () => {
  const path = writeSong(join(dir, 'silence.wav'), { left: new Float32Array(96_000), right: new Float32Array(96_000) });
  expect(await measureVoice(path, await measureSound(path))).toBeNull();
});

it('a word that is over at once does not break anything', async () => {
  const { left } = speech({ seconds: 0.3 });
  const path = writeSong(join(dir, 'word.wav'), { left, right: left });
  const sound = await measureSound(path);
  expect(await measureVoice(path, sound)).toMatchObject({ noise: [], rumble: -99, room: -99 });
});
