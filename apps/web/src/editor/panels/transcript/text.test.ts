import { describe, expect, it } from 'vitest';
import { corrections, doubtsIn, fillersIn, isRun, layOut, looksLikeName, nextSentence, sameElsewhere, search, spanOf, textOf, wordAt, type SpokenWord } from './text';

/** "a b | c" : one word every 0.4 s, `|` adds a second of silence, "Name:" changes the speaker. */
function say(script: string, assetId = 'a'): SpokenWord[] {
  const out: SpokenWord[] = [];
  let at = 0;
  let speaker: string | undefined;
  for (const token of script.split(/\s+/).filter(Boolean)) {
    if (token === '|') at += 1;
    else if (/^\w+:$/.test(token)) speaker = token.slice(0, -1);
    else {
      out.push({ text: token, start: at, end: at + 0.3, assetId, index: out.length, ...(speaker ? { speaker } : {}) });
      at += 0.4;
    }
  }
  return out;
}

const shown = (words: SpokenWord[], heard: SpokenWord[], minPause = 0.7) =>
  layOut(words, { a: { words: heard } }, minPause).map((p) => p.parts.map((x) => (isRun(x) ? x.text : `(${x.seconds.toFixed(1)})`)).join(' '));

describe('layOut', () => {
  it('starts a paragraph with every speaker and shows long pauses', () => {
    const words = say('Maya: How did it start? Tom: With a loan. | Then nothing.');
    expect(shown(words, words)).toEqual(['How did it start?', 'With a loan. (1.1) Then nothing.']);
  });

  it('follows a person who says that somebody else speaks, though the recording was heard as one voice', () => {
    const heard = say('It began with a loan. Whose loan? My aunt lent it to me.');
    const words = heard.map((w): SpokenWord => ({ ...w, speaker: w.index === 5 || w.index === 6 ? 'Tom' : 'Maya' }));
    expect(shown(words, heard)).toEqual(['It began with a loan.', 'Whose loan?', 'My aunt lent it to me.']);
    expect(new Set(layOut(words, { a: { words: heard } }, 0.7).map((p) => p.key)).size).toBe(3);
  });

  it('remembers where each word begins in its run', () => {
    const words = say('one two | three');
    const [p] = layOut(words, { a: { words } }, 0.7);
    expect(p!.parts).toEqual([{ text: 'one two', first: 0, at: [0, 4] }, { after: 1, seconds: expect.closeTo(1.1) as number }, { text: 'three', first: 2, at: [0] }]);
  });

  it('keeps every other paragraph as it was when words are cut from one', () => {
    const long = say(Array.from({ length: 30 }, (_, i) => `word${i} is said right here now.`).join(' '));
    const cut = long.filter((w) => w.index < 10 || w.index > 14);
    const before = layOut(long, { a: { words: long } }, 0.7);
    const after = layOut(cut, { a: { words: long } }, 0.7);
    expect(before.length).toBeGreaterThan(2);
    expect(after.map((p) => p.key)).toEqual(before.map((p) => p.key));
    expect(after.slice(1).map((p) => p.parts.map((x) => (isRun(x) ? x.text : '')))).toEqual(before.slice(1).map((p) => p.parts.map((x) => (isRun(x) ? x.text : ''))));
  });

  it('tells a laugh from a pause, for as long as it is in the edit', () => {
    const words = say('He bought two. | | No way. | Really.');
    const gapsOf = (list: SpokenWord[]) => layOut(list, { a: { words, reactions: [{ start: 1.5, end: 2.4 }] } }, 0.7).flatMap((p) => p.parts.filter((x) => !isRun(x)));
    expect(gapsOf(words)).toEqual([{ after: 2, seconds: expect.closeTo(0.9) as number, reaction: true }, { after: 4, seconds: expect.closeTo(1.1) as number }]);
    // Its words are still far apart in the recording, but no longer in the edit.
    const tight = words.map((w, i) => ({ ...w, start: w.start - (i > 2 ? 1.3 : 0), end: w.end - (i > 2 ? 1.3 : 0) }));
    expect(gapsOf(tight)[0]).toEqual({ after: 2, seconds: expect.closeTo(0.8) as number });
  });

  it('marks a pause that somebody wants to keep', () => {
    const words = say('He bought two. | No way. | Really.');
    const pauses = layOut(words, { a: { words } }, 0.7, new Set([2])).flatMap((p) => p.parts.filter((x) => !isRun(x)));
    expect(pauses).toMatchObject([{ after: 2, meant: true }, { after: 4 }]);
    expect(pauses[1]).not.toHaveProperty('meant');
  });

  it('gives a line that is heard twice two paragraphs with their own keys', () => {
    const words = say('We nearly lost it.');
    const twice = [...words, ...words.map((w) => ({ ...w, start: w.start + 5, end: w.end + 5 }))];
    const keys = layOut(twice, { a: { words } }, 9).map((p) => p.key);
    expect(keys).toEqual(['a:0', 'a:0#2']);
  });
});

