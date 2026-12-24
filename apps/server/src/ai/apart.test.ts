import type { Asset, Estimate, GenerateRequest, Job } from '@cutroom/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { make, tempDir, until } from '../testing';
import { openLab, samples, type Lab } from './testing';

/** Saying it in another voice, and taking a recording apart. */
let lab: Lab;
/** Six seconds, with a word at every second. */
let talk: Asset;

beforeAll(async () => {
  lab = await openLab({ keys: ['fal', 'elevenlabs'] });
  talk = await lab.add(samples.clip(tempDir('apart'), 6), { kind: 'video', name: 'Interview.mov', binId: null });
  await lab.services.media.setTranscript(lab.projectId, talk.id, { assetId: talk.id, language: 'en', provider: 'test', words: ['zero', 'one', 'two', 'three', 'four', 'five'].map((text, i) => ({ text, start: i + 0.1, end: i + 0.6 })) });
});
afterAll(() => lab.close());
afterEach(() => void (lab.mock.seen.length = 0));

const SENT = /^POST \/fal\/queue\//;
const sent = () => lab.mock.seen.filter((s) => SENT.test(s.what)).map(({ what, body }) => ({ to: what.slice('POST /fal/queue/'.length), ...(body as Record<string, unknown>) }));
const start = (request: Omit<GenerateRequest, 'projectId'>) => lab.generate({ approvedUsd: 100, ...request });
const wordsOf = async (id: string) => (await lab.services.media.transcript(lab.projectId, id))?.words.map((w) => [w.text, Number(w.start.toFixed(1))]) ?? null;
const charges = async (jobId: string) => (await lab.spend()).entries.filter((e) => e.jobId === jobId);
const library = async (): Promise<Asset[]> => Object.values((await lab.services.media.project(lab.projectId)).assets);

describe('the same words in another voice', () => {
  const change = async (more: object) => {
    const { job, asset } = await start({ capability: 'change-voice', inputs: { audio: talk.id }, params: { from: 2, to: 5 }, ...more });
    const done = await lab.ended(job.id);
    expect(done.error).toBeUndefined();
    return { done, asset: await lab.ready(asset.id) };
  };

  it('is a voice of its own, with the words of the recording at their times', async () => {
    const { done, asset } = await change({ params: { from: 2, to: 5, voiceId: 'JBFqnCBsd6RMkjVDRZzb', clean: true } });
    const [request] = lab.mock.seen.filter((s) => s.what.includes('voice-changer'));
    expect(request!.what).toBe('POST /elevenlabs/v1/voice-changer/JBFqnCBsd6RMkjVDRZzb');
    expect(JSON.stringify(request!.body)).toContain('eleven_voice_changer_v2');
    expect(asset).toMatchObject({ kind: 'audio', name: 'Interview in another voice', role: 'voiceover', hasTranscript: true, ai: { capability: 'change-voice', sourceAssetIds: [talk.id], params: { from: 2, to: 5 } }, rights: { source: 'ElevenLabs' } });
    expect(asset.duration).toBeCloseTo(3, 1);
    expect(await wordsOf(asset.id)).toEqual([['two', 0.1], ['three', 1.1], ['four', 2.1]]);
    expect(done.costUsd).toBeCloseTo((3 / 60) * 0.12, 6);
  });

  it.each([
    ['fal/chatterbox-hd-voice-changer', { voice: 'Siobhan' }, { to: 'resemble-ai/chatterboxhd/speech-to-speech', source_audio_url: expect.any(String), target_voice: 'Siobhan', high_quality_audio: true }],
    ['fal/eleven-voice-changer', { voice: 'Aria' }, { to: 'fal-ai/elevenlabs/voice-changer', audio_url: expect.any(String), voice: 'Aria', remove_background_noise: false, output_format: 'mp3_44100_192' }],
  ])('is asked for in the words of %s', async (modelId, params, fields) => {
    await change({ modelId, params: { from: 2, to: 5, ...params } });
    expect(sent()).toEqual([fields]);
  });

  it('says before anything is paid that a recording is too long', async () => {
    const long = await lab.add(make(`${tempDir('long')}/long.mp3`, '-f', 'lavfi', '-i', 'sine=frequency=300:duration=310', '-ac', '1', '-ar', '8000', '-b:a', '16k'), { kind: 'audio' });
    const ask = (params: object) => lab.api<Estimate>('POST', '/ai/estimate', { projectId: lab.projectId, capability: 'change-voice', modelId: 'elevenlabs/voice-changer-v2', inputs: { audio: long.id }, params });
    await expect(ask({})).rejects.toMatchObject({ message: expect.stringContaining('takes at most 5 min 0 s') });
    expect((await ask({ from: 10, to: 70 })).usd).toBeCloseTo(0.12, 6);
  });
});

