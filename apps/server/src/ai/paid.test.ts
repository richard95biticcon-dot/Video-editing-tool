import type { Asset, GenerateRequest, Job, Settings } from '@cutroom/core';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { make, tempDir, until } from '../testing';
import { KEYS, SECRET, openLab, samples, type Lab } from './testing';

let lab: Lab;
let picture: Asset;
let voice: Asset;
const logs = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeAll(async () => {
  lab = await openLab();
  const folder = tempDir('paid');
  picture = await lab.add(samples.picture(folder), { kind: 'image', name: 'Pan.png' });
  voice = await lab.add(samples.sound(folder, 6), { kind: 'audio', name: 'Voice.mp3', role: 'voiceover' });
});
afterAll(() => lab.close());
afterEach(() => void (lab.mock.seen.length = 0));

/** $0.20 at fal, which needs no confirmation. */
const film = (prompt: string): Omit<GenerateRequest, 'projectId'> => ({ capability: 'text-to-video', modelId: 'fal/h3-max-turbo-text-to-video', prompt });
const FAL = /^POST \/fal\/queue\//;
const accepted = (match: RegExp) => lab.mock.seen.filter((s) => match.test(s.what) && s.status === 200).length;
const charges = async (jobId: string) => (await lab.spend()).entries.filter((e) => e.jobId === jobId);
/** The entry in the library follows the end of its job a moment later. */
const lost = (assetId: string) => until(async () => { const asset = await lab.asset(assetId); return asset.status === 'error' ? asset : null; }, 'the entry to say what happened');
const make1 = async (request: Omit<GenerateRequest, 'projectId'>) => {
  const { job, asset } = await lab.generate(request);
  return { job: await lab.ended(job.id), asset };
};

describe('a generation', () => {
  it('goes from a request to a file in the library', async () => {
    const { job, asset } = await lab.generate({ ...film('Steam over a pan, slow push in'), tags: ['hook'], params: { aspect: '1:1' } });
    expect(asset).toMatchObject({ kind: 'video', status: 'processing', name: 'Clip: Steam over a pan, slow push in', role: 'broll', tags: ['hook'], description: 'Steam over a pan, slow push in' });
    expect(job).toMatchObject({ kind: 'generate', assetId: asset.id, provider: 'fal', modelId: 'fal/h3-max-turbo-text-to-video', estimateUsd: 0.2, request: { prompt: 'Steam over a pan, slow push in' } });
    expect(await lab.ended(job.id)).toMatchObject({ status: 'done', progress: 1, costUsd: 0.2 });
    const made = await lab.ready(asset.id);
    expect(made).toMatchObject({ status: 'ready', width: 180, height: 180, hasAudio: true, ai: { provider: 'fal', capability: 'text-to-video', prompt: 'Steam over a pan, slow push in', costUsd: 0.2, jobId: job.id, params: { aspect: '1:1', seconds: 5 } } });
    expect(await charges(job.id)).toMatchObject([{ usd: 0.2, exact: false, provider: 'fal', purpose: 'text-to-video', projectId: lab.projectId }]);
    expect(lab.sent(FAL)).toBe(1);
    expect(readdirSync(join(lab.dataDir, 'ai-temp'))).toEqual([]);
  });

  it('says on the job what was changed about the request', async () => {
    const { job } = await make1({ ...film('A pan'), params: { aspect: '4:5', seconds: 60 }, approvedUsd: 1 });
    expect(job.message).toBe('The shape 4:5 is not available here, so this uses 3:4. Length (seconds): this model takes 5 to 15, so this uses 15 instead of 60.');
  });
});

