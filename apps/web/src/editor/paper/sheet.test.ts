import { makeAsset, makeProject, type Project, type Transcripts } from '@cutroom/core';
import { expect, it } from 'vitest';
import { scriptOf, type Script } from './lines';
import { listFrom, sheetOf } from './sheet';

const files = ['one', 'two'].map((id) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 90, hasAudio: true }));
const spoken = (assetId: string, text: string): Transcripts => ({ [assetId]: { assetId, language: 'en', provider: 'test', words: text.split(' ').map((word, i) => ({ text: word, start: i / 2, end: i / 2 + 0.4 })) } });
const transcripts = {
  ...spoken('one', 'We make pans in a small town. The first pan we made was far too. The first pan we made was far too heavy to lift. Nobody bought it.'),
  ...spoken('two', 'So we started again from nothing. Today it weighs less than a kilo.'),
};
const project: Project = { ...makeProject('Test', 'edit'), assets: Object.fromEntries(files.map((f) => [f.id, f])) };
const scripts: Script[] = files.map((f) => scriptOf(project, f.id, transcripts)!);
const { text, lines } = sheetOf(scripts);

it('numbers the lines of all recordings in one row and says where another take is', () => {
  expect(text.split('\n')).toEqual([
    '## one.mp4 (1:30)',
    '1 [3.4 s] We make pans in a small town.',
    '2 [3.9 s] The first pan we made was far too. (note: said again later, see 3)',
    '3 [5.4 s] The first pan we made was far too heavy to lift.',
    '4 [1.4 s] Nobody bought it.',
    '', '## two.mp4 (1:30)',
    '5 [2.9 s] So we started again from nothing.',
    '6 [3.4 s] Today it weighs less than a kilo.',
  ]);
});

it('makes a list of an answer, in its order, with the reasons for what is missing', () => {
  const { entries, seconds } = listFrom({ cut: [{ line: 6, over: 'pan' }, { line: 3, over: 'nothing' }, { line: 99, over: null }, { line: 6, over: null }], leftOut: [{ from: 4, to: 4, why: 'Says it twice' }, { from: 0, to: 200, why: 'Another topic' }] }, lines, [makeAsset({ id: 'pan', kind: 'image', name: 'pan.png' })]);
  expect(entries).toEqual([
    { assetId: 'one', from: 7, to: 14, out: 'Said again later' },
    { assetId: 'two', from: 6, to: 12, over: 'pan' },
    { assetId: 'one', from: 15, to: 25 },
    { assetId: 'one', from: 26, to: 28, out: 'Says it twice' },
  ]);
  expect(seconds).toBeCloseTo(3.4 + 5.4);
});
