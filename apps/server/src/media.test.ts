/** The media service as the AI half uses it: results that arrive, and copies that go out. */
import type { Asset } from '@cutroom/core';
import { createReadStream, existsSync, readdirSync, readFileSync, utimesSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { createSafeFetch } from './net';
import { createServices, type MediaServices } from './services';
import { beep, levels, make, numbered, oriented, pixel, tempDir, testConfig, times, until } from './testing';

const dir = tempDir('media');
const at = (name: string) => join(dir, name);
let services: MediaServices;
let web: Server;
let answer: RequestListener;
let site: string;
let projectId: string;

beforeAll(async () => {
  web = createServer((request, response) => answer(request, response));
  await new Promise<void>((ready) => web.listen(0, '127.0.0.1', ready));
  const host = `127.0.0.1:${(web.address() as AddressInfo).port}`;
  site = `http://${host}`;
  services = await createServices(testConfig(at('data')), { fetch: createSafeFetch({ allow: () => [host] }) });
  await services.open();
  projectId = (await services.projects.create({ name: 'Test', kind: 'ad' })).project.id;
});
afterAll(async () => {
  web.close();
  await services.close();
});

const settled = () => until(() => services.jobs.list(projectId).every((job) => isFinished(job.status)), 'all imports to end', 25_000);
async function add(path: string): Promise<Asset> {
  const { assets: [asset], skipped } = await services.intake.upload(projectId, createReadStream(path), { name: path.split('/').at(-1)! });
  expect(skipped).toEqual([]);
  return asset!;
}

describe('a result', () => {
  const reserve = () => services.media.reserve(projectId, { kind: 'video', name: 'Hook 1', width: 1080, height: 1920, role: 'broll' });

  it('is shown while it is made, and becomes ordinary media when it arrives', async () => {
    const asset = await reserve();
    expect(asset).toMatchObject({ status: 'processing', files: {}, name: 'Hook 1' });
    expect((await services.projects.open(projectId)).project.assets).toHaveProperty(asset.id);
    const file = make(at('made.mp4'), ...numbered(20), '-c:v', 'libx264');
    await services.media.fulfil(projectId, asset.id, { path: file }, { ai: { provider: 'fal', model: 'test', capability: 'text-to-video' } });
    await settled();
    expect(await services.media.asset(projectId, asset.id)).toMatchObject({ status: 'ready', name: 'Hook 1', role: 'broll', width: 160, height: 120, ai: { model: 'test' }, files: { proxy: expect.any(String) } });
    expect(existsSync(file)).toBe(true);
    // Delivered twice, because the job was started again just before it could note that it was done.
    await services.media.fulfil(projectId, asset.id, { path: file, move: true }, { description: 'A hook' });
    expect(await services.media.asset(projectId, asset.id)).toMatchObject({ status: 'ready', description: 'A hook' });
  });

  it('can be bytes, or a file that is moved', async () => {
    const png = make(at('made.png'), ...numbered(1), '-frames:v', '1');
    const picture = await services.media.fulfil(projectId, (await reserve()).id, { bytes: readFileSync(png), ext: 'jpg' });
    expect(picture).toMatchObject({ kind: 'image', mime: 'image/png', files: { original: expect.stringMatching(/original\.png$/) } });
    const wav = make(at('made.wav'), ...beep(0, 1));
    expect(await services.media.fulfil(projectId, (await reserve()).id, { path: wav, move: true })).toMatchObject({ kind: 'audio' });
    expect(existsSync(wav)).toBe(false);
    await settled();
  });

  it('is fetched again when the vendor is busy for a moment', async () => {
    let requests = 0;
    answer = (request, response) => {
      expect(request.headers.authorization).toBe('Key abc');
      if (++requests === 1) return void response.writeHead(503).end();
      response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(readFileSync(at('made.mp4')));
    };
    const asset = await services.media.fulfil(projectId, (await reserve()).id, { url: `${site}/result`, headers: { authorization: 'Key abc' } });
    expect(asset).toMatchObject({ kind: 'video', mime: 'video/mp4', width: 160 });
    expect(requests).toBe(2);
    await settled();
  });

  it('that is not there, or not media, fails with the reason', async () => {
    answer = (_, response) => void response.writeHead(404).end();
    const gone = await reserve();
    await expect(services.media.fulfil(projectId, gone.id, { url: `${site}/gone` })).rejects.toMatchObject({ code: 'not_found' });
    expect(await services.media.asset(projectId, gone.id)).toMatchObject({ status: 'error', error: expect.stringMatching(/no file at that address.*expired/) });
    const wrong = await reserve();
    await expect(services.media.fulfil(projectId, wrong.id, { bytes: Buffer.from('{"error":"quota"}'), ext: 'mp4' })).rejects.toMatchObject({ code: 'unsupported' });
    expect((await services.media.asset(projectId, wrong.id)).error).toMatch(/text file/);
    expect(readdirSync(services.paths.asset(projectId, wrong.id))).toEqual(['asset.json']);
    await expect(services.media.fulfil(projectId, (await reserve()).id, { url: 'http://169.254.169.254/latest/meta-data' })).rejects.toThrow('on your own computer or network');
    expect(await services.media.fail(projectId, wrong.id, 'The vendor refused it.')).toMatchObject({ status: 'error', error: 'The vendor refused it.' });
  });
});

describe('a picture to send elsewhere', () => {
  it('is upright, small enough and of the kind that was asked for', async () => {
    const flat = make(at('flat.jpg'), '-f', 'lavfi', '-i', 'color=c=black:s=800x600,format=rgb24,drawbox=x=0:y=0:w=200:h=200:c=red:t=fill,noise=alls=40:allf=t', '-frames:v', '1', '-q:v', '2');
    const photo = await add(oriented(flat, at('photo.jpg'), 6));
    const whole = await services.media.prepare(projectId, photo.id, 'image');
    expect(whole).toMatchObject({ mime: 'image/jpeg', width: 600, height: 800, duration: 0 });
    expect(whole.sizeBytes).toBe(readFileSync(whole.path).length);
    expect(pixel(whole.path, 550, 50)[0]).toBeGreaterThan(170);
    expect(await services.media.prepare(projectId, photo.id, 'image', { maxSide: 400, type: 'png' })).toMatchObject({ mime: 'image/png', width: 300, height: 400 });
    const tight = await services.media.prepare(projectId, photo.id, 'image', { maxBytes: 20_000 });
    expect(tight.sizeBytes).toBeLessThanOrEqual(20_000);
    await expect(services.media.prepare(projectId, photo.id, 'image', { maxBytes: 200 })).rejects.toMatchObject({ code: 'too_large', status: 413 });
    await expect(services.media.prepare(projectId, photo.id, 'audio')).rejects.toMatchObject({ code: 'invalid', message: '"photo.jpg" has no sound.' });
  });

  it('keeps its transparency as PNG, and goes on white as JPEG', async () => {
    const cut = await add(make(at('cut.png'), '-f', 'lavfi', '-i', "color=c=0x2060c0:s=200x100,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(X,100),255,0)'", '-frames:v', '1'));
    await settled();
    const png = await services.media.prepare(projectId, cut.id, 'image');
    expect([png.mime, pixel(png.path, 50, 50)[3], pixel(png.path, 150, 50)[3]]).toEqual(['image/png', 255, 0]);
    const jpeg = await services.media.prepare(projectId, cut.id, 'image', { type: 'jpg' });
    expect(Math.min(...pixel(jpeg.path, 150, 50))).toBeGreaterThan(250);
    expect(Math.abs(pixel(jpeg.path, 50, 50)[2] - 0xc0)).toBeLessThanOrEqual(6);
  });

  it('can be a moment of a video', async () => {
    const film = await add(make(at('film.mp4'), ...numbered(60), ...beep(0), '-c:v', 'libx264', '-c:a', 'aac'));
    const still = await services.media.prepare(projectId, film.id, 'image', { from: 1.5 });
    expect(still).toMatchObject({ mime: 'image/jpeg', width: 160, height: 120 });
    expect(Math.abs(pixel(still.path, 80, 60)[0] - ((20 + 3 * 45 - 16) * 255) / 219)).toBeLessThanOrEqual(4);
  });

  it('of HDR footage waits for the copy with ordinary colours', async () => {
    const code = Math.round(64 + 876 * 0.58);
    const hdr = await add(make(at('hdr.mp4'), '-f', 'lavfi', '-i', `nullsrc=s=640x360:r=30:d=1,format=yuv420p10le,geq=lum=${code}:cb=512:cr=512`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc'));
    expect(hdr.status).toBe('processing');
    // White paper, which would come out as a mid grey without the conversion.
    expect(pixel((await services.media.prepare(projectId, hdr.id, 'image')).path, 300, 200)[0]).toBeGreaterThan(205);
  });

  it('is made once, and cleaned up when nobody has asked for it for a day', async () => {
    const photo = await add(make(at('again.png'), ...numbered(1), '-frames:v', '1'));
    const [first, second] = [await services.media.prepare(projectId, photo.id, 'image'), await services.media.prepare(projectId, photo.id, 'image')];
    expect(second).toEqual(first);
    const { Preparer } = await import('./prepare');
    const preparer = new Preparer(services.ffmpeg, services.pool);
    await preparer.tidy(services.paths.asset(projectId, photo.id));
    expect(existsSync(first.path)).toBe(true);
    utimesSync(first.path, new Date(), new Date(Date.now() - 2 * 86_400_000));
    await preparer.tidy(services.paths.asset(projectId, photo.id));
    expect(existsSync(first.path)).toBe(false);
  });
});

describe('sound and video to send elsewhere', () => {
  let film: Asset;
  beforeAll(async () => {
    film = await add(make(at('talk.mp4'), ...numbered(75, 30, '640x360'), ...beep(1, 2.5), '-c:v', 'libx264', '-c:a', 'aac'));
    await settled();
  });

  it('is mono 16 kHz, whole or in part', async () => {
    const whole = await services.media.prepare(projectId, film.id, 'audio');
    expect(whole).toMatchObject({ mime: 'audio/mpeg' });
    expect(whole.duration).toBeCloseTo(2.5, 0);
    const part = await services.media.prepare(projectId, film.id, 'audio', { type: 'wav', from: 0.9, to: 1.4 });
    expect(part).toMatchObject({ mime: 'audio/wav', duration: 0.5, sizeBytes: expect.closeTo(0.5 * 32_000, -3) });
    // The beep starts a tenth of a second into this piece.
    const samples = new Int16Array(readFileSync(part.path).buffer.slice(78));
    expect(samples.findIndex((v) => Math.abs(v) > 2000) / 16_000).toBeCloseTo(0.1, 1);
  });

  it('is MP4 with sound, cut and squeezed as asked', async () => {
    const part = await services.media.prepare(projectId, film.id, 'video', { from: 0.5, to: 1.5, maxSide: 320 });
    expect(part).toMatchObject({ mime: 'video/mp4', width: 320, height: 180 });
    expect(part.duration).toBeCloseTo(1, 1);
    expect(await times(part.path)).toHaveLength(30);
    expect(Math.abs(levels(part.path)[0]! - ((20 + 3 * 15 - 16) * 255) / 219)).toBeLessThanOrEqual(3);
    const noisy = await add(make(at('noisy.mp4'), '-f', 'lavfi', '-i', 'color=gray:s=640x360:r=30:d=2,noise=alls=80:allf=t', '-c:v', 'libx264', '-preset', 'ultrafast'));
    await settled();
    const small = await services.media.prepare(projectId, noisy.id, 'video', { maxBytes: 400_000 });
    expect(small.sizeBytes).toBeLessThanOrEqual(400_000);
    await expect(services.media.prepare(projectId, noisy.id, 'video', { maxBytes: 5_000 })).rejects.toMatchObject({ code: 'too_large' });
  });
});

describe('files', () => {
  it('that are not there are said to be missing', async () => {
    const photo = await add(make(at('one.png'), ...numbered(1), '-frames:v', '1'));
    await expect(services.media.file(projectId, photo.id, 'matte')).rejects.toMatchObject({ code: 'not_found', status: 404 });
    await expect(services.media.asset(projectId, 'ast_unknown001')).rejects.toMatchObject({ code: 'not_found' });
    expect(await services.media.transcript(projectId, photo.id)).toBeNull();
  });
});
