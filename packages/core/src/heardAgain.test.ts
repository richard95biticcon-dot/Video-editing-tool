import { beforeEach, describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { makeAsset } from './defaults';
import { newNumbers, renumberedSteps, withTypedIn } from './heardAgain';
import { undo } from './history';
import type { Transcript, TranscriptWord } from './types';

/** A word every 0.4 seconds. `late` moves them all, `rough` each one by a little. */
const spoken = (text: string, { late = 0, rough = 0 } = {}): TranscriptWord[] => text.split(' ').map((word, i) => {
  const start = i * 0.4 + late + (rough && i ? rough * Math.sin(i) : 0);
  return { text: word, start, end: start + 0.35 };
});
const TEXT = 'So um today I sit down with Tom O caffer who runs the bakery and the oven in the back of the shop in Leeds';

let e: Editor;
let talk: Transcript;
/** The page has the new transcript already when it asks for this. */
const hearAgain = (words: TranscriptWord[]) => {
  const before = talk.words;
  talk.words = words;
  e.run('recount_words', { assetId: 'talk', before });
};
const numberOf = (word: string) => talk.words.findIndex((w) => w.text === word);
const fix = (...words: [string, string][]) => e.run('fix_words', { words: words.map(([heard, text]) => ({ assetId: 'talk', index: numberOf(heard), text })) });
/** What the captions show, and the word of the transcript that they say it is. */
const shown = () => e.track('captions').clips.flatMap((c) => c.caption!.words.map((w): [string, string | undefined] => [w.text, w.ref && talk.words[Number(w.ref.split(':')[1])]!.text]));

beforeEach(() => {
  talk = { assetId: 'talk', language: 'en', provider: 'x', words: spoken(TEXT) };
  e = new Editor({ transcripts: { talk } });
  e.project = { ...e.project, assets: { ...e.project.assets, talk: makeAsset({ id: 'talk', kind: 'video', name: 'Talk.mov', duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true }) } };
  e.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 12 });
});

describe('corrections, when a recording is listened to again', () => {
  it('go along with their word, whatever number it has now', () => {
    fix(['Leeds', 'Leeds.'], ['bakery', 'Bakery']);
    hearAgain(spoken(TEXT.replace('So um today', 'Today')));
    expect(e.project.fixes).toEqual({ [`talk:${numberOf('Leeds')}`]: 'Leeds.', [`talk:${numberOf('bakery')}`]: 'Bakery' });
  });

  it('are gone where the word is right by itself now, or another one was heard', () => {
    fix(['Leeds', 'Leigh'], ['runs', 'ran'], ['shop', 'Shop']);
    hearAgain(spoken(TEXT.replace('Leeds', 'Leigh').replace('runs', 'owns').replace('um ', '')));
    expect(e.project.fixes).toEqual({ [`talk:${numberOf('shop')}`]: 'Shop' });
  });

  it('keep the halves of a name together, or let go of both', () => {
    fix(['O', 'Okafor'], ['caffer', '']);
    hearAgain(spoken(TEXT.replace('um ', '')));
    expect(e.project.fixes).toEqual({ [`talk:${numberOf('O')}`]: 'Okafor', [`talk:${numberOf('caffer')}`]: '' });
    hearAgain(spoken(TEXT.replace('caffer', 'coffer')));
    expect(e.project.fixes).toEqual({});
  });

  it('do not move to the same word a moment later when the first one is written differently now', () => {
    talk.words = spoken('it cost eighty-four thousand Eighty-four thousand pounds a year');
    e.run('fix_words', { words: [{ assetId: 'talk', index: 2, text: '84' }, { assetId: 'talk', index: 4, text: 'EIGHTY-FOUR' }] });
    const [it, cost, first, , ...rest] = talk.words as [TranscriptWord, TranscriptWord, TranscriptWord, TranscriptWord, ...TranscriptWord[]];
    hearAgain([it, cost, { ...first, text: '84,000', end: first.end + 0.4 }, ...rest]);
    expect(e.project.fixes).toEqual({ 'talk:3': 'EIGHTY-FOUR' });
  });

  it('of other recordings stay as they are', () => {
    e.run('fix_words', { words: [{ assetId: 'ast_wide', index: 3, text: 'Cutroom' }] });
    hearAgain(spoken(TEXT.replace('So um today', 'Today')));
    expect(e.project.fixes).toEqual({ 'ast_wide:3': 'Cutroom' });
  });
});

describe('captions, when a recording is listened to again', () => {
  it('belong to the words they show, also when the times of a file are rough and words come several times', () => {
    e.run('add_captions', {});
    const before = shown();
    expect(before).toHaveLength(TEXT.split(' ').length);
    hearAgain(spoken(TEXT.replace('So um today', 'Today'), { late: 0.5, rough: 0.15 }));
    expect(shown().filter(([said, word]) => said !== word)).toEqual([['So', undefined], ['um', undefined], ['today', 'Today']]);
    expect(shown().map(([said]) => said)).toEqual(before.map(([said]) => said));
  });

  it('change with a correction that is made afterwards', () => {
    e.run('add_captions', {});
    hearAgain(spoken(TEXT.replace('um ', '')));
    fix(['shop', 'Shop!']);
    expect(shown().filter(([said, word]) => said !== word && said !== 'um')).toEqual([['Shop!', 'shop']]);
  });

  it('take the word that is said at the moment when it is written in another way', () => {
    e.run('add_captions', {});
    hearAgain(spoken(TEXT.replace('sit', 'sat').replace('bakery', 'Backery')));
    expect(shown().filter(([said, word]) => said !== word)).toEqual([['sit', 'sat'], ['bakery', 'Backery']]);
  });
});