describe('a recording taken apart', () => {
  const PARTS = ['Interview voice', 'Interview music', 'Interview effects'];
  const split = (more: object = {}) => start({ capability: 'split-sound', inputs: { audio: talk.id }, params: { from: 2, to: 5 }, ...more });
  const partsOf = (job: Job) => Promise.all(job.assetIds!.map((id) => lab.ready(id)));

  it('comes back as a voice, music and effects, all as long as it', async () => {
    const { job, asset } = await split();
    expect(asset.id).toBe(talk.id);
    expect(job).toMatchObject({ kind: 'split', title: 'Taking "Interview.mov" apart', assetId: talk.id });
    const done = await lab.ended(job.id);
    expect(done.error).toBeUndefined();
    const parts = await partsOf(done);
    expect(parts.map((p) => [p.name, p.role, p.kind])).toEqual([[PARTS[0], 'voiceover', 'audio'], [PARTS[1], 'music', 'audio'], [PARTS[2], 'sfx', 'audio']]);
    for (const part of parts) expect(part.duration).toBeCloseTo(3, 1);
    expect(parts[0]).toMatchObject({ description: 'One person speaking calmly', hasTranscript: true, ai: { capability: 'split-sound', params: { from: 2, to: 5 }, sourceAssetIds: [talk.id] } });
    expect(await Promise.all(parts.map((p) => wordsOf(p.id)))).toEqual([[['two', 0.1], ['three', 1.1], ['four', 2.1]], null, null]);
    // Three minutes of parts for a minute of recording. Each part carries its share.
    expect(done.costUsd).toBeCloseTo((3 / 60) * 3 * 0.05, 6);
    expect(parts[0]!.ai!.costUsd).toBeCloseTo(done.costUsd! / 3, 6);
    expect(await charges(job.id)).toHaveLength(1);
    expect(sent()).toEqual([{ to: 'bytedance/seed-audio-1.5/stem-separation', audio_url: expect.any(String) }]);
    expect(await lab.asset(talk.id)).toMatchObject({ status: 'ready', name: 'Interview.mov' });
  });

  it('can have the parts somebody names, and says how it sounds where names are not enough', async () => {
    const request = { capability: 'split-sound', inputs: { audio: talk.id }, params: { from: 2, to: 5 }, prompt: 'the host, the guest, the music and the crowd' } as const;
    expect((await lab.api<Estimate>('POST', '/ai/estimate', { projectId: lab.projectId, ...request })).usd).toBeCloseTo((3 / 60) * 4 * 0.05, 6);
    const { job } = await start(request);
    const parts = await partsOf(await lab.ended(job.id));
    expect(sent()[0]).toMatchObject({ prompt: 'Split this audio into these tracks: the host; the guest; the music; the crowd. Name each track and describe what it contains.' });
    expect(parts.map((p) => p.name)).toEqual(['Interview voice: the host, by itself', 'Interview voice: the guest, by itself', 'Interview music', 'Interview effects']);
    // Which of the two says what is not known.
    expect(parts.some((p) => p.hasTranscript)).toBe(false);
  });

  it('fits the lips again when it comes back a little late, words included, and says so when a lot is missing or too much', async () => {
    const folder = tempDir('late');
    const file = make(`${folder}/late.wav`, '-f', 'lavfi', '-i', "aevalsrc='0.5*sin(1400*t)*gt(sin(10.7*t)+sin(18.2*t),0.3)':d=6");
    const recording = await lab.add(file, { kind: 'audio', name: 'Late.wav', binId: null });
    await lab.services.media.setTranscript(lab.projectId, recording.id, { assetId: recording.id, language: 'en', provider: 'test', words: [{ text: 'now', start: 3.07, end: 3.25 }] });
    const { job } = await split({ inputs: { audio: recording.id }, prompt: 'the voice mock:shifted' });
    const done = await lab.ended(job.id);
    const [voice] = await partsOf(done);
    expect(voice!.ai!.late).toBeCloseTo(0.12, 2);
    expect((await lab.services.media.transcript(lab.projectId, voice!.id))!.words[0]!.start).toBeCloseTo(1.19, 1);
    expect(done.message).toBeUndefined();

    const half = await split({ inputs: { audio: recording.id }, prompt: 'the voice mock:halved' });
    expect((await lab.ended(half.job.id)).message).toBe('"Late voice" is 1.5 seconds shorter than what was sent. Listen whether it still fits the picture.');
  });

  it('is not paid for or brought twice when Cutroom is closed in the middle', async () => {
    const { job } = await split({ prompt: 'the voice mock:slow, the music' });
    await until(() => lab.sent(/^GET .*\/status$/) >= 2, 'the first questions about it');
    await lab.crash();
    const done = await lab.ended(job.id);
    expect(done.status).toBe('done');
    await partsOf(done);
    expect(lab.sent(SENT)).toBe(1);
    expect(await charges(job.id)).toHaveLength(1);
    expect((await library()).filter((a) => a.ai?.jobId === job.id)).toHaveLength(2);
  });

  it('gets fresh links when the first ones have expired', async () => {
    const { job } = await split({ prompt: 'the voice mock:expired, the music' });
    const done = await lab.ended(job.id);
    expect(done.error).toBeUndefined();
    expect((await partsOf(done)).map((p) => p.role)).toEqual(['voiceover', 'music']);
    expect((await library()).filter((a) => a.ai?.jobId === job.id)).toHaveLength(2);
    expect(lab.sent(SENT)).toBe(1);
  });

  it('says so when the parts cannot be fetched, and starts anew on request', async () => {
    const { job } = await split({ prompt: 'the voice mock:dead, the music' });
    expect(await lab.ended(job.id)).toMatchObject({ status: 'failed', error: { message: expect.stringContaining('fal.ai finished this, but its file could not be used') } });
    const left = (await library()).filter((a) => a.ai?.jobId === job.id);
    expect(left.map((a) => a.status)).toEqual(['error']);
    await lab.services.jobs.retry(job.id);
    await lab.ended(job.id);
    expect(lab.sent(SENT)).toBe(2);
  });
});