describe('a paid request', () => {
  it.each(['500', 'reset', 'lost', 'cut'])('is sent once, whatever happens to it (%s), and again only when a person says so', async (trouble) => {
    const { job, asset } = await make1(film(`A pan mock:${trouble}`));
    expect(job).toMatchObject({ status: 'unknown', error: { code: 'unknown', message: expect.stringContaining('may have been started and charged'), hint: expect.stringContaining('fal.ai/dashboard') } });
    expect(lab.sent(FAL)).toBe(1);
    expect((await lost(asset.id)).error).toContain('may have been started and charged');
    await lab.restart();
    expect(lab.services.jobs.get(job.id)!.status).toBe('unknown');
    expect(lab.sent(FAL)).toBe(1);
    await lab.services.jobs.retry(job.id);
    expect((await lab.ended(job.id)).status).toBe('unknown');
    expect(lab.sent(FAL)).toBe(2);
  });

  it('is not sent again when the power fails while it is on its way', async () => {
    const { job } = await lab.generate(film('A pan mock:hang'));
    await until(() => lab.sent(FAL), 'the request');
    await lab.crash();
    expect(lab.services.jobs.get(job.id)).toMatchObject({ status: 'unknown', error: { code: 'unknown' } });
    await until(() => lab.services.jobs.get(job.id)!.status === 'unknown', 'nothing more to happen');
    expect(lab.sent(FAL)).toBe(1);
  });

  it('may finish when the server closes, and is picked up at the next start', async () => {
    const { job, asset } = await lab.generate(film('A pan mock:late'));
    await until(() => lab.sent(FAL), 'the request');
    await lab.restart();
    expect((await lab.ended(job.id)).status).toBe('done');
    expect((await lab.ready(asset.id)).status).toBe('ready');
    expect(lab.sent(FAL)).toBe(1);
    expect(await charges(job.id)).toHaveLength(1);
  });

  it.each([['an orderly restart', () => lab.restart()], ['a power cut', () => lab.crash()]])('is followed further after %s while the vendor works', async (_how, again) => {
    const { job, asset } = await lab.generate(film('A pan mock:slow'));
    await until(() => lab.sent(/^GET .*\/status$/) >= 2, 'the first questions about it');
    await again();
    expect((await lab.ended(job.id)).status).toBe('done');
    await lab.ready(asset.id);
    expect(lab.sent(FAL)).toBe(1);
    expect(await charges(job.id)).toHaveLength(1);
  });

  it('is sent again when the vendor was too busy to take it', async () => {
    lab.mock.fail(FAL, 'busy', 2);
    expect((await make1(film('A pan'))).job.status).toBe('done');
    expect(lab.sent(FAL)).toBe(3);
    expect(accepted(FAL)).toBe(1);
  });

  it('is new after a clear no', async () => {
    const { job, asset } = await make1(film('A pan mock:refused'));
    expect(job).toMatchObject({ status: 'failed', error: { code: 'vendor', message: 'fal.ai refused this because of its content rules. fal.ai said: “The content could not be processed because it was flagged by a content checker.”' } });
    await lost(asset.id);
    expect(await charges(job.id)).toEqual([]);
    await lab.services.jobs.retry(job.id);
    await lab.ended(job.id);
    expect(lab.sent(FAL)).toBe(2);
  });

  it('is recognised by a vendor that can, so trying again does not pay twice', async () => {
    const HEYGEN = /^POST \/heygen\/v3\/videos$/;
    lab.mock.fail(HEYGEN, 'lost');
    const { job, asset } = await make1({ capability: 'avatar', modelId: 'heygen/avatar-6-turbo', inputs: { image: picture.id, audio: voice.id }, approvedUsd: 1 });
    expect(job).toMatchObject({ status: 'unknown', error: { hint: expect.stringContaining('Trying again today is safe') } });
    await lab.services.jobs.retry(job.id);
    expect((await lab.ended(job.id)).status).toBe('done');
    await lab.ready(asset.id);
    const [first, second] = lab.mock.seen.filter((s) => HEYGEN.test(s.what));
    expect(second!.headers.get('idempotency-key')).toBe(first!.headers.get('idempotency-key'));
    expect(second!.body).toEqual(first!.body);
    expect(await charges(job.id)).toHaveLength(1);
  });
});

describe('trouble while it is being made', () => {
  it('is waited out', async () => {
    lab.mock.fail(/\/status$/, 'broken', 6);
    expect((await make1(film('A pan'))).job.status).toBe('done');
    expect(lab.sent(FAL)).toBe(1);
  });

  it('leaves the job where it is when the key stops working, and goes on with a good one', async () => {
    const { job, asset } = await lab.generate(film('A pan mock:slow'));
    await until(() => lab.sent(/\/status$/), 'the first question about it');
    await lab.api('PUT', '/settings/keys/fal', { key: 'a-bad-key-QZXJ' });
    lab.mock.fail(/\/status$/, 'key', 1);
    expect(await lab.ended(job.id)).toMatchObject({ status: 'failed', error: { code: 'no_key' } });
    await lab.api('PUT', '/settings/keys/fal', { key: KEYS.fal });
    await lab.services.jobs.retry(job.id);
    expect((await lab.ended(job.id)).status).toBe('done');
    expect((await lab.api<Settings>('GET', '/settings')).providers.find((p) => p.id === 'fal')).not.toHaveProperty('refused');
    await lab.ready(asset.id);
    expect(lab.sent(FAL)).toBe(1);
  });

  it('gets a fresh link when the first one has expired', async () => {
    const { job, asset } = await make1(film('A pan mock:expired'));
    expect(job.status).toBe('done');
    await lab.ready(asset.id);
    expect(lab.sent(FAL)).toBe(1);
    expect(await charges(job.id)).toHaveLength(1);
  });

  it('is told apart from a result that cannot be fetched at all', async () => {
    const { job, asset } = await make1(film('A pan mock:dead'));
    expect(job).toMatchObject({ status: 'failed', error: { code: 'vendor', message: expect.stringMatching(/^fal\.ai finished this, but its file could not be used/), hint: expect.stringContaining('costs the same again') } });
    await lost(asset.id);
    expect(await charges(job.id)).toHaveLength(1);
    await lab.services.jobs.retry(job.id);
    await lab.ended(job.id);
    expect(lab.sent(FAL)).toBe(2);
    expect(await charges(job.id)).toHaveLength(2);
  });

  it('is reported when the job fails there', async () => {
    const { job } = await make1(film('A pan mock:fail'));
    expect(job).toMatchObject({ status: 'failed', error: { code: 'vendor', message: expect.stringContaining('The model stopped unexpectedly.') } });
    expect(await charges(job.id)).toEqual([]);
  });
});

