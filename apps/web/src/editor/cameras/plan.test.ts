import { expect, it } from 'vitest';
import { EVERYONE, personIn, shownIn } from './plan';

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
