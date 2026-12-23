import { makeAsset, makeClip, type Job, type ModelInfo } from '@cutroom/core';
import { expect, test } from 'vitest';
import { aimAt, bareName, nameAfter, requestAgain, shapeLike } from './requests';

const model = (id: string, shapes: string[] = []): ModelInfo => ({
  id, provider: 'fal', capability: 'edit-image', name: id, about: '', tier: 'best', needsPrompt: true, inputs: { required: [], optional: [] }, price: null, available: true,
  params: shapes.length ? [{ key: 'aspect', label: 'Shape', type: 'select', default: shapes[0]!, options: shapes.map((value) => ({ value, label: value })) }] : [],
});
const photo = makeAsset({ id: 'photo', kind: 'image', name: 'pan.jpg', width: 1200, height: 1500 });
const second = makeAsset({ id: 'second', kind: 'image', name: 'lid.jpg' });

test('a changed picture keeps its own shape', () => {
  expect(shapeLike(model('a', ['16:9', '4:5', '9:16']), photo)).toEqual({ aspect: '4:5' });
  expect(shapeLike(model('a', ['1:1', 'auto']), photo)).toEqual({ aspect: 'auto' });
  expect(shapeLike(model('a'), photo)).toEqual({});
});

test('asks for the part of a video that the clip plays', () => {
  const footage = makeAsset({ id: 'v', kind: 'video', name: 'talk.mp4', duration: 60 });
  const clip = makeClip('video', { id: 'c', start: 0, duration: 60, sourceIn: 12, speed: 2 });
  expect(aimAt(clip, footage, 30, { capability: 'edit-video', params: { seed: 3 } })).toEqual({ capability: 'edit-video', inputs: { video: 'v' }, params: { from: 12, to: 16, seed: 3 } });
  for (const capability of ['clean-voice', 'change-voice', 'split-sound'] as const) expect(aimAt(clip, footage, 30, { capability }).inputs).toEqual({ audio: 'v' });
  expect(aimAt(clip, photo, 30, { capability: 'edit-image' })).toEqual({ capability: 'edit-image', inputs: { image: 'photo' }, params: {} });
});

test('makes the same request again, with another seed and without files that are gone', () => {
  const made = makeAsset({ id: 'm', kind: 'image', name: 'pan on a beach', role: 'product', ai: { provider: 'fal', model: 'fal/edit', capability: 'edit-image', prompt: 'on a beach', params: { aspect: '1:1', seed: 7 }, sourceAssetIds: ['photo', 'second', 'gone'] } });
  const files = { photo, second };
  expect(requestAgain(made, undefined, files, [model('fal/edit')])).toEqual({
    capability: 'edit-image', modelId: 'fal/edit', name: 'pan on a beach', prompt: 'on a beach', role: 'product', params: { aspect: '1:1' }, inputs: { image: 'photo', references: ['second'] },
  });
  const job = { request: { projectId: 'p', capability: 'edit-image', prompt: 'at the sea', inputs: { image: 'second', references: ['gone', 'photo'] } } } as Job;
  expect(requestAgain(made, job, files, [model('another')])).toMatchObject({ prompt: 'at the sea', inputs: { image: 'second', references: ['photo'] } });
  expect(requestAgain(made, undefined, files, [])).toBeNull();
  expect(requestAgain(photo, undefined, files, [model('fal/edit')])).toBeNull();
});

test('hears the film again that a voice came from', () => {
  const footage = makeAsset({ id: 'v', kind: 'video', name: 'talk.mp4', duration: 60 });
  const made = makeAsset({ id: 'm', kind: 'audio', name: 'talk, another voice', role: 'voiceover', ai: { provider: 'fal', model: 'fal/voices', capability: 'change-voice', params: { voice: 'Aurora', from: 12, to: 16 }, sourceAssetIds: ['v'] } });
  expect(requestAgain(made, undefined, { v: footage }, [{ ...model('fal/voices'), capability: 'change-voice' }])).toEqual({
    capability: 'change-voice', modelId: 'fal/voices', name: 'talk, another voice', role: 'voiceover', params: { voice: 'Aurora', from: 12, to: 16 }, inputs: { audio: 'v' },
  });
});

test('takes endings off names, and nothing else', () => {
  expect(bareName('phone b-roll.mov')).toBe('phone b-roll');
  expect(bareName('Scene 1. The start')).toBe('Scene 1. The start');
});

test('says what was done to something, and counts instead of saying it again', () => {
  expect(nameAfter('bottle.png', 'changed')).toBe('bottle, changed');
  expect(nameAfter('bottle, changed', 'changed')).toBe('bottle, changed 2');
  expect(nameAfter('bottle, changed 2', 'changed')).toBe('bottle, changed 3');
  expect(nameAfter('bottle, changed 2', 'cut out')).toBe('bottle, changed 2, cut out');
  expect(nameAfter('Kitchen, 1', 'changed')).toBe('Kitchen, 1, changed');
});
