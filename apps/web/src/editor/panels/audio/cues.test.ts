import { makeClip, makeSequence, makeTrack } from '@cutroom/core';
import { expect, it } from 'vitest';
import { cues, cutMoments } from './cues';

const picture = (id: string, start: number, duration: number) => makeClip('image', { id, start, duration });
const seq = makeSequence({
  fps: 30,
  tracks: [
    makeTrack('video', { role: 'main', clips: [picture('a', 0, 30), picture('b', 30, 60), picture('c', 90, 60)] }),
    makeTrack('video', { role: 'broll', clips: [picture('d', 60, 30), picture('e', 90, 30)] }),
    makeTrack('video', { role: 'overlay', clips: [makeClip('text', { id: 't', start: 45, duration: 30 })] }),
    makeTrack('audio', { role: 'sfx', clips: [makeClip('audio', { id: 'x', assetId: 'pop', start: 90, duration: 5 })] }),
  ],
});

it('finds each moment a new picture comes once, and no titles', () => {
  expect(cutMoments(seq)).toEqual([30, 60, 90]);
});

it('starts a sound on the cut and does not put it there twice', () => {
  expect(cues(seq, { id: 'pop', duration: 0.2 })).toEqual([{ at: 1, from: 0 }, { at: 2, from: 0 }]);
});

it('lets a riser end on the cut, without its beginning where there is no room', () => {
  expect(cues(seq, { id: 'riser', duration: 2 }, 'riser')).toEqual([{ at: 0, from: 1 }, { at: 0, from: 0 }, { at: 1, from: 0 }]);
});
