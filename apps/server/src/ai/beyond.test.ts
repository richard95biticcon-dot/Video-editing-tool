import type { Asset, Estimate, GenerateRequest } from '@cutroom/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inspect, levels, make, numbered, pixel, tempDir } from '../testing';
import { openLab, samples, type Lab } from './testing';

/** Painting around a film, and taking something out of it. */
let lab: Lab;
/** Two seconds of thirty pictures, each a little lighter than the one before, under a tone. */
let film: Asset;
let kitchen: Asset;

beforeAll(async () => {
  lab = await openLab({ keys: ['fal'] });
  const folder = tempDir('beyond');
  film = await lab.add(make(`${folder}/film.mp4`, ...numbered(60, 30, '640x360'), '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2.4', '-c:v', 'libx264', '-crf', '8', '-c:a', 'aac'), { kind: 'video' });
  kitchen = await lab.add(samples.clip(folder, 8), { kind: 'video', name: 'Kitchen.mp4' });
});
afterAll(() => lab.close());
afterEach(() => void (lab.mock.seen.length = 0));

const sent = () => lab.mock.seen.filter((s) => s.what.startsWith('POST /fal/queue/')).map(({ what, body }) => ({ to: what.slice('POST /fal/queue/'.length), ...(body as Record<string, unknown>) }));
async function made(request: Omit<GenerateRequest, 'projectId'>): Promise<{ asset: Asset; path: string }> {
  const { job, asset } = await lab.generate({ approvedUsd: 100, ...request });
  expect((await lab.ended(job.id)).error).toBeUndefined();
  return { asset: await lab.ready(asset.id), path: await lab.services.media.file(lab.projectId, asset.id, 'original') };
}
const soundsIn = async (path: string) => (await inspect<{ streams: object[] }>(['-select_streams', 'a', '-show_entries', 'stream=codec_name', '-i', path])).streams.length;

describe('painting around a film', () => {
  it.each<[string, object, object]>([
    ['fal/ray-3.2-reframe', { prompt: 'More of the same wall' }, { to: 'luma/agent/ray/v3.2/reframe', prompt: 'More of the same wall', aspect_ratio: '9:16', resolution: '540p' }],
    ['fal/ltx-2.3-reframe', {}, { to: 'fal-ai/ltx-2.3/reframe', aspect_ratio: '9:16', resolution: '720p' }],
  ])('keeps every picture and the sound with %s, whatever the service does with the sound', async (modelId, words, fields) => {
    const { asset, path } = await made({ capability: 'outpaint-video', modelId, inputs: { video: film.id }, params: { resolution: '540p' }, ...words });
    expect(sent()).toEqual([{ ...fields, video_url: expect.stringContaining('/fal/stored/') }]);
    expect(asset).toMatchObject({ name: 'film wider', width: 180, height: 320, hasAudio: true });
    // The middle shows the film, picture for picture.
    const shown = levels(path, '-ss', '0');
    expect(shown).toHaveLength(60);
    for (const n of [0, 1, 29, 59]) expect(pixel(path, 90, 160, n)[0] - pixel(path, 90, 160, 0)[0]).toBeCloseTo(3.5 * n, -1);
    expect(await soundsIn(path)).toBe(1);
  });

  it('works for a film without sound', async () => {
    const silent = await lab.add(make(`${tempDir('silent')}/silent.mp4`, ...numbered(30, 30, '640x360'), '-c:v', 'libx264'), { kind: 'video' });
    const { asset, path } = await made({ capability: 'outpaint-video', inputs: { video: silent.id }, prompt: 'More wall' });
    expect(asset).toMatchObject({ hasAudio: false, duration: 1 });
    expect(await soundsIn(path)).toBe(0);
  });

  it('costs nothing where nothing would be painted', async () => {
    const ask = (aspect: string) => lab.api<Estimate>('POST', '/ai/estimate', { projectId: lab.projectId, capability: 'outpaint-video', inputs: { video: film.id }, prompt: 'More wall', params: { aspect } });
    await expect(ask('16:9')).rejects.toThrow(/is 16:9 already, so there is nothing to paint around it/);
    expect((await ask('21:9')).usd).toBeGreaterThan(0);
  });
});

describe('taking something out of a film', () => {
  const out = (more: object) => made({ capability: 'erase-from-video', inputs: { video: kitchen.id }, params: { from: 1, to: 5 }, ...more });

  it('names the thing and nothing else', async () => {
    const { asset } = await out({ prompt: 'Remove the cup.' });
    expect(sent()).toEqual([{ to: 'bria/bria_video_eraser/erase/prompt', prompt: 'cup', video_url: expect.any(String), preserve_audio: true, auto_trim: false, output_container_and_codec: 'mp4_h264' }]);
    expect(asset).toMatchObject({ name: 'Kitchen cleared', width: 1280, height: 720, duration: 4, hasAudio: true });
  });

  it('says where in pixels of what was sent, and what stays', async () => {
    const { path } = await out({ modelId: 'fal/bria-video-eraser-points', params: { from: 1, to: 5, points: '0.5,0.25; -1,1' } });
    expect(sent()[0]).toMatchObject({ to: 'bria/bria_video_eraser/erase/keypoints', keypoints: ["{'x': 640, 'y': 180, 'type': 'positive'}", "{'x': 1279, 'y': 719, 'type': 'negative'}"] });
    const [red, green, blue] = pixel(path, 640, 180, 5);
    expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThan(12);
  });

  it('gives five seconds back when five are sent', async () => {
    const { asset } = await out({ prompt: 'cup', params: { from: 1, to: 6 } });
    expect(sent()[0]).toMatchObject({ auto_trim: true });
    expect(asset.duration).toBeCloseTo(5, 1);
  });

  it('takes the one that draws everything anew for more than that', async () => {
    const { model, usd } = await lab.api<Estimate>('POST', '/ai/estimate', { projectId: lab.projectId, capability: 'erase-from-video', inputs: { video: kitchen.id }, prompt: 'the cup', params: { from: 1, to: 7 } });
    expect(model.id).toBe('fal/kling-v4-erase');
    expect(usd).toBeCloseTo(12 * 0.141);
    await out({ prompt: 'Please remove the cup!', params: { from: 1, to: 7 } });
    expect(sent()[0]).toMatchObject({ to: 'kling/v4/video-to-video/edit', prompt: 'In @Video1: Remove the cup. Fill the place with what is behind it, and change nothing else.', keep_audio: true });
  });
});
