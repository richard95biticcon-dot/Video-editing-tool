import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { describeSpoken, describeTranscript } from './describe';
import { ownSounds, ownTimes, reactionsIn } from './reactions';
import { pauseRanges, timelineReactions, type Range } from './transcripts';
import type { Transcript, TranscriptWord } from './types';

const VOICE = 120;
/** A hundred levels a second: a quiet room, voices where words are, and whatever else is heard. */
function heard(words: readonly TranscriptWord[], seconds: number, others: [number, number, number][] = [], room = 6) {
  const data = new Uint8Array(seconds * 100).fill(room);
  for (const [from, to, level] of [...words.map((w): [number, number, number] => [w.start, w.end, VOICE]), ...others]) data.fill(level, Math.round(from * 100), Math.round(to * 100));
  return { sampleRate: 48000, bucket: 480, data };
}
const said = (list: [string, number, number][]): TranscriptWord[] => list.map(([text, start, end]) => ({ text, start, end }));
/** To a tenth of a second. */
const about = (ranges: readonly Range[]): number[][] => ranges.map((r) => [r.start, r.end].map((s) => Math.round(s * 10) / 10));

//                 0                1                 2                     3                   4
const words = said([['He', 1, 1.2], ['bought', 1.2, 1.6], ['two.', 1.6, 2], ['No', 5, 5.3], ['way.', 5.3, 5.8]]);

describe('reactionsIn', () => {
  it('hears a laugh between two words, and nothing in a pause', () => {
    expect(reactionsIn(words, heard(words, 8))).toEqual([]);
    expect(about(reactionsIn(words, heard(words, 8, [[2.6, 3.5, 110]])))).toEqual([[2.6, 3.5]]);
  });

  it('hears one before the first word and after the last', () => {
    expect(about(reactionsIn(words, heard(words, 8, [[0, 0.7, 140], [6.2, 7.6, 140]])))).toEqual([[0, 0.7], [6.2, 7.6]]);
  });

  it('takes a row of short sounds as one laugh, and leaves out a cough', () => {
    const laugh: [number, number, number][] = [0, 1, 2, 3].map((i) => [2.6 + i * 0.35, 2.75 + i * 0.35, 200]);
    expect(about(reactionsIn(words, heard(words, 8, laugh)))).toEqual([[2.6, 3.8]]);
    expect(reactionsIn(words, heard(words, 8, [[3, 3.2, 200]]))).toEqual([]);
  });

  it('does not mistake the end of a word for a laugh', () => {
    expect(reactionsIn(words, heard(words, 8, [[2, 2.3, VOICE], [4.8, 5, VOICE]]))).toEqual([]);
  });

  it('goes by the loudness of the recording itself', () => {
    const { data, ...rest } = heard(words, 8, [[2.6, 3.5, 110]]);
    expect(about(reactionsIn(words, { ...rest, data: data.map((level) => level / 8) }))).toEqual([[2.6, 3.5]]);
  });

  it('says nothing where music or noise runs under everything', () => {
    expect(reactionsIn(words, heard(words, 8, [], 100))).toEqual([]);
    expect(reactionsIn(words, heard([], 8, [], 0))).toEqual([]);
    expect(reactionsIn([], heard(words, 8))).toEqual([]);
  });
});

describe('ownTimes', () => {
  /** What is heard, and what the transcriber made of it. */
  const timed = (list: [string, number, number][], sounds: [number, number][], room?: number) => {
    const written = said(list);
    return ownTimes(written, heard([], 8, sounds.map(([from, to]) => [from, to, VOICE]), room)).map((w) => [w.text, Math.round(w.start * 100) / 100, Math.round(w.end * 100) / 100]);
  };

  it('begins a word after a rest where it is heard, also over the stop inside it', () => {
    const [thought, something, had] = timed([['thought', 1, 1.4], ['something', 1.98, 2], ['had', 2, 2.3]], [[1, 1.4], [1.6, 1.75], [1.8, 2.3]]);
    expect([thought, had]).toEqual([['thought', 1, 1.4], ['had', 2, 2.3]]);
    expect(something).toEqual(['something', expect.closeTo(1.6, 1), 2]);
  });

  it('shares the sound among several that were squeezed together, by their letters', () => {
    const [, the, show] = timed([['Shift.', 1, 1.4], ['The', 1.94, 1.96], ['show', 1.96, 2.02], ['about', 2.02, 2.4]], [[1, 1.4], [1.67, 2.4]]);
    expect(the![1]).toBeCloseTo(1.65, 1);
    expect(show).toEqual(['show', the![2], 2.02]);
    expect(((show![2] as number) - (show![1] as number)) / ((the![2] as number) - (the![1] as number))).toBeCloseTo(4 / 3, 1);
  });

  it('takes no more than a word can last, and nothing of the word before', () => {
    // Somebody talks on, and the transcriber wrote only "a" of it.
    expect(timed([['cat', 1, 1.4], ['a', 2.98, 3], ['dog', 3, 3.4]], [[1, 3.4]])[1]).toEqual(['a', 2.87, 3]);
    expect(timed([['cat', 1, 1.4], ['something', 1.5, 1.52]], [[1, 1.52]])[1]).toEqual(['something', 1.4, 1.52]);
  });

  it('leaves alone what has time enough, what is silent before, and what music covers', () => {
    const list: [string, number, number][] = [['No', 1, 1.2], ['way.', 2, 2.4], ['Really', 4, 4.05]];
    expect(timed(list, [[1, 1.2], [1.5, 2.4], [4, 4.05]])).toEqual(list);
    expect(timed([['No', 1, 1.2], ['Really', 1.9, 1.95]], [[1, 1.2], [1.5, 1.95]], 110)[1]).toEqual(['Really', 1.9, 1.95]);
  });
});

