/** What a picture says about where words can stand on it, read from real files. */
import type { Asset } from '@cutroom/core';
import { createReadStream, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { createServices, type MediaServices } from './services';
import { make, numbered, tempDir, testConfig, until } from './testing';

const dir = tempDir('tones');
let services: MediaServices;
let projectId: string;

beforeAll(async () => {
  services = await createServices(testConfig(join(dir, 'data')));
  await services.open();
  projectId = (await services.projects.create({ name: 'Test', kind: 'ad' })).project.id;
});
afterAll(() => services.close());

const settled = () => until(() => services.jobs.list(projectId).every((job) => isFinished(job.status)), 'all imports to end', 25_000);
async function add(name: string, ...from: string[]): Promise<Asset> {
  const path = make(join(dir, name), ...from);
  const { assets: [asset] } = await services.intake.upload(projectId, createReadStream(path), { name });
  await settled();
  return services.media.asset(projectId, asset!.id);
}

const bottle = 'drawbox=x=160:y=60:w=80:h=280:c=0x183c2e:t=fill';

describe('a picture that comes in', () => {
  it('says what it shows and on what ground it stands', async () => {
    const { tones } = await add('packshot.jpg', '-f', 'lavfi', '-i', `color=c=0xe8e4d8:s=400x400,${bottle}`, '-frames:v', '1', '-q:v', '2');
    expect(tones!.ground).toMatch(/^#e[5-9a-b]e[1-7]d[5-9a-b]$/i);
    const { x, y, width, height } = tones!.subject!;
    for (const [is, should] of [[x, 0.4], [y, 0.15], [width, 0.2], [height, 0.7]] as const) expect(is).toBeCloseTo(should, 1);
  });

  it('gives its ground so exactly that a card in this colour goes on where the photo ends', async () => {
    const flat = 'color=c=0xede9de:s=1600x1600,format=yuvj420p';
    const { tones } = await add('flat.jpg', '-f', 'lavfi', '-i', flat, '-frames:v', '1', '-q:v', '2');
    const shown = readFileSync(make(join(dir, 'flat.rgb'), '-i', join(dir, 'flat.jpg'), '-vf', 'format=gbrp,format=rgb24,crop=1:1', '-f', 'rawvideo'));
    expect(tones!.ground).toBe(`#${shown.toString('hex')}`);
  });

  it('that is see-through has no ground, only what it shows', async () => {
    const { hasAlpha, tones } = await add('cutout.png', '-f', 'lavfi', '-i', `color=c=black@0:s=400x400,format=rgba,drawbox=x=160:y=60:w=80:h=280:c=0x183c2e@1:t=fill:replace=1`, '-frames:v', '1');
    expect(hasAlpha).toBe(true);
    expect(tones!.ground).toBeUndefined();
    expect(tones!.subject!.width).toBeCloseTo(0.2, 1);
  });

  it('full of things has no plain ground, and a film has nothing of it', async () => {
    expect((await add('photo.jpg', '-f', 'lavfi', '-i', 'mandelbrot=s=400x400', '-frames:v', '1')).tones?.ground).toBeUndefined();
    expect((await add('film.mp4', ...numbered(20), '-c:v', 'libx264')).tones).toBeUndefined();
  });
});

it('is measured later for a picture that was there before', async () => {
  const { id, tones } = await add('older.jpg', '-f', 'lavfi', '-i', `color=c=0xffffff:s=400x400,${bottle}`, '-frames:v', '1', '-q:v', '2');
  await services.library.change(projectId, id, (r) => void delete r.asset.tones);
  expect((await services.media.asset(projectId, id)).tones).toBeUndefined();
  await services.projects.open(projectId);
  expect(await until(async () => (await services.media.asset(projectId, id)).tones, 'the colours of the picture')).toEqual(tones);
});