describe('cancelling', () => {
  const cancelled = async (jobId: string) => {
    await lab.services.jobs.cancel(jobId);
    return lab.ended(jobId);
  };

  it('costs nothing when it had not begun there', async () => {
    const restore = lab.mock.fail(/\/status$/, { status: 200, body: { status: 'IN_QUEUE', queue_position: 3 } }, Infinity);
    const { job, asset } = await lab.generate(film('A pan'));
    await until(() => lab.services.jobs.get(job.id)!.message === 'Waiting at fal.ai, 3 ahead', 'its place in the line');
    expect((await cancelled(job.id)).status).toBe('cancelled');
    expect(lab.sent(/^PUT .*\/cancel$/)).toBe(1);
    restore();
    expect(await charges(job.id)).toEqual([]);
    await lost(asset.id);
  });

  it('is counted as paid when the vendor was already working on it', async () => {
    const { job } = await lab.generate(film('A pan mock:slow'));
    await until(() => lab.services.jobs.get(job.id)!.message === 'fal.ai is working on it', 'the work to begin');
    expect((await cancelled(job.id)).status).toBe('cancelled');
    await until(async () => (await charges(job.id)).length, 'the charge');
    expect(await charges(job.id)).toMatchObject([{ usd: 0.2, exact: false }]);
  });

  it('reaches the vendor when the request was still on its way', async () => {
    const { job } = await lab.generate(film('A pan mock:late'));
    await until(() => lab.sent(FAL), 'the request');
    expect((await cancelled(job.id)).status).toBe('cancelled');
    await until(() => lab.sent(/^PUT .*\/cancel$/), 'the word to the vendor');
    expect(lab.sent(FAL)).toBe(1);
  });

  it('sends nothing for a job that was still waiting for its turn', async () => {
    const first = [await lab.generate(film('One mock:slow')), await lab.generate(film('Two mock:slow'))];
    await until(() => lab.sent(FAL) === 2, 'both to be sent');
    const { job } = await lab.generate(film('Three'));
    await until(() => lab.services.jobs.get(job.id)!.message === 'Waiting for its turn at fal.ai', 'it to wait');
    expect((await cancelled(job.id)).status).toBe('cancelled');
    for (const { job: { id } } of first) expect((await lab.ended(id)).status).toBe('done');
    expect(lab.sent(FAL)).toBe(2);
  });
});

it('runs two at a time at fal, and everything else beside them', async () => {
  const jobs: Job[] = [];
  for (const n of [1, 2, 3, 4]) jobs.push((await lab.generate(film(`Number ${n} mock:slow`))).job);
  const other = await make1({ capability: 'sound-effect', modelId: 'elevenlabs/sound-effects-v3', prompt: 'whoosh' });
  expect(other.job.status).toBe('done');
  let most = 0;
  await until(() => {
    const now = jobs.map(({ id }) => lab.services.jobs.get(id)!);
    most = Math.max(most, now.filter((j) => j.status === 'running' && !j.message?.startsWith('Waiting for its turn')).length);
    return now.every((j) => j.status === 'done');
  }, 'all four');
  expect(most).toBe(2);
  expect(lab.sent(FAL)).toBe(4);
});

