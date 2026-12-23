/** Moving pictures with holes: WebP, which has to be taken apart first, and GIF and PNG beside it. */
import type { Asset } from '@cutroom/core';
import { copyFileSync, createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { probe } from './probe';
import { createServices, type MediaServices } from './services';
import { sniff } from './sniff';
import { make, pixel, tempDir, testConfig, testFfmpeg, times, until } from './testing';
import { movingFacts, withFrames } from './webp';

const dir = tempDir('webp');
const at = (name: string) => join(dir, name);

const RED = make(at('red.webp'), '-f', 'lavfi', '-i', 'color=red:s=64x32,format=rgba', '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '1');
/** Green, with a hole where its left half would be. */
const HALF = make(at('half.webp'), '-f', 'lavfi', '-i', "color=lime:s=16x16,format=rgba,geq=r=0:g=255:b=0:a='255*gte(X,8)'", '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '1');

interface Part {
  file: string;
  size: [number, number];
  place?: [number, number];
  ms: number;
  replaces?: boolean;
  clears?: boolean;
}

const u24 = (...values: number[]) => Buffer.concat(values.map((v) => Buffer.from([v & 255, (v >> 8) & 255, v >> 16])));
const chunk = (type: string, body: Buffer) => {
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  return Buffer.concat([Buffer.from(type, 'latin1'), size, body, Buffer.alloc(body.length & 1)]);
};
/** What a file with one picture says about that picture, without the summary at its start. */
function pictureOf(file: string): Buffer {
  const bytes = readFileSync(file);
  const from = bytes.toString('latin1', 12, 16) === 'VP8X' ? 30 : 12;
  return bytes.subarray(from);
}
/** Puts single pictures together the way programs for moving ones do. */
function moving(name: string, [width, height]: [number, number], parts: Part[]): string {
  const frames = parts.map(({ file, size: [w, h], place: [x, y] = [0, 0], ms, replaces, clears }) => chunk('ANMF', Buffer.concat([u24(x / 2, y / 2, w - 1, h - 1, ms), Buffer.from([(replaces ? 2 : 0) | (clears ? 1 : 0)]), pictureOf(file)])));
  const body = Buffer.concat([Buffer.from('WEBP'), chunk('VP8X', Buffer.concat([Buffer.from([0x12, 0, 0, 0]), u24(width - 1, height - 1)])), chunk('ANIM', Buffer.alloc(6)), ...frames]);
  const head = Buffer.alloc(8);
  head.write('RIFF');
  head.writeUInt32LE(body.length, 4);
  writeFileSync(at(name), Buffer.concat([head, body]));
  return at(name);
}

const covered: Part[] = [
  { file: RED, size: [64, 32], ms: 100 },
  { file: HALF, size: [16, 16], place: [8, 8], ms: 200, clears: true },
  { file: HALF, size: [16, 16], place: [32, 8], ms: 300, replaces: true },
];
/** The pictures of a file as they are handed on. */
async function taken(path: string): Promise<string> {
  const kept = `${path}.png`;
  await withFrames(path, testFfmpeg, async (png) => copyFileSync(png, kept));
  return kept;
}

describe('a moving WebP', () => {
  it('is known by its content, with its size, its times and that it goes round', async () => {
    const path = moving('covered.webp', [64, 32], covered);
    expect(await sniff(path)).toEqual({ type: 'media' });
    expect(await probe(testFfmpeg, path)).toMatchObject({ kind: 'video', ext: 'webp', mime: 'image/webp', duration: 0.6, fps: 5, loops: true, playable: false, audio: [], video: { width: 64, height: 32, mayBeClear: true } });
    expect(await movingFacts(RED)).toBeNull();
    expect(await sniff(RED)).toMatchObject({ type: 'still', format: 'webp' });
  });

  it('keeps when each picture comes, what it covers, what it replaces and what is gone after it', async () => {
    const png = await taken(moving('covered.webp', [64, 32], covered));
    expect(await times(png)).toEqual([0, 0.1, 0.3]);
    expect(await probe(testFfmpeg, png)).toMatchObject({ kind: 'video', duration: 0.6, loops: true });
    const [red, green] = [[255, 0, 0, 255], [0, 255, 0, 255]];
    expect([pixel(png, 10, 10, 0), pixel(png, 40, 10, 0)]).toEqual([red, red]);
    expect([pixel(png, 10, 10, 1), pixel(png, 20, 10, 1), pixel(png, 40, 10, 1)], 'the red shows through the hole').toEqual([red, green, red]);
    expect([pixel(png, 60, 30, 2), pixel(png, 44, 10, 2)]).toEqual([red, green]);
    expect([pixel(png, 20, 10, 2)[3], pixel(png, 34, 10, 2)[3]], 'what was cleared, and the hole that replaced the red').toEqual([0, 0]);
  });

  it('that starts in the middle of its frame is see-through around that', async () => {
    const png = await taken(moving('inner.webp', [64, 32], [{ file: HALF, size: [16, 16], place: [24, 8], ms: 5 }, { file: RED, size: [64, 32], ms: 80 }]));
    expect(pixel(png, 2, 2, 0)[3]).toBe(0);
    expect(pixel(png, 36, 12, 0)).toEqual([0, 255, 0, 255]);
    expect(await times(png), 'browsers show a picture without a time for a tenth of a second').toEqual([0, 0.1]);
  });

  it('with one picture is a still', async () => {
    const path = moving('one.webp', [64, 32], [covered[0]!]);
    expect(await probe(testFfmpeg, path)).toMatchObject({ kind: 'image', duration: 0, playable: false });
    expect(await probe(testFfmpeg, path)).not.toHaveProperty('loops');
    expect(await sniff(await taken(path))).toMatchObject({ type: 'still', format: 'png' });
  });

  it('that was cut short shows what is there, and a damaged one says so', async () => {
    const whole = readFileSync(moving('covered.webp', [64, 32], covered));
    writeFileSync(at('short.webp'), whole.subarray(0, whole.length - 12));
    expect(await movingFacts(at('short.webp'))).toMatchObject({ duration: 0.3 });
    await expect(movingFacts(moving('outside.webp', [32, 32], [{ file: RED, size: [64, 32], ms: 100 }]))).rejects.toThrow('This moving picture is damaged.');
    writeFileSync(at('empty.webp'), whole.subarray(0, 44));
    await expect(movingFacts(at('empty.webp'))).rejects.toThrow('damaged');
    const broken = Buffer.from(whole);
    broken.fill(0, broken.indexOf('VP8L') + 8, broken.indexOf('VP8L') + 30);
    writeFileSync(at('broken.webp'), broken);
    await expect(taken(at('broken.webp'))).rejects.toThrow();
  });
});

describe('dropped into a project', () => {
  let services: MediaServices;
  let projectId: string;
  beforeAll(async () => {
    services = await createServices(testConfig(join(dir, 'data')));
    await services.open();
    projectId = (await services.projects.create({ name: 'Test', kind: 'edit' })).project.id;
  });
  afterAll(() => services.close());

  /** A green square that wanders over nothing. */
  const wander = ['-f', 'lavfi', '-i', "color=black:s=64x48:r=10:d=0.8,format=rgba,geq=r=0:g=255:b=0:a='255*between(X-4*N,4,19)*between(Y,16,31)'"];

  it.each<[name: string, make: () => string]>([
    ['wave.gif', () => make(at('wave.gif'), ...wander, '-filter_complex', '[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128', '-loop', '0')],
    ['wave.png', () => make(at('wave.png'), ...wander, '-c:v', 'apng', '-plays', '0', '-f', 'apng')],
    ['wave.webp', () => moving('wave.webp', [64, 48], [{ file: RED, size: [64, 32], ms: 100, clears: true }, { file: HALF, size: [16, 16], place: [16, 16], ms: 600 }, { file: RED, size: [64, 32], ms: 100 }])],
  ])('%s goes round and stays see-through', async (name, source) => {
    const { assets: [first] } = await services.intake.upload(projectId, createReadStream(source()), { name });
    await until(() => services.jobs.list(projectId).every((job) => isFinished(job.status)), 'the import to end', 25_000);
    const asset: Asset = await services.media.asset(projectId, first!.id);
    expect(asset).toMatchObject({ kind: 'video', status: 'ready', loops: true, hasAlpha: true, width: 64, height: 48, duration: expect.closeTo(0.8), files: { proxy: expect.any(String), mezzanine: expect.any(String), matte: expect.any(String) } });
    expect(asset.error).toBeUndefined();
    const [matte, colour] = [await services.media.file(projectId, asset.id, 'matte'), await services.media.file(projectId, asset.id, 'mezzanine')];
    const inside = name === 'wave.webp' ? 28 : 16;
    expect(pixel(matte, inside, 24, 1)[0], 'solid').toBeGreaterThan(235);
    expect(pixel(matte, 60, 4, 1)[0], 'see-through').toBeLessThan(20);
    expect(pixel(colour, inside, 24, 1)[1]).toBeGreaterThan(200);
  });
});