describe('positions', () => {
  const words = say('We had nine days | of cash left.');
  it('finds the word at a time, and none in a silence', () => {
    expect(wordAt(words, 0)).toBe(0);
    expect(wordAt(words, 0.85)).toBe(2);
    expect(wordAt(words, 1.7)).toBe(3);
    expect(wordAt(words, 2.3)).toBe(-1);
    expect(wordAt(words, -1)).toBe(-1);
  });
  it('turns a stretch of time into words', () => {
    expect(spanOf(words, 0.35, 1.3)).toEqual({ from: 1, to: 2 });
    expect(spanOf(words, 1.6, 2.4)).toBeNull();
    expect(spanOf(words, 100, 200)).toBeNull();
  });
  it('steps by sentence', () => {
    const two = say('One two. Three four. Five.');
    expect(nextSentence(two, 0, 1)).toBe(2);
    expect(nextSentence(two, 3, -1)).toBe(2);
    expect(nextSentence(two, 2, -1)).toBe(0);
    expect(nextSentence(two, 4, 1)).toBe(4);
  });
});

describe('search', () => {
  const words = say("It's our bakery. The bakery's oven, the BAKERY itself.");
  it('ignores case and punctuation and lets the last word be unfinished', () => {
    expect(search(words, 'bakery').map((s) => s.from)).toEqual([2, 4, 7]);
    expect(search(words, 'the baker').map((s) => [s.from, s.to])).toEqual([[3, 4], [6, 7]]);
    expect(search(words, 'its our')).toEqual([{ from: 0, to: 1 }]);
  });
  it('finds nothing for nothing', () => expect(search(words, ' . ')).toEqual([]));
});

describe('marks', () => {
  it('joins neighbouring fillers and doubtful words', () => {
    const words = say('So um, uh we left').map((w, i) => (i === 4 ? { ...w, confidence: 0.3 } : { ...w, confidence: 0.9 }));
    expect(fillersIn(words)).toEqual([{ from: 1, to: 2 }]);
    expect(doubtsIn(words)).toEqual([{ from: 4, to: 4 }]);
  });
});

describe('corrections', () => {
  const words = say('We use led julie daily');
  it('changes only what differs', () => expect(corrections(words, { from: 0, to: 1 }, 'We used')).toEqual([{ assetId: 'a', index: 1, text: 'used' }]));
  it('joins words when fewer are typed', () =>
    expect(corrections(words, { from: 2, to: 3 }, 'Ledgerly')).toEqual([{ assetId: 'a', index: 2, text: 'Ledgerly' }, { assetId: 'a', index: 3, text: '' }]));
  it('hangs extra words on the last one', () => expect(corrections(words, { from: 4, to: 4 }, 'every day')).toEqual([{ assetId: 'a', index: 4, text: 'every day' }]));
  it('keeps the words in the middle of a passage where they are said', () =>
    expect(corrections(say('for year and got to roles from'), { from: 0, to: 6 }, 'for years I baked and got rolls from').map(({ index, text }) => [index, text])).toEqual([[1, 'years I baked'], [4, 'rolls'], [5, '']]));
  it('takes the place of words that were never said along', () =>
    expect(corrections(say('Okay so yeah I went'), { from: 1, to: 4 }, 'I went').map(({ index, text }) => [index, text])).toEqual([[1, 'I'], [2, ''], [3, '']]));
  it('does nothing for an empty text', () => expect(corrections(words, { from: 4, to: 4 }, ' ')).toEqual([]));
  it('finds the same words elsewhere, but not the ones being fixed', () => {
    const more = say('Led julie said led julie, and Led Julie.');
    expect(sameElsewhere(more, { from: 0, to: 1 })).toEqual([{ from: 3, to: 4 }, { from: 6, to: 7 }]);
    expect(textOf(more, { from: 3, to: 4 })).toBe('led julie,');
  });
  it('knows a name by a capital letter where no sentence begins', () => {
    const talk = say('There we go. Then Halden said there it is. Holden came. I think I\'m late, said Holden. There.');
    const named = (word: string) => looksLikeName(talk, { from: talk.findIndex((w) => w.text.startsWith(word)), to: talk.findIndex((w) => w.text.startsWith(word)) });
    expect(['Halden', 'Holden'].map(named)).toEqual([true, true]);
    expect(['There', 'Then', 'I', 'I\'m', 'go'].map(named)).toEqual([false, false, false, false, false]);
  });
});
