import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { BRISK, languageName, lettersFor, linesToDub, paceFor, readTranslation, secondsToSay, spokenLines, writtenOn } from './dub';
import type { Transcript, TranscriptWord } from './types';

/** "Hello.1-1.5 there.1.6-2": words with their times. */
const said = (text: string, speaker?: string): TranscriptWord[] => text.split(' ').map((entry) => {
  const [, word, start, end] = /^(.+?)@([\d.]+)-([\d.]+)$/.exec(entry)!;
  return { text: word!, start: Number(start), end: Number(end), ...(speaker ? { speaker } : {}) };
});
const heard = (assetId: string, ...words: TranscriptWord[][]): Transcript => ({ assetId, language: 'en', provider: 'test', words: words.flat() });

const TALK = heard('ast_wide',
  said('Hello@1-1.4 and@1.4-1.6 welcome@1.6-2.2 back.@2.2-2.6 Right.@2.8-3.1', 'Ana'),
  said('This@4-4.3 pan@4.3-4.6 never@4.6-5 sticks.@5-5.6', 'Ben'),
  said('It@10-10.2 costs@10.2-10.6 forty@10.6-11 euros.@11-11.5', 'Ana'));

describe('the lines of a timeline', () => {
  const editor = (words = TALK) => new Editor({ transcripts: { [words.assetId]: words } });
  const lines = (e: Editor) => linesToDub(e.project, e.seq, e.options.transcripts!);

  it('are sentences, with a scrap of one said together with the line before it', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 20 });
    expect(lines(e).map(({ text, speaker, at, until }) => ({ text, speaker, at, until }))).toEqual([
      { text: 'Hello and welcome back. Right.', speaker: 'Ana', at: 1, until: 3.1 },
      { text: 'This pan never sticks.', speaker: 'Ben', at: 4, until: 5.6 },
      { text: 'It costs forty euros.', speaker: 'Ana', at: 10, until: 11.5 },
    ]);
  });

  it('end before the next one begins, and do not go on far into a silence', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 20 });
    const [first, second, last] = lines(e);
    expect(first!.latest).toBeCloseTo(3.88);
    // Four seconds are free after it, of which it gets one.
    expect(second!.latest).toBeCloseTo(6.6);
    expect(last!.latest).toBeCloseTo(12.5);
  });

  it('do not run on past the end of the video', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 11.8 });
    expect(lines(e).at(-1)!.latest).toBeCloseTo(11.8);
  });

  it('go across a cut, and name both clips', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 4, to: 4.6 });
    e.run('add_clip', { assetId: 'ast_wide', at: 0.6, from: 4.6, to: 6 });
    const [only, ...rest] = lines(e);
    expect(rest).toEqual([]);
    expect(only!.text).toBe('This pan never sticks.');
    expect(only!.clipIds).toEqual(e.track('main').clips.map((c) => c.id));
  });

  it('of two people who speak at once stay whole, and nobody has to be faster than the original', () => {
    const [ana, ben] = [heard('ast_wide', said('One@0-1 long@1-2 thought@2-3 here.@3-4', 'Ana')), heard('ast_voice', said('Well@1.5-2 yes@2-2.5 of@2.5-2.7 course.@2.7-3.2', 'Ben'))];
    const e = new Editor({ transcripts: { ast_wide: ana, ast_voice: ben } });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6 });
    e.run('add_clip', { assetId: 'ast_voice', at: 0, from: 0, to: 6, role: 'voice' });
    expect(lines(e).map(({ text, at, latest }) => [text, at, latest])).toEqual([['One long thought here.', 0, 4], ['Well yes of course.', 1.5, 4.2]]);
  });

  it('leave out a voice that only lies under another one, until it is turned up again', () => {
    const e = editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 20 });
    const lowered = (volume: number) => ({ ...e.project, sequences: { [e.seq.id]: { ...e.seq, tracks: e.seq.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, audio: { ...c.audio, under: -20, volume } } : c)) })) } } });
    const count = (volume: number) => { const project = lowered(volume); return linesToDub(project, project.sequences[e.seq.id]!, e.options.transcripts!).length; };
    expect([count(-20), count(-30), count(-6)]).toEqual([0, 0, 3]);
  });
});

