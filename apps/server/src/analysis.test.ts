import type { AnalysisKind, Asset, Job } from '@cutroom/core';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { pickCuts } from './scenes';
import { createServices, type MediaServices } from './services';
import { beep, make, numbered, tempDir, testConfig, until } from './testing';
import { song, writeSong } from './testingSong';
import { speech } from './testingVoice';

const dir = tempDir('analysis');
let services: MediaServices;
let projectId: string;

beforeAll(async () => {
  services = await createServices(testConfig(join(dir, 'data')));
  await services.open();
  projectId = (await services.projects.create({ name: 'Test', kind: 'clip' })).project.id;
});
afterAll(() => services.close());

const upload = async (path: string): Promise<Asset> => (await services.intake.upload(projectId, createReadStream(path), { name: path.split('/').at(-1)! })).assets[0]!;
const ended = (job: Job) => until(() => (isFinished(services.jobs.get(job.id)!.status) ? services.jobs.get(job.id) : null), job.title);
async function analyze(asset: Asset, ...what: AnalysisKind[]): Promise<{ job: Job; asset: Asset }> {
  const job = await ended(await services.analyzer.start(projectId, asset.id, what));
  return { job, asset: await services.media.asset(projectId, asset.id) };
}

describe('on request', () => {
  it('finds the cuts of a film, and waits for an import that is still running', async () => {
    // Four shots with movement inside each: a pan, a zooming pattern, a second pan, and moving noise.
    const shots = ['testsrc2=s=320x180:r=30:d=1.2,scroll=horizontal=0.02', 'mandelbrot=s=320x180:r=30,trim=duration=0.9', "gradients=s=320x180:r=30:d=1.5:c0=blue:c1=white:x0=0:y0=0:x1=320:y1=180", 'testsrc=s=320x180:r=30:d=1'];
    const film = make(join(dir, 'film.mp4'), ...shots.flatMap((shot) => ['-f', 'lavfi', '-i', shot]), '-filter_complex', `${shots.map((_, i) => `[${i}]setsar=1,format=yuv420p[v${i}]`).join(';')};${shots.map((_, i) => `[v${i}]`).join('')}concat=n=4`, '-c:v', 'libx264');
    const { job, asset } = await analyze(await upload(film), 'scenes');
    expect(job).toMatchObject({ kind: 'analyze', status: 'done', title: 'Finding cuts in "film.mp4"' });
    expect(asset.scenes).toHaveLength(3);
    [1.2, 2.1, 3.6].forEach((time, i) => expect(asset.scenes![i]).toBeCloseTo(time, 2));
  });

  it('listens for pauses, loudness and the beat', async () => {
    const click = make(join(dir, 'click.wav'), '-f', 'lavfi', '-i', "aevalsrc='0.8*exp(-240*mod(t-0.25,0.5))*sin(2*PI*1500*mod(t-0.25,0.5))*gte(t,0.25)':s=48000:d=12");
    const { job, asset } = await analyze(await upload(click), 'silence', 'loudness', 'beats');
    expect(job.status).toBe('done');
    expect(asset.bpm).toBeCloseTo(120, 0);
    expect(asset.beats!.length).toBeGreaterThanOrEqual(23);
    expect(asset.loudness).toBeLessThan(-10);
    expect(asset.silences).toBeInstanceOf(Array);
    expect(asset.voiced).toBe(0);
  });

  it('finds what sounds alike in music, and its beats on the way', async () => {
    const { job, asset } = await analyze(await upload(writeSong(join(dir, 'song.wav'), song('AAB'))), 'repeats');
    expect(job).toMatchObject({ status: 'done', title: 'Finding what sounds alike in "song.wav"' });
    expect(asset.bpm).toBeCloseTo(112, 0);
    expect(asset.repeats).toMatchObject({ bar: 4 });
    expect(asset.repeats!.places.some((p) => p.likeness > 0.95)).toBe(true);
    const long = await services.media.asset(projectId, asset.id);
    expect(JSON.stringify(long.repeats).length).toBeLessThan(30_000);
  });

  it('listens to how a voice was recorded', async () => {
    const { job, asset } = await analyze(await upload(writeSong(join(dir, 'phone.wav'), speech({ hiss: -50, hum: { hz: 60, level: -45 } }))), 'voice');
    expect(job).toMatchObject({ status: 'done', title: 'Listening to the voice in "phone.wav"' });
    expect(asset.voice).toMatchObject({ hum: { hz: expect.closeTo(60, 1) }, rumble: -99, room: -99 });
    expect(asset.voice!.noise.at(-1)).toBeCloseTo(-50, -0.5);
    expect(asset.loudness).toBeLessThan(-10);
    expect(JSON.stringify(asset.voice).length).toBeLessThan(400);
  });

  it('finds the passages that are louder than the rest, once somebody has listened to what is said', async () => {
    const voice = await upload(make(join(dir, 'loud.wav'), '-f', 'lavfi', '-i', "aevalsrc='(0.1+0.1*between(t,4,6))*sin(2*PI*440*t)*lt(mod(t,2),1.6)':s=48000:d=12"));
    const unknown = await analyze(voice, 'levels');
    expect(unknown).toMatchObject({ job: { status: 'done', title: 'Finding loud and quiet passages in "loud.wav"', message: expect.stringMatching(/^Nobody has listened/) } });
    expect(unknown.asset).not.toHaveProperty('levels');
    const words = Array.from({ length: 6 }, (_, i) => [0, 0.4, 0.8, 1.2].map((at) => ({ text: at === 1.2 ? 'said.' : 'words', start: 2 * i + at, end: 2 * i + at + 0.4 }))).flat();
    await services.media.setTranscript(projectId, voice.id, { assetId: voice.id, language: 'en', provider: 'test', words });
    const { asset } = await analyze(voice, 'levels');
    expect(asset.levels).toEqual([{ from: 0, to: 3.65, by: 0 }, { from: 3.95, to: 5.65, by: expect.closeTo(-6, 0) }, { from: 5.95, to: 11.6, by: 0 }]);
  });

  it('says when there is nothing to find', async () => {
    const quiet = await analyze(await upload(make(join(dir, 'tone.wav'), ...beep(0, 6))), 'beats');
    expect(quiet).toMatchObject({ job: { status: 'done', message: 'No steady beat was found.' }, asset: { beats: [] } });
    expect(quiet.asset).not.toHaveProperty('bpm');
    const mute = await upload(make(join(dir, 'mute.mp4'), ...numbered(10), '-c:v', 'libx264'));
    await expect(services.analyzer.start(projectId, mute.id, ['silence'])).rejects.toMatchObject({ code: 'invalid', message: '"mute.mp4" has no sound to listen to.' });
    const sound = await upload(make(join(dir, 'song.mp3'), ...beep(0, 1)));
    await expect(services.analyzer.start(projectId, sound.id, ['scenes'])).rejects.toMatchObject({ code: 'invalid', message: expect.stringMatching(/not a video/) });
  });
});

describe('cuts', () => {
  const at = (changes: number[]) => pickCuts(changes, changes.map((_, i) => i / 10));

  it('are single jumps, not movement', () => {
    const still = (n: number, level = 1) => Array.from({ length: n }, () => level);
    expect(at([0, ...still(9), 60, ...still(9)])).toEqual([1]);
    // A fast pan changes every frame a lot.
    expect(at([0, ...still(9, 25), ...still(9, 28)])).toEqual([]);
    // A flash is two jumps next to each other, but only one shot can start there.
    expect(at([0, ...still(9), 70, 70, ...still(9)])).toEqual([1]);
    // Too small to be a new shot.
    expect(at([0, ...still(9, 0.1), 8, ...still(9, 0.1)])).toEqual([]);
    expect(at([])).toEqual([]);
  });
});
