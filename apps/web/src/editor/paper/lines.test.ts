import { makeAsset, makeProject, makeSequence, type Asset, type PaperLine, type ProjectKind } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { fatesOf, isAboutList, keepRows, marksOf, mayTalk, newEntry, rowsOf, runsOf, scriptOf, textOfLine, usualShape, weave, whatCame, whyNot, withMoved, withNew, withRest, withTheirFolders, withWords, wordsTouched, type Script } from './lines';

const asset = makeAsset({ id: 'talk', kind: 'video', name: 'talk.mp4', duration: 60, hasAudio: true });
const words = 'It took years. Then, one day, it was done. Nobody knew.'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.8 }));
const script: Script = scriptOf({ ...makeProject('Test', 'edit'), assets: { talk: asset } }, 'talk', { talk: { assetId: 'talk', language: 'en', provider: 'test', words } })!;
const line = (id: string, start: number, end: number, more: Partial<PaperLine> = {}): PaperLine => ({ id, assetId: 'talk', start, end, ...more });

it('takes footage and music for what they are, unless somebody had them transcribed', () => {
  expect(mayTalk(asset)).toBe(true);
  expect(mayTalk({ ...asset, role: 'broll' })).toBe(false);
  expect(mayTalk({ ...asset, role: 'broll', hasTranscript: true })).toBe(true);
  expect(mayTalk({ ...asset, hasAudio: false })).toBe(false);
});

it('offers the other takes of a shoot as well, from the folder of one that is used', () => {
  const take = (id: string, more: Partial<Asset> = {}): [string, Asset] => [id, { ...asset, id, binId: 'lena', hasTranscript: true, ...more }];
  const assets = Object.fromEntries([take('one'), take('two'), take('unread', { hasTranscript: false }), take('other', { binId: 'max' }), take('song', { role: 'music', hasTranscript: false })]);
  expect(withTheirFolders(assets, ['one'])).toEqual(['one', 'two']);
  expect(withTheirFolders(assets, ['gone'])).toEqual(['gone']);
});

it('takes back a word that was corrected in the list, but nothing that the list covers', () => {
  const step = (...paths: (string | number)[][]) => paths.map((path) => ({ path }));
  expect(isAboutList(step(['paper'], ['updatedAt']))).toBe(true);
  expect(isAboutList(step(['fixes', 'talk:3'], ['sequences', 's', 'tracks', 1, 'clips', 0, 'caption'], ['sequences', 's', 'tracks', 1, 'clips', 0, 'name']))).toBe(true);
  expect(isAboutList(step(['sequences', 's', 'name']))).toBe(false);
  expect(isAboutList(step(['fixes', 'talk:3'], ['sequences', 's', 'tracks', 1, 'clips', 0, 'duration']))).toBe(false);
  expect(isAboutList(undefined)).toBe(false);
});

describe('what was said', () => {
  it('knows for each line whether it is used, also in part, or why it is not', () => {
    const fates = fatesOf(script, [line('a', 0, 2.8, { out: 'False start' }), line('b', 5, 6.8), line('c', 7, 8.8)]);
    expect(fates.map((f) => [f.used.map((l) => l.id).join(''), f.out?.id])).toEqual([['', 'a'], ['bc', undefined], ['', undefined]]);
    const [, second] = script.lines;
expect(runsOf(second!.words, marksOf(second!.words, fates[1]!.used))).toEqual([{ text: 'Then, one', on: false }, { text: 'day, it was done.', on: true }]);
  });

  it('takes the marked words, whole ones, and all of a line without a mark', () => {
    const second = script.lines[1]!;
    expect(textOfLine(second)).toBe('Then, one day, it was done.');
    const from = textOfLine(second).indexOf('ne day');
    expect(wordsTouched(second, from, from + 6)).toEqual({ from: 4, to: 5 });
    expect(wordsTouched(second, 5, 5)).toBeNull();
    expect(newEntry(second)).toEqual({ assetId: 'talk', from: 3, to: 8 });
  });
});

