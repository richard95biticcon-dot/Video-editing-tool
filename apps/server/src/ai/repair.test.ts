import type { Asset, GenerateRequest } from '@cutroom/core';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inspect, passthrough, tempDir, trusted } from '../testing';
import { noiseOf } from './local/noise';
import { pieces } from './local/repair';
import { GRID, steadyLight } from './local/steady';
import { openLab, type Lab } from './testing';

const [W, H] = [320, 180];
const area = (size: number): number[] => [...Array(size).keys()];

/** A wall with a fine pattern, and a bright square of 48 pixels in front of it whose left side is at `left`. */
const scene = (left: number, wall = 100): Float32Array => Float32Array.from({ length: W * H }, (_, i) => {
  const [x, y] = [i % W, Math.floor(i / W)];
  const back = wall + (40 * x) / W + 10 * Math.sin(x * 0.9) * Math.sin(y * 0.7);
  const front = y >= 60 && y < 108 ? Math.max(0, Math.min(1, x + 1 - left)) * Math.max(0, Math.min(1, left + 48 - x)) : 0;
  return back + (205 - back) * front;
});
/** Where the middle of the square is. */
function squareIn(picture: Uint8Array): number {
  let [sum, count] = [0, 0];
  for (const y of area(H).slice(70, 98)) for (const x of area(W)) if (picture[y * W + x]! > 175) [sum, count] = [sum + x + 0.5, count + 1];
  return sum / count;
}
const saved = (picture: Float32Array): Uint8Array => new Uint8Array(Uint8ClampedArray.from(picture).buffer);
/** The usual distance between two pictures, in steps of 1/255. */
const apart = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.sqrt(area(a.length).reduce((sum, i) => sum + (a[i]! - b[i]!) ** 2, 0) / a.length);
const average = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

/** The same noise in every run, spread the usual way. */
function noise(seed: number): () => number {
  let s = seed;
  const even = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  return () => Math.sqrt(-2 * Math.log(even() + 1e-9)) * Math.cos(2 * Math.PI * even());
}

