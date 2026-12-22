import { expect, test } from 'vitest';
import { Film } from '../review/testing';
import { mouthsUnder } from './mouths';

/** Somebody talking from the tenth second of a file, and a new voice under a part of it. */
function talk() {
  const film = new Film('edit');
  film.asset('music', { role: 'voiceover' });
  const { clipId } = film.run('add_clip', { assetId: 'talk', at: 0, from: 10, duration: 20 });
  const voice = film.run('add_clip', { assetId: 'music', at: 4, duration: 6, role: 'voice' });
  return { film, picture: clipId as string, voice: voice.clipId as string };
}
const near = (value: number) => expect.closeTo(value, 1);

test('the footage that is sent begins where the voice begins', () => {
  const { film, picture, voice } = talk();
  expect(mouthsUnder(film.project, voice)).toEqual([{ clipId: picture, voiceId: voice, at: 4, duration: 6, from: 0, speed: 1, footage: { from: near(14), to: near(20.2) } }]);
});

test('a voice that plays faster needs more of the footage', () => {
  const { film, voice } = talk();
  film.run('set_speed', { clipId: voice, speed: 1.1, ripple: 'none' });
  const [mouth] = mouthsUnder(film.project, voice);
  expect(mouth).toMatchObject({ speed: 1.1, footage: { from: near(14) } });
  expect(mouth!.footage.to - mouth!.footage.from).toBeCloseTo(mouth!.duration * 1.1 + 0.2, 1);
});

test('only what can be seen has a mouth', () => {
  const { film, voice } = talk();
  film.run('add_clip', { assetId: 'broll', at: 3, duration: 3, role: 'broll' });
  expect(mouthsUnder(film.project, voice)).toEqual([expect.objectContaining({ at: near(6), duration: near(4), from: near(2), footage: { from: near(14), to: near(20.2) } })]);
  film.run('add_clip', { assetId: 'still', at: 5, duration: 6, role: 'overlay' });
  expect(mouthsUnder(film.project, voice)).toEqual([]);
});

test('a cut under the voice makes two of them, unless one is named', () => {
  const { film, picture, voice } = talk();
  film.run('split_clip', { at: 7, clipIds: [picture] });
  const both = mouthsUnder(film.project, voice);
  expect(both.map(({ at, duration, from }) => ({ at, duration, from }))).toEqual([{ at: 4, duration: 3, from: 0 }, { at: 7, duration: 3, from: 3 }]);
  expect(mouthsUnder(film.project, voice, [both[1]!.clipId])).toEqual([both[1]]);
  expect(mouthsUnder(film.project, 'gone')).toEqual([]);
});