describe('ownSounds', () => {
  const heardBeside = (word: [string, number, number], sound: Range) => {
    const list = said([['nobody', 1, 1.3], word, ['people', 2.6, 3]]);
    return { list, ...ownSounds(list, [sound]) };
  };

  it('gives a word that was squeezed beside its own sound the time of it', () => {
    const before = heardBeside(['pretends', 1.92, 1.98], { start: 1.4, end: 1.87 });
    expect(before.reactions).toEqual([]);
    expect(before.words[1]).toEqual({ text: 'pretends', start: 1.4, end: 1.98 });
    const behind = heardBeside(['pretends', 1.4, 1.44], { start: 1.5, end: 2 });
    expect(behind.words[1]).toEqual({ text: 'pretends', start: 1.4, end: 2 });
    expect(behind.words.map((w) => w.text)).toEqual(['nobody', 'pretends', 'people']);
  });

  it('leaves a sound alone that no such word stands beside, or that is too long for it', () => {
    for (const [word, sound] of [
      [['pretends', 2, 2.5], { start: 1.4, end: 1.87 }],
      [['pretends', 2.3, 2.35], { start: 1.4, end: 1.87 }],
      [['is', 1.9, 1.92], { start: 1.4, end: 1.87 }],
      [['pretends', 2.5, 2.55], { start: 1.35, end: 2.45 }],
    ] as [[string, number, number], Range][]) {
      const { list, words, reactions } = heardBeside(word, sound);
      expect(reactions).toEqual([sound]);
      expect(words).toEqual(list);
    }
  });
});

describe('a laugh between the words', () => {
  const laugh = { start: 2.9, end: 3.8 };
  const make = (reactions: Transcript['reactions'] = [laugh]) => {
    const transcript: Transcript = { assetId: 'ast_wide', language: 'en', provider: 'test', words, reactions };
    const e = new Editor({ transcripts: { ast_wide: transcript } });
    e.run('add_clip', { assetId: 'ast_wide', from: 1, to: 6 });
    return e;
  };
  const pauses = (e: Editor, options: { reactions?: boolean } = {}) => pauseRanges(e.project, e.seq, e.options.transcripts!, { minSeconds: 0.5, padding: 0.1, ...options });
  /** What is left of the recording, in its own seconds. */
  const left = (e: Editor) => about(e.track('main').clips.map((c) => ({ start: c.sourceIn, end: c.sourceIn + c.duration / 30 })));

  it('is found on the timeline where it is heard', () => {
    const [found, ...more] = timelineReactions(make().project, make().seq, make().options.transcripts!);
    expect(more).toEqual([]);
    expect(found!.assetId).toBe('ast_wide');
    expect(found!.start).toBeCloseTo(1.9);
    expect(found!.end).toBeCloseTo(2.8);
  });

  it('stays with a breath around it when pauses are cut out', () => {
    const e = make();
    expect(e.run<{ pauses: number }>('tighten_speech', { maxPause: 0.5, fillers: false, keep: 0.1 }).pauses).toBe(1);
    expect(left(e)).toEqual([[1, 4.4], [4.9, 6]]);
  });

  it('goes with the pauses when that is asked for', () => {
    const e = make();
    e.run('tighten_speech', { maxPause: 0.5, fillers: false, keep: 0.1, reactions: true });
    expect(left(e)).toEqual([[1, 2.1], [4.9, 6]]);
  });

  it('leaves a gap with nothing in it as it was before', () => {
    expect(pauses(make([]))).toEqual(pauses(make(), { reactions: true }));
    expect(pauses(make([]))).toHaveLength(1);
  });

  it('keeps no clip alive in which nobody says a word', () => {
    const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words, reactions: [laugh] } } });
    e.run('add_clip', { assetId: 'ast_wide', from: 2.5, to: 4.5 });
    expect(pauses(e)).toEqual([]);
  });

  it('is read out to the copilot between the lines', () => {
    expect(describeTranscript(words, { reactions: [laugh] }).split('\n')).toEqual(['[1-2] w0-2: He bought two.', '[2.9-3.8] no words: a laugh, a clap, or a line that was missed', '[5-5.8] w3-4: No way.']);
    const e = make();
    expect(describeSpoken(e.project, e.seq, e.options.transcripts!)).toContain('[1.9-2.8] no words');
    expect(describeSpoken(e.project, e.seq, { ast_wide: { ...e.options.transcripts!.ast_wide!, reactions: undefined } as Transcript })).not.toContain('no words');
  });
});
