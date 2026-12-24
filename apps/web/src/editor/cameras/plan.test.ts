import { makeAsset, type Asset } from '@cutroom/core';
import { expect, it } from 'vitest';
import { EVERYONE, peopleIn, personIn, recordingsFor, shownIn } from './plan';

it('begins with the recordings of one talk', () => {
  const file = (id: string, kind: 'video' | 'audio', duration: number, more: Partial<Asset> = {}) => makeAsset({ id, name: id, kind, duration, hasAudio: true, ...more });
  const files = [file('wide', 'video', 244), file('tom', 'video', 241), file('recorder', 'audio', 247), file('broll', 'video', 12), file('song', 'audio', 240, { role: 'music' })];
  const talk = Object.fromEntries(files.map((a) => [a.id, a]));
  expect(recordingsFor({ assets: talk }, new Set())).toEqual(['wide', 'tom', 'recorder']);
  // One camera and a recorder is no cut between cameras.
  expect(recordingsFor({ assets: { wide: talk.wide!, recorder: talk.recorder! } }, new Set())).toEqual([]);
  // What is known goes before what is likely, and of two talks the one that is open.
  const assets = { ...talk, ...Object.fromEntries(['old1', 'old2'].map((id) => [id, file(id, 'video', 900)])) };
  const ran = (id: string, ...ids: string[]) => ({ id, recordings: ids.map((assetId) => ({ assetId, at: 0, pace: 1 })) });
  expect(recordingsFor({ assets, together: [ran('a', 'recorder', 'wide', 'tom', 'gone')] }, new Set())).toEqual(['recorder', 'wide', 'tom']);
  const both = [ran('a', 'recorder', 'wide', 'tom'), ran('b', 'old1', 'old2')];
  expect(recordingsFor({ assets, together: both }, new Set(['tom']))).toEqual(['recorder', 'wide', 'tom']);
  expect(recordingsFor({ assets, together: both }, new Set())).toEqual(['old1', 'old2']);
});

it('reads whose microphone it is from the file name', () => {
  expect(personIn('mic-anna.wav')).toBe('Anna');
  expect(personIn('Zoom_TRACK2_Ben Miller.WAV')).toBe('Ben Miller');
  expect(personIn('ZOOM0004_Tr1.wav')).toBe('ZOOM0004_Tr1');
  expect(personIn('rec_01.wav')).toBe('rec_01');
});

it('finds whom a camera shows', () => {
  const people = [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben Miller' }];
  expect(shownIn('CAM A anna.mp4', people)).toBe('a');
  expect(shownIn('ben_closeup.mov', people)).toBe('b');
  expect(shownIn('cam-wide.mp4', people)).toBe(EVERYONE);
  // Two names, or none, are no answer.
  expect(shownIn('anna and ben.mp4', people)).toBeNull();
  expect(shownIn('C0012.MP4', people)).toBeNull();
  expect(shownIn('MVI_0423.MP4', [{ id: 'x', name: 'MVI 0423' }])).toBeNull();
});

it('names that people gave their files are offered for the voices, numbers of a camera are not', () => {
  expect(peopleIn(['A-cam wide.mp4', 'B-cam Tom.mp4', 'C-cam Ruth.mp4'])).toEqual(['Tom', 'Ruth']);
  expect(peopleIn(['C0012.MP4', 'GH010034.MP4', 'IMG_2041.MOV', 'interview2.mov'])).toEqual([]);
  expect(peopleIn(['maya chen closeup.mov', 'Maya Chen 2.mov'])).toEqual(['Maya Chen']);
});