describe('what is used', () => {
  const paper = [line('a', 0, 1), line('b', 1, 2), line('c', 2, 3)];
  const ids = (entries: { id?: string | undefined }[]) => entries.map((e) => e.id ?? 'new').join('');

  it('gets new lines behind the chosen one, or at the end', () => {
    const fresh = [{ assetId: 'talk', from: 0, to: 2 }];
    expect(ids(withNew(paper, fresh, 'a'))).toBe('anewbc');
    expect(ids(withNew(paper, fresh, null))).toBe('abcnew');
    expect(ids(withNew(paper, fresh, 'gone'))).toBe('abcnew');
  });

  it('takes marked words: other ones for a line that is used already, new lines for the rest', () => {
    const mark = (from: number, to: number) => ({ entry: { assetId: 'talk', from, to }, start: from, end: to + 0.8 });
    expect(withWords([line('a', 0, 2.8), line('b', 3, 8.8, { out: 'Said again later' })], [mark(5, 6), mark(20, 21)], 'a')).toEqual([
      { id: 'a' }, { assetId: 'talk', from: 20, to: 21 }, { id: 'b', from: 5, to: 6, out: null },
    ]);
  });

  it('moves a line up, down and to the end', () => {
    expect(ids(withMoved(paper, 'c', 'a'))).toBe('cab');
    expect(ids(withMoved(paper, 'a', 'c'))).toBe('bac');
    expect(ids(withMoved(paper, 'a', null))).toBe('bca');
    expect(ids(withMoved(paper, 'b', 'b'))).toBe('abc');
  });

  it('shows a line there was only no room for as free, and takes it back to its place', () => {
    const list = [line('a', 0, 2.8, { out: 'No room for it' }), line('b', 3, 8.8)];
    expect(fatesOf(script, list).map(whyNot)).toEqual([undefined, undefined, undefined]);
    expect(whyNot({ used: [], out: line('a', 0, 2.8, { out: 'False start' }) })).toBe('False start');
    expect(withRest(list, script)).toEqual([{ id: 'a', out: null }, { id: 'b' }, { assetId: 'talk', from: 9, to: 10 }]);
    expect(withRest([line('a', 0, 2.8, { out: 'False start' }), line('b', 3, 8.8), line('c', 9, 10.8)], script)).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  });

  it('tells what a suggestion came to, with and without a length', () => {
    expect(whatCame({ lines: 131, leftOut: 1, seconds: 419 })).toBe('131 lines in the order they were recorded. 1 line left out, with the reason. Take back what you need.');
    expect(whatCame({ lines: 16, leftOut: 116, noRoom: 115, seconds: 54.1 })).toMatch(/^Whole stretches that say the most.* Click a line on the left/);
    expect(whatCame({ lines: 4, leftOut: 0, noRoom: 0, seconds: 12 })).toBe('There is room for all of it: 4 lines, 0:12. Nothing was said twice.');
  });

  it('says beforehand which shape the timeline will have', () => {
    const open = makeSequence({ width: 1080, height: 1920 });
    const shape = (more: Partial<Asset>, kind: ProjectKind = 'clip', lines = paper) => usualShape({ kind, assets: { talk: { ...asset, ...more } } }, lines, [script], open);
    expect(shape({ width: 1280, height: 720 })).toBe('As recorded, 16:9');
    expect(shape({ width: 2560, height: 1080 })).toBe('As recorded, 2560 × 1080');
    expect(shape({ width: 1280, height: 720 }, 'ad')).toBe('As the open timeline, 9:16');
    expect(shape({ kind: 'audio' })).toBe('As the open timeline, 9:16');
    // Nothing chosen yet: whatever stands on the left.
    expect(shape({ width: 1280, height: 720 }, 'clip', [])).toBe('As recorded, 16:9');
  });

  it('is shown with numbers for the used lines, a name where somebody else goes on, and without the words that nobody will hear', () => {
    const spoken: Script = { ...script, words: script.words.map((w) => ({ ...w, speaker: w.index < 3 ? 'Ana' : 'Ben' })) };
    const rows = rowsOf([line('x', 0, 2.8), line('y', 3, 8.8), line('z', 9, 10.8, { out: 'False start' }), line('v', 9, 10.8)], [spoken], [{ id: 'x', start: 0, end: 2.9 }, { id: 'y', start: 3, end: 4.9 }, { id: 'y', start: 7, end: 8.9 }, { id: 'v', start: 9, end: 11 }]);
    expect(rows.map((r) => [r.number, r.speaker, r.runs.map((run) => (run.on ? run.text : `-${run.text}-`)).join(' '), Number(r.seconds.toFixed(1))])).toEqual([
      [1, 'Ana', 'It took years.', 2.9], [2, 'Ben', 'Then, one -day, it- was done.', 3.8], [0, undefined, 'Nobody knew.', 1.8], [3, undefined, 'Nobody knew.', 2],
    ]);
  });

  it('only counts a row as new when something about it changed', () => {
    const heard = [{ id: 'a', start: 0, end: 1 }, { id: 'b', start: 1, end: 2 }];
    const before = rowsOf(paper, [script], heard);
    const [a, b, c] = keepRows(before, rowsOf([{ ...paper[0]! }, { ...paper[1]!, over: 'dog' }, paper[2]!], [script], heard));
    expect([a === before[0], b === before[1], c === before[2]]).toEqual([true, false, true]);
    expect(b!.line.over).toBe('dog');
  });

  it('shows what was left out where it was said, however the used lines are ordered', () => {
    const at = (assetId: string, start: number) => ({ assetId, start });
    expect(weave([at('a', 50), at('b', 1), at('a', 10)], [at('a', 20), at('a', 60), at('a', 21), at('b', 0)])).toEqual([at('b', 0), at('a', 50), at('a', 60), at('b', 1), at('a', 10), at('a', 20), at('a', 21)]);
  });
});
