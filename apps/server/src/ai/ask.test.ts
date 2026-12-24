import type { Asset, EstimateRequest, GenerateRequest, Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { ServerError, type Media } from '../contracts';
import { fitParams, hasSyntheticPerson, nearestAspect, quote, readAsk, rightsOf, slim } from './ask';
import { MODELS, findModel } from './catalog';

const model = (id: string) => findModel(id)!;
const asset = (id: string, fields: Partial<Asset> = {}): Asset => ({ id, kind: 'image', name: `${id}.png`, status: 'ready', files: {}, tags: [], binId: null, width: 1000, height: 1000, duration: 0, hasAudio: false, createdAt: 0, ...fields }) as Asset;
const library: Record<string, Asset> = {
  pan: asset('pan'), logo: asset('logo'), clip: asset('clip', { kind: 'video', name: 'clip.mp4', duration: 20, hasAudio: true, fps: 30 }), silent: asset('silent', { kind: 'video', name: 'silent.mp4', duration: 5 }),
  voice: asset('voice', { kind: 'audio', name: 'voice.mp3', duration: 12, hasAudio: true }), long: asset('long', { kind: 'audio', duration: 4000, hasAudio: true }), busy: asset('busy', { status: 'processing' }), broken: asset('broken', { status: 'error', error: 'its file is damaged' }),
};
const media = {
  asset: async (_project: string, id: string) => library[id] ?? Promise.reject(new ServerError('not_found', 'That file does not exist.', undefined, 404)),
  project: async () => ({ brand: { spellings: [{ heard: 'cut room', write: 'Cutroom' }, { heard: 'cutrum', write: 'Cutroom' }, { heard: 'x', write: ' ' }] } }) as Project,
} as unknown as Media;
const read = (id: string, request: Partial<EstimateRequest>) => readAsk(model(id), { projectId: 'prj', capability: model(id).capability, ...request }, media);

describe('settings', () => {
  it('move to the nearest shape, counted as a proportion', () => {
    const options = ['16:9', '9:16', '1:1', '4:3', '3:4'];
    expect(nearestAspect('4:5', options)).toBe('3:4');
    expect(nearestAspect('5:4', options)).toBe('4:3');
    expect(nearestAspect('1080x1920', options)).toBe('9:16');
    expect(nearestAspect('2.39:1', options)).toBe('16:9');
    expect(nearestAspect('tall', options)).toBeNull();
    expect(nearestAspect('9:16', ['auto'])).toBeNull();
  });

  it('say when they had to be changed', () => {
    const notes: string[] = [];
    const params = fitParams(model('google/omni-1.2-text-to-video'), { aspect: '4:5', seconds: 60, resolution: '8k' }, notes);
    expect(params.aspect).toBe('9:16');
    expect(params.seconds).toBeLessThanOrEqual(20);
    expect(notes).toHaveLength(3);
    expect(notes[0]).toBe('The shape 4:5 is not available here, so this uses 9:16.');
  });

  it('are quiet when nothing changed, and leave out what the model does not know', () => {
    const notes: string[] = [];
    const params = fitParams(model('fal/kling-v4-text-to-video'), { aspect: '9:16', voiceId: 'x', wobble: 3 }, notes);
    expect(notes).toEqual([]);
    expect(params).not.toHaveProperty('voiceId');
    expect(params).not.toHaveProperty('wobble');
    expect(Object.keys(params).sort()).toEqual(model('fal/kling-v4-text-to-video').params.map((p) => p.key).sort());
  });

  it('take numbers and choices as text too, the way a model or a form sends them', () => {
    const params = fitParams(model('elevenlabs/eleven_multilingual_v2'), { speed: '1.1' });
    expect(params.speed).toBe(1.1);
    expect(() => fitParams(model('elevenlabs/eleven_multilingual_v2'), { speed: 'fast' })).toThrow('must be a number, not “fast”');
  });

  it('refuse a choice that means nothing', () => expect(() => fitParams(model('elevenlabs/eleven_v4'), { language: 'klingon' })).toThrow('“klingon” is not a choice for Language.'));

  it('are always complete', () => {
    for (const m of MODELS) for (const { key } of m.params) expect(fitParams(m), m.id).toHaveProperty(key);
  });
});

describe('a request', () => {
  it.each<[string, string, Partial<GenerateRequest>, RegExp]>([
    ['no description', 'fal/kling-v4-text-to-video', { prompt: '  ' }, /needs a description/],
    ['nothing to speak', 'elevenlabs/eleven_v4', {}, /There is no text to speak/],
    ['no picture', 'fal/kling-v4-image-to-video', { prompt: 'go' }, /needs a picture/],
    ['a sound where a picture belongs', 'fal/kling-v4-image-to-video', { prompt: 'go', inputs: { image: 'voice' } }, /“voice.mp3” is a sound file, and this needs a picture/],
    ['a video where a picture belongs', 'fal/bria-cutout', { inputs: { image: 'clip' } }, /“clip.mp4” is a video/],
    ['a video without sound', 'elevenlabs/voice-isolator', { inputs: { audio: 'silent' } }, /“silent.mp4” has no sound/],
    ['a file that is not ready', 'fal/bria-cutout', { inputs: { image: 'busy' } }, /still being imported/],
    ['a file that is broken', 'fal/bria-cutout', { inputs: { image: 'broken' } }, /its file is damaged/],
    ['a file that is gone', 'fal/bria-cutout', { inputs: { image: 'nothing' } }, /does not exist/],
    ['something the model has no use for', 'fal/bria-cutout', { inputs: { image: 'pan', audio: 'voice' } }, /cannot use a sound file/],
    ['a start behind the end', 'fal/bria-video-cutout', { inputs: { video: 'clip' }, params: { from: 10, to: 5 } }, /do not leave anything/],
    ['too much text', 'elevenlabs/eleven_v4', { prompt: 'x'.repeat(200_000) }, /200,000 characters/],
  ])('is refused with a reason: %s', async (_what, id, request, why) => {
    const error = await read(id, request).then(() => null, (e: ServerError) => e);
    expect(error?.message).toMatch(why);
    expect(error?.code).toMatch(/^(invalid|busy|not_found)$/);
  });

  it('limits references and length', async () => {
    const { inputs } = model('fal/kling-v4-text-to-video');
    await expect(read('fal/kling-v4-text-to-video', { prompt: 'a pan', inputs: { references: Array(inputs.maxReferences! + 1).fill('pan') } })).rejects.toThrow(/at most \d+ reference pictures/);
    await expect(read('heygen/avatar-6-turbo', { inputs: { image: 'pan', audio: 'long' } })).rejects.toThrow(/takes at most/);
  });

  it('counts only the part between start and end', async () => {
    const { ask } = await read('fal/bria-video-cutout', { inputs: { video: 'clip' }, params: { from: 5, to: 12 } });
    expect(ask.length).toBe(7);
    expect(quote(ask).usd).toBeCloseTo(0.35);
    // An end behind the end of the recording means the end of the recording.
    expect((await read('fal/bria-video-cutout', { inputs: { video: 'clip' }, params: { from: 5, to: 500 } })).ask.length).toBe(15);
  });

  it('has a ready-made presenter say only that part of a recording, or the words themselves', async () => {
    const say = async (request: Partial<EstimateRequest>) => quote((await read('heygen/presenter', { ...request, params: { avatarId: 'look_abigail_kitchen', ...request.params } })).ask).usd;
    expect(await say({ inputs: { audio: 'voice' }, params: { from: 3, to: 9 } })).toBeCloseTo((6 / 60) * 3);
    expect(await say({ inputs: { audio: 'voice' } })).toBeCloseTo((12 / 60) * 3);
    expect(await say({ prompt: 'It never sticks, not even eggs.' })).toBeGreaterThan(0);
    // One sentence costs about the same in a language that leaves no spaces between its words.
    const [english, chinese] = [await say({ prompt: 'This pan needs no oil and still looks new after ten years of eggs every morning.' }), await say({ prompt: '这款煎锅无需放油，每天早上煎鸡蛋，用了十年看起来依然像新的一样。' })];
    expect(chinese! / english!).toBeCloseTo(1, 0);
  });

  it.each<[string, object, number]>([
    // Every second that has begun, up to the end of the last picture.
    ['fal/ray-3.2-reframe', { from: 0, to: 4 }, 4 * 0.12],
    ['fal/ray-3.2-reframe', { from: 0, to: 4.2 }, 5 * 0.12],
    ['fal/ray-3.2-reframe', { from: 0, to: 4.01, resolution: '1080p' }, 5 * 0.36],
    ['fal/ltx-2.3-reframe', { from: 0, to: 4.2, resolution: '1080p' }, 4.2 * 0.2],
    ['fal/bria-video-eraser', { from: 3, to: 7 }, 4 * 0.14],
    ['fal/bria-video-eraser-points', { from: 3, to: 7, points: '0.5,0.5' }, 4 * 0.14],
    ['fal/kling-v4-erase', { from: 3, to: 7 }, 8 * 0.141],
  ])('costs what the service lists for a film of that length: %s %j', async (id, params, usd) => {
    expect(quote((await read(id, { prompt: 'cup', inputs: { video: 'clip' }, params: params as GenerateRequest['params'] })).ask).usd).toBeCloseTo(usd);
  });

  it('says how long a film may be, in numbers that do not contradict each other', async () => {
    const erase = (to: number) => read('fal/bria-video-eraser', { prompt: 'cup', inputs: { video: 'clip' }, params: { from: 0, to } });
    await expect(erase(5.02)).rejects.toThrow('Bria Eraser takes at most 5 s, and this is 5.1 s.');
    expect((await erase(5)).ask.length).toBe(5);
    await expect(read('fal/kling-v4-erase', { prompt: 'cup', inputs: { video: 'clip' }, params: { from: 0, to: 2.94 } })).rejects.toThrow('Kling 4 Edit needs at least 3 s, and this is 2.9 s.');
    library.fast = asset('fast', { kind: 'video', name: 'fast.mp4', duration: 40, fps: 60 });
    await expect(read('fal/ltx-2.3-reframe', { inputs: { video: 'fast' } })).rejects.toMatchObject({ message: expect.stringContaining('1,800 single pictures, and these are 2,400'), hint: expect.stringContaining('30 seconds') });
  });

  it('wants to know where, when nothing was named', async () => {
    const where = (points: string) => read('fal/bria-video-eraser-points', { inputs: { video: 'silent' }, params: { from: 0, to: 4, points } });
    await expect(where('')).rejects.toThrow('Nothing is marked yet.');
    await expect(where('-0.5,0.5')).rejects.toThrow('Nothing is marked yet.');
    expect((await where('0.5,0.5')).ask.params.points).toBe('0.5,0.5');
  });

  it('has a price before its pictures are made, and says at once when they will not do', async () => {
    const later = (width: number, height: number) => ({ later: { inputs: ['image', 'endImage'], width, height } }) as Partial<EstimateRequest>;
    const { ask, sources } = await read('fal/kling-v4-image-to-video', { params: { seconds: 4 }, ...later(1920, 1080) });
    expect(quote(ask).usd).toBeCloseTo(4 * 0.235);
    expect(sources).toEqual([]);
    await expect(read('fal/kling-v4-image-to-video', later(426, 240))).rejects.toThrow('“The first picture” is too small');
    await expect(read('google/omni-1.2-image-to-video', { prompt: 'go', params: { seconds: 12 }, ...later(1920, 1080) })).rejects.toThrow('at most 10 seconds');
  });

  it('knows what matching a mouth costs before the voice is made', async () => {
    const { ask, sources } = await read('fal/heygen-lipsync', { inputs: { video: 'clip' }, params: { from: 2, to: 6 }, later: { audio: 3.8 } });
    expect(quote(ask).usd).toBeCloseTo(0.4);
    expect(sources.map((s) => s.id)).toEqual(['clip']);
    await expect(read('fal/heygen-lipsync', { inputs: { video: 'clip' } })).rejects.toThrow('needs');
  });

  it('takes the sound of a video, and names from the brand kit', async () => {
    const { ask } = await read('elevenlabs/scribe_v3', { inputs: { audio: 'clip' } });
    expect(ask.length).toBe(20);
    expect(ask.vocabulary).toEqual(['Cutroom']);
  });
});

describe('what is said about a result', () => {
  it('passes on the limits of everything that went in', async () => {
    library.stock = asset('stock', { rights: { source: 'Pexels', author: 'Ana', limits: 'No resale' } });
    library.trial = asset('trial', { rights: { source: 'Shop', limits: 'Until spring', expires: '2027-03-01' } });
    const { ask, sources } = await read('fal/gpt-image-2.6-edit', { prompt: 'Together', inputs: { image: 'stock', references: ['trial', 'pan'] } });
    expect(rightsOf(ask, sources)).toEqual({ source: 'Pexels', author: 'Ana', limits: 'No resale. Until spring', expires: '2027-03-01' });
    const plain = await read('fal/gpt-image-2.6-edit', { prompt: 'Together', inputs: { image: 'pan' } });
    expect(rightsOf(plain.ask, plain.sources)).toBeUndefined();
  });

  it.each<[string, Partial<GenerateRequest>, boolean]>([
    ['fal/kling-v4-text-to-video', { prompt: 'A woman holds a pan and smiles at the camera' }, true],
    ['fal/kling-v4-text-to-video', { prompt: 'A steel pan on a gas flame, no people' }, false],
    ['fal/kling-v4-text-to-video', { prompt: 'Without any hands: steam over a pan' }, false],
    ['fal/kling-v4-image-to-video', { prompt: 'Slow zoom', inputs: { image: 'face' } }, true],
    ['fal/kling-v4-image-to-video', { prompt: 'Slow zoom', inputs: { image: 'pan' } }, false],
    ['heygen/lipsync', { inputs: { video: 'clip', audio: 'voice' } }, true],
    ['fal/bria-cutout', { inputs: { image: 'face' } }, false],
    ['fal/bria-cutout', { inputs: { image: 'invented' } }, true],
  ])('says when somebody in it is not real: %s %j', async (id, request, expected) => {
    library.face = asset('face', { faces: { samples: [[{ x: 0, y: 0, width: 0.2, height: 0.2 }]] } } as unknown as Partial<Asset>);
    library.invented = asset('invented', { syntheticPerson: true });
    const { ask, sources } = await read(id, request);
    expect(hasSyntheticPerson(ask, sources)).toBe(expected);
  });

  it('keeps nothing large in the job', () => expect(slim(asset('x', { faces: {} as never, beats: [1], silences: [[0, 1]], description: 'y' }))).not.toMatchObject({ faces: {} }));
});
