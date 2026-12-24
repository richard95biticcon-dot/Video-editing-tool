import { describe, expect, it } from 'vitest';
import { makeAsset } from './defaults';
import { isBacking, mayTalk, soundGroup, soundRole, speaksIn, surelyTalks, talks } from './sounds';
import type { Asset, TrackRole } from './types';

describe('music and effects', () => {
  const sound = (fields: Parameters<typeof makeAsset>[0]) => isBacking(makeAsset({ ...fields, kind: 'audio', duration: 21 }));

  it('are no recordings to find something in, unless somebody speaks in them', () => {
    expect(sound({ id: 'a', kind: 'audio', name: 'Upbeat music', role: 'music' })).toBe(true);
    expect(sound({ id: 'b', kind: 'audio', name: 'Whoosh', role: 'sfx' })).toBe(true);
    // Marked by mistake, or a show about music.
    expect(sound({ id: 'c', kind: 'audio', name: 'Music talk 12', role: 'music', hasTranscript: true })).toBe(false);
    // A name alone says too little.
    expect(sound({ id: 'd', kind: 'audio', name: 'Music talk 13' })).toBe(false);
  });
});

describe('who speaks', () => {
  const file = (more: Partial<Asset> = {}): Asset => makeAsset({ id: 'a', kind: 'video', name: 'IMG_2041.MOV', duration: 60, hasAudio: true, ...more });
  const on = (role: TrackRole, more?: Partial<Asset>): [boolean, boolean] => [talks({ role }, file(more)), surelyTalks({ role }, file(more))];

  it('is known by the words, else by what the file sounds like, else not at all', () => {
    expect([{ hasTranscript: true, voiced: 0 }, { hasTranscript: false, voiced: 0.9 }, { voiced: 0.4 }, { voiced: 0.05 }, { voiced: 0.02 }, { voiced: 0 }, {}].map(speaksIn)).toEqual([true, false, true, true, false, false, undefined]);
  });

  it('may be anybody in the shots of a video, until somebody has listened', () => {
    expect(on('main')).toEqual([true, false]);
    expect(on('main', { voiced: 0.8 })).toEqual([true, true]);
    // One sentence in ten minutes.
    expect(on('main', { voiced: 0.005, voicedMost: 0.1 })).toEqual([true, true]);
    expect(on('main', { hasTranscript: true })).toEqual([true, true]);
    // Wind and a street.
    expect(on('main', { voiced: 0 })).toEqual([false, false]);
    expect(on('main', { hasTranscript: false })).toEqual([false, false]);
    expect(soundGroup({ role: 'main' }, file({ voiced: 0 }))).toBe('effects');
    expect(soundGroup({ role: 'main' }, file())).toBe('voice');
    expect(talks({ role: 'main' }, undefined)).toBe(true);
  });

  it('is whoever lies on the track for voices, and one that whispers is not taken for sure', () => {
    expect(on('voice')).toEqual([true, true]);
    expect(on('voice', { voiced: 0 })).toEqual([true, false]);
    expect(on('voice', { voiced: 0, role: 'voiceover' })).toEqual([true, true]);
    expect(on('voice', { role: 'sfx' })).toEqual([false, false]);
  });

  it('is what the file is for, wherever it lies', () => {
    expect(on('broll', { role: 'talking-head', voiced: 0 })).toEqual([true, true]);
    expect(on('main', { role: 'broll', voiced: 0.9 })).toEqual([false, false]);
    expect(on('main', { role: 'broll', hasTranscript: true })).toEqual([true, true]);
    expect(on('music', { voiced: 0.9 })).toEqual([false, false]);
  });

  it('takes footage and music for what they are, unless somebody had them transcribed', () => {
    expect(mayTalk(file())).toBe(true);
    expect(mayTalk(file({ role: 'broll' }))).toBe(false);
    expect(mayTalk(file({ role: 'broll', hasTranscript: true }))).toBe(true);
    expect(mayTalk(file({ hasAudio: false }))).toBe(false);
    expect(mayTalk(file({ voiced: 0 }))).toBe(false);
    expect(mayTalk(file({ voiced: 0, role: 'testimonial' }))).toBe(true);
  });

  it('is nobody in a sound without a voice, so it is an effect, or music when it is long', () => {
    const sound = (more: Partial<Asset>) => soundRole(file({ kind: 'audio', name: 'can opens 2.wav', duration: 12, silences: [[1, 2]], ...more }));
    expect([sound({}), sound({ voiced: 0.8 }), sound({ voiced: 0 }), sound({ voiced: 0, duration: 40 })]).toEqual(['voiceover', 'voiceover', 'sfx', 'music']);
    // Its name says more than that: somebody may whisper.
    expect(sound({ voiced: 0, name: 'voiceover 3.wav' })).toBe('voiceover');
  });
});