describe('limits', () => {
  afterEach(() => lab.api('PUT', '/settings', { monthlyBudget: 50, askAbove: 0.25 }));

  it('ask before something is dear', async () => {
    const dear = { capability: 'text-to-video', modelId: 'fal/kling-v4-text-to-video', prompt: 'A pan', params: { seconds: 4 } } as const;
    await expect(lab.generate(dear)).rejects.toMatchObject({ code: 'conflict', message: 'This costs about $0.94, and nobody has agreed to that yet.' });
    await expect(lab.generate({ ...dear, approvedUsd: 0.5 })).rejects.toMatchObject({ code: 'conflict', message: 'This now costs about $0.94, which is more than the $0.50 you agreed to.' });
    expect(lab.sent(FAL)).toBe(0);
    expect((await make1({ ...dear, approvedUsd: 0.94 })).job.status).toBe('done');
  });

  it('refuse what would pass the monthly limit, before anything is reserved or sent', async () => {
    const { month } = await lab.spend();
    await lab.api('PUT', '/settings', { monthlyBudget: month + 0.1 });
    const files = Object.keys((await lab.services.projects.open(lab.projectId)).project.assets).length;
    expect(await lab.api('POST', '/ai/estimate', { projectId: lab.projectId, ...film('A pan') })).toMatchObject({ usd: 0.2, blocked: { code: 'budget' } });
    await expect(lab.generate({ ...film('A pan'), approvedUsd: 5 })).rejects.toMatchObject({ code: 'budget', message: expect.stringContaining('monthly limit') });
    expect(Object.keys((await lab.services.projects.open(lab.projectId)).project.assets)).toHaveLength(files);
    expect(lab.sent(FAL)).toBe(0);
    // Free things go on.
    expect((await make1({ capability: 'sound-effect', modelId: 'local/sound-effects', params: { sound: 'pop' } })).job.status).toBe('done');
  });

  it('cannot be passed by starting many at once', async () => {
    const { month } = await lab.spend();
    await lab.api('PUT', '/settings', { monthlyBudget: month + 0.65 });
    const started = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => lab.generate(film(`Hook ${i}`))));
    const good = started.flatMap((s) => (s.status === 'fulfilled' ? [s.value.job.id] : []));
    expect(good).toHaveLength(3);
    for (const id of good) expect((await lab.ended(id)).status).toBe('done');
    expect(lab.sent(FAL)).toBe(3);
  });
});

describe('what the library is told', () => {
  it('stores the words of a voiceover with their exact times', async () => {
    const { asset } = await make1({ capability: 'voiceover', modelId: 'elevenlabs/eleven_v4', prompt: '[excited] Stop scrolling. This pan is different.' });
    const { duration, hasTranscript } = await lab.ready(asset.id);
    expect(hasTranscript).toBe(true);
    const { words, provider } = (await lab.services.media.transcript(lab.projectId, asset.id))!;
    expect(provider).toBe('elevenlabs');
    expect(words.map((w) => w.text)).toEqual(['Stop', 'scrolling.', 'This', 'pan', 'is', 'different.']);
    expect(words.at(-1)!.end).toBeLessThanOrEqual(duration);
    expect(words.every((w, i) => w.end > w.start && (i === 0 || w.start >= words[i - 1]!.end))).toBe(true);
  });

  it('knows in which language a voiceover speaks', async () => {
    const { asset } = await make1({ capability: 'voiceover', modelId: 'elevenlabs/eleven_v4', prompt: '[excited] Das ist die letzte Pfanne, die du je brauchst.' });
    await lab.ready(asset.id);
    expect((await lab.services.media.transcript(lab.projectId, asset.id))!.language).toBe('de');
  });

  it('hands the words of the voice on to the film that speaks them, cut like the voice', async () => {
    await lab.services.media.setTranscript(lab.projectId, voice.id, { assetId: voice.id, language: 'en', provider: 'fal', words: [{ text: 'early', start: 0, end: 0.8 }, { text: 'across', start: 1.8, end: 2.4 }, { text: 'inside', start: 3, end: 3.5 }, { text: 'late', start: 5.2, end: 5.8 }] });
    const { asset, job } = await make1({ capability: 'avatar', modelId: 'hedra/avatar', inputs: { image: picture.id, audio: voice.id }, params: { from: 2, to: 5 }, approvedUsd: 1 });
    expect(job.status).toBe('done');
    const { duration, name, role, syntheticPerson, ai } = await lab.ready(asset.id);
    expect(duration).toBeCloseTo(3, 0);
    expect({ name, role, syntheticPerson }).toEqual({ name: 'Pan talking', role: 'talking-head', syntheticPerson: true });
    expect(ai!.sourceAssetIds).toEqual([picture.id, voice.id]);
    const { words } = (await lab.services.media.transcript(lab.projectId, asset.id))!;
    expect(words.map((w) => w.text)).toEqual(['across', 'inside']);
    expect(words[0]).toMatchObject({ start: 0, end: expect.closeTo(0.4) });
    expect(words[1]).toMatchObject({ start: 1, end: 1.5 });
  });

  it('notes the terms of what was bought', async () => {
    const { asset } = await make1({ capability: 'music', modelId: 'elevenlabs/music_v2_5', prompt: 'Warm piano', params: { seconds: 5 } });
    expect((await lab.ready(asset.id)).rights).toMatchObject({ source: 'ElevenLabs', url: 'https://elevenlabs.io/music-terms', limits: expect.stringContaining('film, TV, radio') });
  });

  it('writes down the exact price where the vendor names it', async () => {
    const { asset, job } = await make1({ capability: 'avatar', modelId: 'hedra/avatar', inputs: { image: picture.id, audio: voice.id }, approvedUsd: 1 });
    const [charge] = await charges(job.id);
    expect(charge).toMatchObject({ exact: true, provider: 'hedra' });
    expect(job.costUsd).toBe(charge!.usd);
    expect((await lab.ready(asset.id)).ai!.costUsd).toBe(charge!.usd);
  });
});