describe('words that were typed in where none were heard', () => {
  const pause = (words: TranscriptWord[]) => words.map((w, i) => (i > 3 ? { ...w, start: w.start + 3, end: w.end + 3 } : w));
  const heard = (reactions: Transcript['reactions'] = []): Transcript => ({ ...talk, words: pause(talk.words).map((w) => ({ ...w, speaker: 'Tom' })), reactions });
  const WHOLE = [{ start: 0, end: 20 }];
  const added = (transcript: Transcript, words: string) => transcript.words.filter((w) => words.split(' ').includes(w.text)).map((w) => [w.text, Number(w.start.toFixed(2)), Number(w.end.toFixed(2)), w.speaker]);

  it('lie where it is loud in the gap', () => {
    const { transcript, left, added: at } = withTypedIn(heard([{ start: 2.6, end: 4 }]), [{ after: 3, text: 'we never slept' }], WHOLE);
    expect([left, at]).toEqual([[], [{ from: 4, to: 6 }]]);
    expect(added(transcript, 'we never slept')).toEqual([['we', 2.48, 2.84, 'Tom'], ['never', 2.84, 3.48, 'Tom'], ['slept', 3.48, 4.12, 'Tom']]);
    expect(transcript.words.map((w) => w.start)).toEqual(transcript.words.map((w) => w.start).sort((a, b) => a - b));
  });

  it('come right after the word before where nothing is loud, and in front of the first', () => {
    const { transcript } = withTypedIn(heard(), [{ after: 3, text: 'never ever' }, { after: talk.words.length - 1, text: 'Bye' }], WHOLE);
    expect(added(transcript, 'never ever Bye').map(([text]) => text)).toEqual(['never', 'ever', 'Bye']);
    expect(added(transcript, 'never')[0]![1]).toBeCloseTo(1.55, 2);
    const late = withTypedIn({ ...talk, words: spoken(TEXT, { late: 2 }) }, [{ after: -1, text: 'Hello there.' }], WHOLE).transcript.words;
    expect(late.slice(0, 3).map((w) => w.text)).toEqual(['Hello', 'there.', 'So']);
  });

  it('lie where the recording can be heard', () => {
    const typed = (...shown: [number, number][]) => withTypedIn(heard([{ start: 1.6, end: 2.4 }]), [{ after: 3, text: 'never ever' }], shown.map(([start, end]) => ({ start, end })));
    // The part with the noise was cut out.
    expect(added(typed([0, 1.55], [2.6, 20]).transcript, 'never')[0]![1]).toBe(2.6);
    expect(typed([0, 1.55]).left).toHaveLength(1);
  });

  it('are handed back where there is no time for them', () => {
    const { transcript, left } = withTypedIn(talk, [{ after: 3, text: 'never ever slept' }], WHOLE);
    expect([transcript.words, left]).toEqual([talk.words, [{ after: 3, text: 'never ever slept' }]]);
  });

  it('leave corrections, captions and undo on their words', () => {
    talk.words = pause(talk.words);
    fix(['Leeds', 'Leigh']);
    e.run('add_captions', {});
    fix(['shop', 'Shop'], ['back', 'Back']);
    const numbers = (after: TranscriptWord[]) => newNumbers(e.project, 'talk', talk.words, after);
    const { transcript } = withTypedIn(talk, [{ after: 3, text: 'we never slept' }], WHOLE);
    const map = numbers(transcript.words);
    hearAgain(transcript.words);
    e.history = renumberedSteps(e.history, 'talk', map);
    expect(e.project.fixes).toEqual({ [`talk:${numberOf('Leeds')}`]: 'Leigh', [`talk:${numberOf('shop')}`]: 'Shop', [`talk:${numberOf('back')}`]: 'Back' });
    const back = undo(e.project, e.history)!;
    expect(back.project.fixes).toEqual({ [`talk:${numberOf('Leeds')}`]: 'Leigh' });
    const words = back.project.sequences[back.project.activeSequenceId]!.tracks.flatMap((t) => t.clips.flatMap((c) => c.caption?.words ?? []));
    expect(words.find((w) => w.text === 'shop')!.ref).toBe(`talk:${numberOf('shop')}`);
  });
});

it('keeps a word as somebody wrote it, also where a rule would write it in another way', () => {
  e.run('replace_words', { find: 'today', replace: 'Halden', remember: true });
  fix(['today', 'today']);
  hearAgain(spoken(TEXT.replace('um ', '')));
  expect(e.project.fixes).toEqual({ [`talk:${numberOf('today')}`]: 'today' });
});