const folder = tempDir('repair');
const grey = Buffer.alloc((W * H) / 2, 128);
function film(name: string, pictures: Uint8Array[], fps: number): string {
  const path = `${folder}/${name}.mp4`;
  const seconds = pictures.length / fps;
  execFileSync(trusted.ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${W}x${H}`, '-r', String(fps), '-i', 'pipe:0', '-f', 'lavfi', '-i', `sine=frequency=300:duration=${seconds}`, '-c:v', 'libx264', '-preset', 'fast', '-crf', '8', '-c:a', 'aac', path], { input: Buffer.concat(pictures.flatMap((p) => [p, grey])) });
  return path;
}
function picturesOf(path: string): Uint8Array[] {
  const raw = execFileSync(trusted.ffmpeg, ['-v', 'error', '-i', path, '-map', '0:v:0', ...passthrough(), '-f', 'rawvideo', '-pix_fmt', 'yuv420p', 'pipe:1'], { maxBuffer: 1 << 28 });
  const size = (W * H * 3) / 2;
  return area(raw.length / size).map((n) => raw.subarray(n * size, n * size + W * H));
}
async function timesOf(path: string): Promise<number[]> {
  const { packets } = await inspect<{ packets: { pts_time: string }[] }>(['-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'json', path]);
  return packets.map((p) => Number(p.pts_time)).sort((a, b) => a - b);
}

let lab: Lab;
beforeAll(async () => {
  lab = await openLab({ keys: [] });
});
afterAll(() => lab.close());

const order = (asset: Asset, modelId: string, params: GenerateRequest['params'] = {}) => lab.generate({ capability: 'repair-video', modelId, prompt: '', inputs: { video: asset.id }, params });
async function repaired(asset: Asset, modelId: string, params?: GenerateRequest['params']): Promise<{ made: Asset; path: string }> {
  const { job, asset: { id } } = await order(asset, modelId, params);
  const done = await lab.ended(job.id);
  expect(done.error).toBeUndefined();
  return { made: await lab.ready(id), path: await lab.services.media.file(lab.projectId, id, 'original') };
}

describe('pictures in between', () => {
  it('shares the work out without a gap, in pieces that are worth it', () => {
    expect(pieces(100, 3)).toEqual([[0, 33], [33, 67], [67, 100]]);
    expect(pieces(20, 8)).toEqual([[0, 10], [10, 20]]);
    expect(pieces(5, 8)).toEqual([[0, 5]]);
  });

  it('lets a square move on evenly between the places it was filmed at, also where two pieces meet', async () => {
    const moving = await lab.add(film('moving', area(36).map((n) => saved(scene(20 + 4 * n))), 12), { kind: 'video' });
    const { made, path } = await repaired(moving, 'local/smooth-motion', { factor: 4, way: 'follow' });
    expect(made).toMatchObject({ fps: 48, width: W, height: H, hasAudio: true });
    expect(made.duration).toBeCloseTo(3, 1);
    const times = await timesOf(path);
    expect(times).toHaveLength(144);
    for (const i of area(143)) expect(times[i + 1]! - times[i]!, `picture ${i}`).toBeCloseTo(1 / 48, 3);
    const places = picturesOf(path).map(squareIn);
    // After the last picture there is nothing to be between.
    for (const n of area(141)) expect(Math.abs(places[n]! - (44 + n)), `picture ${n} at ${places[n]}`).toBeLessThan(1.5);
  });
});

describe('light', () => {
  /** How bright each line is under a lamp that beats while the sensor reads it. */
  const lamp = (n: number, line: number): number => 1 + 0.14 * Math.sin(2 * Math.PI * (n / 6 + 2.2 * line));
  const small = (light: (line: number) => number, value = 120): Uint8Array => Uint8Array.from({ length: GRID * GRID }, (_, i) => 16 + (value + 30 * Math.sin(i % GRID)) * light(Math.floor(i / GRID) / GRID));

  it('finds the bands of a lamp, lying or standing, and leaves a light alone that gets slowly brighter', async () => {
    const course = area(48).map((n) => small((line) => lamp(n, line)));
    const { along, gains } = await steadyLight(course, 24);
    expect(along).toBe('rows');
    for (const n of area(48).slice(6, 42)) for (const line of [4, 20, 41, 60]) expect(gains[n]![line]! * lamp(n, (line + 0.5) / GRID), `picture ${n}, line ${line}`).toBeCloseTo(1, 1);
    const turned = course.map((p) => Uint8Array.from(p, (_, i) => p[(i % GRID) * GRID + Math.floor(i / GRID)]!));
    expect((await steadyLight(turned, 24)).along).toBe('columns');
    // Switched on in the middle: nothing before it gets brighter, nothing after it darker.
    const on = await steadyLight(area(48).map((n) => small((line) => (n < 20 ? 0.6 : 1) * lamp(n, line))), 24);
    for (const n of [17, 19, 20, 22]) expect(on.gains[n]![30]! * lamp(n, 30.5 / GRID), `picture ${n}`).toBeCloseTo(1, 1);
    const dawn = await steadyLight(area(48).map((n) => small(() => 0.7 + n / 96)), 24);
    expect(Math.max(...dawn.gains.flatMap((g) => [...g].map((v) => Math.abs(v - 1))))).toBeLessThan(0.02);
  });

  it('evens out a film, and does not carry the light of one shot into the next', async () => {
    const truth = area(60).map((n) => (n < 30 ? scene(20 + 3 * n) : scene(200 - 3 * n, 60)));
    const lit = truth.map((p, n) => saved(p.map((v, i) => 16 + (v - 16) * lamp(n, Math.floor(i / W) / H))));
    const { made, path } = await repaired(await lab.add(film('beating', lit, 24), { kind: 'video' }), 'local/steady-light');
    expect(made).toMatchObject({ fps: 24, hasAudio: true });
    const after = picturesOf(path);
    expect(after).toHaveLength(60);
    const [before, now] = [average(lit.map((p, n) => apart(p, truth[n]!))), average(after.map((p, n) => apart(p, truth[n]!)))];
    expect(now / before, `${before} before, ${now} after`).toBeLessThan(0.35);
    for (const n of [29, 30]) expect(apart(after[n]!, truth[n]!), `picture ${n}, at the cut`).toBeLessThan(before);
  });
});

describe('noise', () => {
  const grain = (strength: number, seed: number) => {
    const next = noise(seed);
    return (picture: Float32Array): Uint8Array => saved(picture.map((v) => v + strength * next()));
  };

  it('measures it, and does not take a fine pattern for it', () => {
    for (const strength of [3, 6, 12]) {
      const add = grain(strength, strength);
      const found = noiseOf(add(scene(20)), add(scene(20)), W) / strength;
      expect([found > 0.8, found < 1.7], `noise of ${strength}, ${found} times`).toEqual([true, true]);
    }
    expect(noiseOf(saved(scene(20)), saved(scene(20)), W)).toBe(0);
  });

  it('brings a film closer to what was there', async () => {
    const add = grain(9, 5);
    const truth = area(16).map((n) => scene(20 + 5 * n));
    const noisy = truth.map(add);
    const { path } = await repaired(await lab.add(film('grainy', noisy, 24), { kind: 'video' }), 'local/less-noise');
    const after = picturesOf(path);
    const [before, now] = [average(noisy.map((p, n) => apart(p, truth[n]!))), average(after.map((p, n) => apart(p, truth[n]!)))];
    expect(now / before, `${before} before, ${now} after`).toBeLessThan(0.6);
  });
});

describe('a repaired file', () => {
  it('knows about its part of the footage what was known before', async () => {
    const samples = area(6).map((i) => [{ x: i / 10, y: 0.5, w: 0.1, h: 0.2 }]);
    const footage = await lab.add(film('known', area(36).map((n) => saved(scene(20 + n))), 12), { kind: 'video', description: 'A square walks by', label: 'green', role: 'broll', faces: { interval: 0.5, samples } });
    await lab.services.media.setTranscript(lab.projectId, footage.id, { assetId: footage.id, language: 'en', provider: 'local', words: [{ text: 'Look', start: 0.2, end: 0.6 }, { text: 'there', start: 1.2, end: 1.5 }, { text: 'now', start: 2.6, end: 2.9 }] });
    const { made } = await repaired(footage, 'local/less-noise', { strength: 'light', from: 1, to: 2.5 });
    expect(made).toMatchObject({ description: 'A square walks by', label: 'green', role: 'broll', hasTranscript: true });
    expect(made.duration).toBeCloseTo(1.5, 1);
    expect(made.syntheticPerson).toBeUndefined();
    expect(made.faces!.samples.map(([face]) => face!.x)).toEqual([0.2, 0.3, 0.4, 0.5]);
    expect((await lab.services.media.transcript(lab.projectId, made.id))!.words.map((w) => [w.text, Math.round(w.start * 100) / 100])).toEqual([['there', 0.2]]);
  });

  it('is made one at a time, while quick work goes past', async () => {
    const footage = await lab.add(film('long', area(48).map((n) => saved(scene(20 + n))), 12), { kind: 'video' });
    const [first, second] = [await order(footage, 'local/smooth-motion', { factor: 8 }), await order(footage, 'local/less-noise')];
    const quick = await lab.generate({ capability: 'sound-effect', modelId: 'local/sound-effects', prompt: 'A short whoosh' });
    expect((await lab.ended(quick.job.id)).status).toBe('done');
    expect(lab.services.jobs.get(second.job.id)!.status).not.toBe('done');
    for (const { job } of [first, second]) expect((await lab.ended(job.id)).status).toBe('done');
  });
});