describe('a transcription', () => {
  it('ends in the words of the recording, with the people apart', async () => {
    const { job, asset } = await make1({ capability: 'transcribe', modelId: 'elevenlabs/scribe_v3', inputs: { audio: voice.id } });
    expect(asset.id).toBe(voice.id);
    expect(job).toMatchObject({ kind: 'transcribe', status: 'done', title: 'Transcribing "Voice.mp3"' });
    const transcript = (await lab.services.media.transcript(lab.projectId, voice.id))!;
    expect(transcript).toMatchObject({ provider: 'elevenlabs', language: 'en' });
    expect(new Set(transcript.words.map((w) => w.speaker))).toEqual(new Set(['Speaker 1', 'Speaker 2']));
    expect(transcript.words.at(-1)!.end).toBeLessThanOrEqual(6.1);
  });

  it('of a long recording keeps the parts that are done, and pays for each of them once', async () => {
    const hour = await lab.add(make(join(tempDir('long'), 'hour.mp3'), '-f', 'lavfi', '-i', 'sine=frequency=200:duration=1100:sample_rate=8000', '-ac', '1', '-b:a', '16k'), { kind: 'audio' });
    lab.mock.seen.length = 0;
    const LISTEN = /^POST \/google\/v1beta\/interactions/;
    const { job } = await lab.generate({ capability: 'transcribe', modelId: 'google/gemini-transcribe-1', inputs: { audio: hour.id }, approvedUsd: 1 });
    await until(async () => (await charges(job.id)).length, 'the first part');
    lab.mock.fail(LISTEN, 'lost');
    // The second part is lost on the way.
    expect((await lab.ended(job.id)).status).toBe('unknown');
    await lab.restart();
    await lab.services.jobs.retry(job.id);
    const done = await lab.ended(job.id);
    expect(done.status).toBe('done');
    const { words } = (await lab.services.media.transcript(lab.projectId, hour.id))!;
    expect(words.at(-1)!.end).toBeGreaterThan(1000);
    expect(words.every((w, i) => i === 0 || w.start >= words[i - 1]!.start)).toBe(true);
    const paid = await charges(job.id);
    expect(paid).toHaveLength(2);
    expect(paid.reduce((sum, c) => sum + c.usd, 0)).toBeCloseTo(done.costUsd!);
    expect(lab.sent(LISTEN)).toBe(3);
  }, 90_000);
});

it('adds everything up', async () => {
  const { entries, month, today, byProvider, byProject } = await lab.spend();
  const sum = entries.reduce((total, e) => total + e.usd, 0);
  expect(month).toBeCloseTo(sum);
  expect(today).toBeCloseTo(sum);
  expect(Object.values(byProvider).reduce((a, b) => a! + b!, 0)).toBeCloseTo(sum);
  expect(byProject[lab.projectId]).toBeCloseTo(sum);
  expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
});

it('has not let a key out, to a file, an answer, an event or a log', () => {
  expect(existsSync(join(lab.dataDir, 'secrets.json'))).toBe(true);
  expect(lab.onDisk(/^secrets\.json$/)).not.toMatch(SECRET);
  // The last four characters are shown on purpose, so that people can tell their keys apart.
  const said = lab.said.map((text) => text.replaceAll(/"last4":"[^"]*"/g, '')).join('\n');
  expect(said.length).toBeGreaterThan(10_000);
  expect(said).not.toMatch(SECRET);
  expect(JSON.stringify(logs.mock.calls.flat().map(String))).not.toMatch(SECRET);
});
