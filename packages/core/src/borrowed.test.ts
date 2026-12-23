import { describe, expect, it } from 'vitest';
import { beatsOf, readBeats, repeated, rolesOfLines, type Film } from './borrowed';
import type { TranscriptWord } from './types';

/** Sentences that follow one another, each word a third of a second long. A number is a pause in seconds. */
function film(parts: readonly (string | number)[], cuts: number[] = [], after = 0.5): Film {
  const words: TranscriptWord[] = [];
  let at = 0;
  for (const part of parts) {
    if (typeof part === 'number') at += part;
    else for (const text of part.split(' ')) words.push({ text, start: at, end: (at += 1 / 3) - 0.02 });
  }
  return { seconds: at + after, cuts, words, english: true };
}
const read = (f: Film) => beatsOf(readBeats(f), f);
const roles = (f: Film) => read(f).map((b) => b.role);

describe('the beats of an ad', () => {
  it('are found by what its sentences are there for', () => {
    expect(roles(film([
      'Stop doing your invoices on Sunday night.', 'You open the spreadsheet and suddenly it is eleven.', 'That is fifty evenings a year.', 'So we built Tally.', 'You take a photo of the receipt.',
      'Then it fills in the amount and the client.', 'Twelve thousand people already use it.', 'The first month is free.', 'Download it today.',
    ]))).toEqual(['hook', 'problem', 'agitate', 'turn', 'demo', 'proof', 'offer', 'cta']);
    expect(roles(film(['Three reasons my dog stopped scratching.', 'One, there is no chicken in it.', 'Two, the pieces are small.', 'Our vet recommends it.', 'Try it on our website.']))).toEqual(['hook', 'benefit', 'proof', 'cta']);
  });

  it('take a sentence without any sign along with the one before, but not trouble until the end', () => {
    const f = film(['Your pan is lying to you.', 'Eggs stick to it every single time.', 'You know how that goes.', 'Then I found this one.', 'It lies in my kitchen now.', 'Order one below.']);
    expect(read(f).map((b) => [b.role, b.counted.words])).toEqual([['hook', 6], ['problem', 12], ['turn', 5], ['demo', 6], ['cta', 3]]);
    expect(roles(film(['Nobody tells you this.', 'It hurts.', 'And then there is the evening.', 'The morning is the same.', 'So is the afternoon.', 'And the day after that one.']))).toEqual(['hook', 'problem', 'demo']);
  });

  it('do not change for one faint sign between two that agree', () => {
    expect(roles(film(['We jumped on an egg.', 'First the usual one, on the left.', 'It breaks straight away.', 'Now ours, same height, same person.', 'Get yours.']))).toEqual(['hook', 'comparison', 'cta']);
    // A price never is one.
    expect(roles(film(['We jumped on an egg.', 'Watch this, just press the button.', 'It costs only $9.', 'Watch it glide, look at that.', 'Get yours.']))).toEqual(['hook', 'demo', 'offer', 'demo', 'cta']);
  });

  it('begin where the picture cuts, when that is close to the sentence', () => {
    const f = film(['Your pan is lying to you.', 'Eggs stick to it every single time.', 'Order one below.'], [1.7, 3, 4.6]);
    // Its sentences begin at 2 and 4.33.
    expect(read(f)).toMatchObject([{ seconds: 1.7, counted: { shots: 1, words: 6 } }, { seconds: 2.9, counted: { shots: 2, words: 7 } }, { counted: { shots: 1, words: 3 } }]);
  });

  it('are there also where nobody speaks', () => {
    expect(read(film(['Watch what this pan does to eggs.', 4, 'It is made of carbon steel.', 'Order one below.'], [], 3))).toMatchObject([{ role: 'hook' }, { role: 'demo', counted: { words: 0 } }, { role: 'mechanism' }, { role: 'cta' }]);
    // A picture first, and one at the end.
    const [first, ...others] = read(film([3, 'Eggs stick to it every single time.', 'It is made of carbon steel.'], [], 4));
    expect(first).toMatchObject({ role: 'hook', seconds: 3, counted: { words: 0 } });
    expect(others.at(-1)).toMatchObject({ role: 'cta', counted: { words: 0 } });
  });

  it('are parts of a few seconds between an opening and an ending in a silent film, and in a language it does not know', () => {
    const silent = beatsOf(readBeats({ seconds: 20, cuts: [2, 4.5, 7, 9, 12, 14, 17], words: [], english: true }), { seconds: 20, cuts: [2, 4.5, 7, 9, 12, 14, 17], words: [], english: true });
    expect(silent.map((b) => [b.role, b.seconds])).toEqual([['hook', 2], ['demo', 5], ['demo', 5], ['demo', 5], ['cta', 3]]);
    expect(silent.reduce((n, b) => n + b.counted.shots, 0)).toBe(8);
    const german = { ...film(['Deine Pfanne lügt dich an.', 'Jedes Ei klebt fest und du kratzt.', 'Diese hier ist aus Stahl.', 'Hier kannst du sie bestellen.']), english: false };
    expect(roles(german)).toEqual(['hook', 'demo', 'cta']);
    // Without a cut and without a word there is still something to fill in.
    expect(beatsOf(readBeats({ seconds: 6, cuts: [], words: [], english: true }), { seconds: 6, cuts: [], words: [], english: true }).reduce((n, b) => n + b.seconds, 0)).toBeCloseTo(6);
  });

  it('are never more than somebody would fill in, and last as long as the film together', () => {
    const f = film(Array.from({ length: 12 }, () => ['Watch this, just press the button.', 'It is rated five stars.']).flat());
    const beats = read(f);
    expect(beats).toHaveLength(10);
    expect(beats.reduce((n, b) => n + b.seconds, 0)).toBeCloseTo(f.seconds, 1);
    expect(beats.reduce((n, b) => n + b.counted.words, 0)).toBe(f.words.length);
  });
});

