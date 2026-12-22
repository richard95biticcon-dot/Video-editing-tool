import { makeAsset, makeProject, type PaperLine } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { fatesOf, heardIn, keepRows, marksOf, mayTalk, newEntry, rowsOf, runsOf, scriptOf, textOfLine, weave, withMoved, withNew, withWords, wordsTouched, type Script } from './lines';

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

  it('knows which line is heard when, also where several run on without a cut', () => {
    expect(heardIn([{ assetId: 'talk', start: 0.2, end: 1.9, lines: ['a', 'b'] }, { assetId: 'talk', start: 2.1, end: 3, lines: ['c'] }], paper)).toEqual([
      { id: 'a', assetId: 'talk', start: 0.2, end: 1 }, { id: 'b', assetId: 'talk', start: 1, end: 1.9 }, { id: 'c', assetId: 'talk', start: 2.1, end: 3 },
    ]);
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
