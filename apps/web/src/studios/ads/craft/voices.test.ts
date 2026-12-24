import { makeAsset, type Asset, type Voice } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { castingPrompt } from '../../../casting/request';
import { canBelong, isEarlierVoice, soundOf, voiceNear, whoIn, whoIsIn } from './voices';

const voice = (id: string, about: string, labels: Voice['labels'] = {}): Voice => ({ id, provider: 'elevenlabs', name: id, about, labels });
const george = voice('george', 'middle aged british male · mature, narrative story', { age: 'middle_aged', gender: 'male', accent: 'british' });
const sarah = voice('sarah', 'young american female · professional', { age: 'young', gender: 'female', accent: 'american' });
const alice = voice('alice', 'middle aged british female · confident', { age: 'middle_aged', gender: 'female', accent: 'british' });
const mine = voice('mine', 'your cloned voice · young american female', { category: 'cloned', age: 'young', gender: 'female' });

describe('a voice for somebody who is made up', () => {
  it('reads who they are from the words they were made with', () => {
    expect(whoIn('A woman of 28 with dark curly hair tied back')).toEqual({ gender: 'female', age: 28 });
    expect(whoIn('A man in his 40s, glasses')).toEqual({ gender: 'male', age: 40 });
    expect(whoIn('Somebody you would meet among these people: commuters. About 35')).toEqual({ gender: null, age: 35 });
    expect(soundOf(george)).toEqual({ gender: 'male', age: 45 });
  });

  it('can belong to them, or not', () => {
    const woman = whoIn('A woman of 28');
    expect([george, sarah, alice].map((v) => canBelong(woman, soundOf(v)))).toEqual([false, true, true]);
    expect(canBelong(whoIn('A woman of 62'), soundOf(sarah))).toBe(false);
    // Without words about it, nothing speaks against the voice of the ad.
    expect(canBelong(whoIn('Somebody at a desk'), soundOf(george))).toBe(true);
  });

  it('is the nearest one, and never the copy of a real voice', () => {
    expect(voiceNear(whoIn('A woman of 28'), [mine, george, alice, sarah], george)?.id).toBe('sarah');
    expect(voiceNear(whoIn('A woman of 50'), [mine, george, alice, sarah], george)?.id).toBe('alice');
    expect(voiceNear(whoIn('A man of 24'), [sarah, mine])).toBeNull();
  });

  it('knows the person in pictures that were made from the first one', () => {
    const person = (id: string, more: Partial<Asset>) => makeAsset({ id, kind: 'image', name: `${id}.png`, role: 'talking-head', ...more });
    const ai = (prompt: string, ...sourceAssetIds: string[]) => ({ provider: 'fal' as const, model: 'fal/edit', capability: 'edit-image' as const, prompt, sourceAssetIds });
    const assets = {
      a: person('a', { ai: ai(castingPrompt({ photo: null, looks: 'A woman of 28 with a bun.', products: ['bottle'], productName: 'Halden bottle', way: 'holds', place: 'A man passes behind her' })) }),
      b: person('b', { ai: ai('Straighten the label.', 'a') }),
      photo: person('photo', {}),
    };
    expect(whoIsIn(assets.b, assets)).toEqual({ gender: 'female', age: 28 });
    expect(whoIsIn(assets.photo, assets).gender).toBeNull();
  });
});

it('tells the lines that still have another voice', () => {
  const now = { provider: 'elevenlabs', voiceId: 'george', speed: 1 };
  const said = (ai: Partial<NonNullable<Asset['ai']>>) => ({ ai: { provider: 'elevenlabs', model: 'elevenlabs/eleven_v4', capability: 'voiceover', params: { voiceId: 'george', speed: 1 }, ...ai } }) as Pick<Asset, 'ai'>;
  expect(isEarlierVoice(said({}), now)).toBe(false);
  expect(isEarlierVoice(said({ provider: 'local', model: 'local/scratch-voice', params: { speed: 1 } }), now)).toBe(true);
  expect(isEarlierVoice(said({ params: { voiceId: 'sarah' } }), now)).toBe(true);
  expect(isEarlierVoice(said({ params: { voiceId: 'george', speed: 1.1 } }), now)).toBe(true);
  expect(isEarlierVoice(said({ capability: 'avatar' }), now)).toBe(false);
  expect(isEarlierVoice({}, now)).toBe(false);
  // The voice of the computer is only for trying out. It follows a change of its own, and never replaces a real one.
  const computer = { provider: 'local', voiceId: null, speed: 1 };
  expect(isEarlierVoice(said({}), computer)).toBe(false);
  expect(isEarlierVoice(said({ provider: 'local', params: { speed: 1 } }), computer)).toBe(false);
  expect(isEarlierVoice(said({ provider: 'local', params: { speed: 1 } }), { ...computer, voiceId: 'Anna' })).toBe(true);
});