describe('what a text has from a film', () => {
  const { words } = film(['This is why the Halden pan never sticks.', 'Halden gives you 100 days, and on Monday I got mine for $79.']);

  it('is found: words in a row, a name, a number', () => {
    expect(repeated('Open with why the halden pan never sticks', words)).toBe('why the halden pan never');
    expect(repeated('Name the Halden once.', words)).toBe('Halden');
    expect(repeated("Say what is in Halden's box.", words)).toBe('Halden');
    expect(repeated('Give them 100 days to try it.', words)).toBe('100');
    expect(repeated('Say $79 once.', words)).toBe('79');
    // Between quotation marks two words are enough.
    expect(repeated('Say “never sticks” twice.', words)).toBe('never sticks');
    expect(repeated('Say "it lasts" twice.', words)).toBeNull();
  });

  it('is nothing when it only says what happens there', () => {
    expect(repeated('One number, one test or one real customer. Not three.', words)).toBeNull();
    expect(repeated('This is why the viewer stays. Set it on a Monday, I would say.', words)).toBeNull();
    expect(repeated('', words)).toBeNull();
    expect(repeated('Name the Halden once.', [])).toBeNull();
  });
});

describe('lines that are only written', () => {
  it('get the role that their words speak of', () => {
    expect(rolesOfLines(['My coffee was cold by nine.', 'I poured it away.', 'It hurts to see.', 'Then a friend gave me this bottle.', '12,000 people use one already.', 'It costs less than ten coffees.', 'Tap below and get yours.', 'Until Sunday.']))
      .toEqual(['hook', 'problem', 'problem', 'story', 'proof', 'offer', 'cta', 'cta']);
    expect(rolesOfLines(['Get yours today.', 'It keeps tea hot.', 'For a whole day.'])[0]).toBe('hook');
    expect(rolesOfLines([])).toEqual([]);
  });

  it('are only told by their place in another language', () => {
    expect(rolesOfLines(['Dein Kaffee ist kalt?', 'Diese Flasche hält ihn heiß.', 'Zwölf Stunden.', 'Jetzt bestellen.'], false)).toEqual(['hook', 'demo', 'demo', 'cta']);
    expect(rolesOfLines(['Nur ein Satz.'], false)).toEqual(['hook']);
  });
});