describe('the time a line has', () => {
  it('is what the lines around it leave now, wherever they were moved', () => {
    const e = new Editor();
    const line = (seconds: number) => ({ original: 'a', text: 'b', seconds });
    for (const [at, seconds] of [[0, 2], [3, 2], [20, 4]] as const) {
      const { clipId } = e.run('add_clip', { assetId: 'ast_voice', at, from: 0, to: 2, role: 'voice' });
      e.project = { ...e.project, sequences: { ...e.project.sequences, [e.seq.id]: { ...e.seq, tracks: e.seq.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, line: line(seconds) } : c)) })) } } };
    }
    expect(spokenLines(e.seq).map(({ room }) => Number(room.toFixed(2)))).toEqual([2.88, 3, 4]);
  });

  it('makes a longer recording play faster, up to where nobody can follow any more, and never slower', () => {
    expect([paceFor(2, 4), paceFor(4.4, 4), paceFor(40, 4)]).toEqual([1, 1.1, 1.4]);
  });

  it('is counted in letters, of which some languages say fewer and numbers are long', () => {
    expect(secondsToSay('This pan never sticks to anything.')).toBeCloseTo(34 / 15);
    expect(secondsToSay('この鍋は焦げません')).toBeCloseTo(27 / 15);
    expect(secondsToSay('50 %')).toBeGreaterThan(secondsToSay('half'));
    // What fits by the number of letters is not hurried.
    for (const language of ['de', 'ja']) expect(paceFor(secondsToSay((language === 'de' ? 'a' : '鍋').repeat(lettersFor(3, language))), 3)).toBeLessThanOrEqual(BRISK);
  });

  it('knows languages by name', () => {
    expect([languageName('de'), languageName('und'), languageName('')]).toEqual(['German', '', '']);
  });
});

describe('what is written', () => {
  it('comes once for all the places it stands in, without what has no words', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 20 });
    const [one, again] = [0, 8].map((at) => e.run('add_text', { text: 'Shop *now*', at, duration: 3 }).clipId);
    e.run('add_text', { text: '50 %', at: 4, duration: 2 });
    e.run('add_text', { text: 'Never sticks', at: 5, duration: 2 });
    expect(writtenOn(e.seq)).toEqual([
      { text: 'Shop *now*', places: [{ clipId: one }, { clipId: again }] },
      { text: 'Never sticks', places: [{ clipId: e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text?.text === 'Never sticks')!.id }] },
    ]);
  });
});

describe('a translation from elsewhere', () => {
  const read = (text: string, count: number) => { const found = readTranslation(text, count); return found && [...found]; };

  it('is matched by its numbers, however they are written', () => {
    expect(read('1. Hallo\n2) Die Pfanne\n[3] Vierzig Euro', 3)).toEqual([[1, 'Hallo'], [2, 'Die Pfanne'], [3, 'Vierzig Euro']]);
    expect(read('1\tHallo\n2\tDie Pfanne', 2)).toEqual([[1, 'Hallo'], [2, 'Die Pfanne']]);
    expect(read('1 - Hallo\n2 – Die Pfanne', 2)).toEqual([[1, 'Hallo'], [2, 'Die Pfanne']]);
    expect(read('**1.** Hallo\n\n**2.** Die Pfanne', 2)).toEqual([[1, 'Hallo'], [2, 'Die Pfanne']]);
  });

  it('may leave out lines, begin with a greeting, and break a line in two', () => {
    expect(read('2. Die Pfanne', 3)).toEqual([[2, 'Die Pfanne']]);
    expect(read('Here you are:\n1. Hallo\nund willkommen\n3. Vierzig Euro', 3)).toEqual([[1, 'Hallo und willkommen'], [3, 'Vierzig Euro']]);
  });

  it('without numbers has to have as many lines', () => {
    expect(read('Hallo\nDie Pfanne', 2)).toEqual([[1, 'Hallo'], [2, 'Die Pfanne']]);
    expect(read('Hallo\nDie Pfanne', 3)).toBeNull();
    expect(read('', 3)).toBeNull();
  });

  it('does not take a number that belongs to the sentence for one of ours', () => {
    expect(read('3 Gründe für diese Pfanne\n1.000 Kunden sagen Ja', 2)).toEqual([[1, '3 Gründe für diese Pfanne'], [2, '1.000 Kunden sagen Ja']]);
    expect(read('1 - 2 Minuten\nDie Pfanne', 2)).toEqual([[1, '1 - 2 Minuten'], [2, 'Die Pfanne']]);
    expect(read('10. Juli\nDie Pfanne\nVierzig Euro', 3)).toEqual([[1, '10. Juli'], [2, 'Die Pfanne'], [3, 'Vierzig Euro']]);
  });
});
