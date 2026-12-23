import type { Asset } from '@cutroom/core';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { createServices, type MediaServices } from './services';
import { beep, make, tempDir, testConfig, until } from './testing';
import { worthOf, type Glimpse } from './worth';

const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('the best seconds of a film', () => {
  const dir = tempDir('worth');
  let services: MediaServices;
  let projectId: string;
  beforeAll(async () => {
    services = await createServices(testConfig(join(dir, 'data')));
    await services.open();
    projectId = (await services.projects.create({ name: 'Test', kind: 'edit' })).project.id;
  });
  afterAll(() => services.close());
  const upload = async (path: string): Promise<Asset> => (await services.intake.upload(projectId, createReadStream(path), { name: path.split('/').at(-1)! })).assets[0]!;

  it('are sharp and calm: not those out of focus, and not those in which the camera is shaken', async () => {
    const film = make(join(dir, 'film.mp4'), '-f', 'lavfi', '-i', 'mandelbrot=s=800x450:r=30:end_scale=0.3', '-t', '9', '-vf', "crop=640:360:x='80+if(gt(t,6),70*sin(17*t),0)':y=45,boxblur=8:enable='lt(t,3)'", '-c:v', 'libx264', '-pix_fmt', 'yuv420p');
    const { id } = await upload(film);
    const { id: jobId, title } = await services.analyzer.start(projectId, id, ['worth']);
    expect(title).toBe('Finding the best seconds in "film.mp4"');
    const job = await until(() => (isFinished(services.jobs.get(jobId)!.status) ? services.jobs.get(jobId) : null), title);
    expect(job).toMatchObject({ status: 'done' });
    const { worth } = await services.media.asset(projectId, id);
    expect(worth!.step).toBe(0.25);
    expect(worth!.scores.length).toBeGreaterThanOrEqual(35);
    const part = (from: number, to: number) => mean(worth!.scores.slice(from / 0.25, to / 0.25));
    expect(part(3.5, 5.75)).toBeGreaterThan(part(0.5, 2.75) + 15);
    expect(part(3.5, 5.75)).toBeGreaterThan(part(6.5, 8.75) + 15);
  });

  it('come with where something moves by itself, however the camera moves', async () => {
    // A light box that crosses the picture, in front of a landscape past which the camera pans.
    const film = make(join(dir, 'walk.mp4'), '-f', 'lavfi', '-i', 'mandelbrot=s=1600x450:r=30:end_pts=1:start_scale=2:end_scale=2', '-f', 'lavfi', '-i', 'color=0xfff0d0:s=36x120:r=30', '-t', '4',
      '-filter_complex', "[0]loop=-1:1,crop=640:360:x='20+t*60':y=45[land];[land][1]overlay=x='64+t*64':y=160:shortest=1", '-c:v', 'libx264', '-pix_fmt', 'yuv420p');
    const { id } = await upload(film);
    const job = await services.analyzer.start(projectId, id, ['worth']);
    await until(() => isFinished(services.jobs.get(job.id)!.status), 'worth');
    const { along } = (await services.media.asset(projectId, id)).worth!;
    const seen = along!.flatMap((at, i) => (at === null ? [] : [Math.abs(at - (100 * (82 + (i + 0.5) * 16)) / 640)]));
    expect(seen.length).toBeGreaterThan(12);
    expect(Math.max(...seen)).toBeLessThan(6);
  });

  it('are not looked for in a sound', async () => {
    const sound = await upload(make(join(dir, 'song.mp3'), ...beep(0, 1)));
    await expect(services.analyzer.start(projectId, sound.id, ['worth'])).rejects.toMatchObject({ code: 'invalid', message: '"song.mp3" is not a video, so it has no seconds to compare.' });
  });
});

describe('scores', () => {
  const still: Glimpse = { sharp: 20, change: 0.4, x: 0, y: 0 };
  const lengths = (count: number, step: number) => worthOf(Array.from({ length: count }, () => still), 8, step)!.scores.length;

  it('are alike where nothing differs, and there is one for every step', () => {
    expect(new Set(worthOf(Array.from({ length: 40 }, () => still), 8, 0.25)!.scores).size).toBe(1);
    expect(lengths(40, 0.25)).toBe(20);
    expect(lengths(41, 0.25)).toBe(21);
    expect(lengths(40, 0.6)).toBe(9);
    expect(worthOf([still], 8, 0.25)).toBeNull();
  });

  it('come with a place only where one thing stands out from the rest of the picture', () => {
    const place = (moves: number[]) => worthOf(Array.from({ length: 16 }, () => ({ ...still, moves })), 8, 0.25)!.along![2];
    const strips = (at: Record<number, number>, usual = 0.2) => Array.from({ length: 40 }, (_, i) => at[i] ?? usual + 0.1 * (i % 2));
    expect(place(strips({ 9: 4, 10: 6, 11: 4 }))).toBe(26);
    // Waves all over the picture, and somebody in front of them.
    expect(place(strips({ 9: 6, 10: 8, 11: 6 }, 3))).toBe(26);
    // A flag far away from somebody who dances.
    expect(place(strips({ 9: 8, 10: 12, 11: 8, 37: 2, 38: 3, 39: 2 }))).toBe(26);
    // Nothing, a cloud, two people at two sides.
    expect([strips({}), strips({ 30: 1 }), strips({ 3: 6, 36: 6 })].map(place)).toEqual([null, null, null]);
  });

  it('do not mind a camera that moves evenly', () => {
    const pan = Array.from({ length: 40 }, (_, i): Glimpse => ({ sharp: 20, change: 6, x: i && 0.03, y: 0 }));
    const { scores } = worthOf(pan.map((p, i) => (i === 20 ? { ...p, x: -0.05 } : p)), 8, 0.25)!;
    expect(scores[4]).toBeGreaterThan(95);
    expect(scores[10]).toBeLessThan(80);
  });
});
