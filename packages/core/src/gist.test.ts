import { describe, expect, it } from 'vitest';
import { gistOf, type Choice } from './gist';
import type { ProjectKind } from './types';

/** "M: text" lines, two and a half words a second. An empty line is a long silence, `---` another recording. */
function talk(script: string): Choice[] {
  let [at, assetId, gap] = [0, 'one', 0.3];
  return script.trim().split('\n').map((row) => row.trim()).flatMap((row): Choice[] => {
    if (row === '---') { [at, assetId] = [0, 'two']; return []; }
    if (!row) { [at, gap] = [at + 8, 8]; return []; }
    const [, speaker, text] = /^(\w): (.*)$/.exec(row)!;
    const words = text!.split(' ').length;
    const start = at + 0.3;
    at = start + words / 2.5;
    const line = { text: text!, start, end: at, speaker, words, gap, level: null, reaction: null, assetId, takes: words / 2.5 + 0.3 };
    gap = 0.3;
    return [line];
  });
}

const SHOW = talk(`
  M: Welcome back to the show, this is episode forty-one.
  M: Today I'm sitting down with Tom, who runs a bakery in Leeds.
  T: Thanks for having me, it's good to be here.
  M: How did it all begin?
  T: Two years ago I had eleven pounds in the bank and four people waiting to be paid.
  T: I sat all of them down at six in the morning and I said there is no money left.
  T: Nobody left, not one of them.
  T: That was the moment I realised I had been hiding the numbers from the only people who could help.
  M: Before we go on, a quick word from our sponsor, Ledgerly.
  M: Ledgerly does your books while you sleep and never makes a mistake, which nobody else can say.
  M: Listeners of the show get the first two months free with the code bake.
  M: Let's talk about mornings, because people have a romantic idea of them.
  T: They imagine the sunrise and the smell of bread in the oven.
  T: Raising my prices was the decision I was scared of for three years.
  T: I would rather sleep three hours a night than charge fifty pence more for a loaf.
  M: How many people complained when you did it?
  T: One.
  T: He came back the next day and bought two.
  T: The shop is open from seven until the bread is gone.
  T: We sell rolls and buns and also some cakes on a Saturday.
`);

const kept = (lines: Choice[], seconds: number, kind?: ProjectKind): Choice[] => {
  const keep = gistOf(lines, seconds, kind);
  return lines.filter((_, i) => keep[i]);
};
const long = (lines: Choice[]): number => lines.reduce((n, l) => n + l.takes, 0);
const said = (lines: Choice[]): string[] => lines.map((l) => l.text);

describe('gistOf', () => {
  it('keeps everything when there is room for it', () => {
    expect(kept(SHOW, long(SHOW) + 1)).toHaveLength(SHOW.length);
  });

  it('is never longer than it may be, and not much shorter either', () => {
    for (const seconds of [10, 15, 20, 30, 45, 60, 75]) {
      const length = long(kept(SHOW, seconds));
      expect(length, `${seconds} s`).toBeLessThanOrEqual(seconds + 0.1);
      expect(length, `${seconds} s`).toBeGreaterThan(seconds * 0.55);
    }
  });

  it('takes the story and not the show talking about itself', () => {
    expect(said(kept(SHOW, 45)).slice(0, 4)).toEqual(said(SHOW.slice(4, 8)));
    for (const seconds of [15, 30, 45, 60]) expect(said(kept(SHOW, seconds)).join(' '), `${seconds} s`).not.toMatch(/Ledgerly|Welcome|Thanks for having|code bake/);
  });

  it('keeps whole stretches instead of single lines from everywhere', () => {
    for (const seconds of [15, 30, 45]) {
      const keep = gistOf(SHOW, seconds);
      expect(keep.filter((k, i) => k && !keep[i - 1]).length, `${seconds} s`).toBeLessThanOrEqual(2);
    }
  });

  it('does not end on a question or a promise, and does not begin with an answer that needs its question', () => {
    const lines = talk(`
      M: How many people did you have to let go back then?
      T: None of the twelve.
      T: I sold my car on a Tuesday and paid everybody in cash.
      T: My wife did not speak to me for a week.
      T: So here is what I got wrong.
      T: I thought a boss has to know the answer before anybody asks.
      M: And what do you do today when something goes wrong?
      T: I ask the youngest person in the room first.
    `);
    for (const seconds of [8, 10, 12, 16, 20, 24]) {
      const text = said(kept(lines, seconds));
      expect(text.at(-1), `${seconds} s`).not.toMatch(/\?$|got wrong\.$/);
      expect(text[0], `${seconds} s`).not.toBe('None of the twelve.');
    }
  });

  it('goes from one recording to the next', () => {
    const lines = talk(`
      T: The van is parked behind the house next to the bins.
      T: There is a tree in front of the van and a bench.
      T: I lost eleven thousand pounds in one night and nobody told me.
      ---
      T: I was scared to open the letter for nine days.
      T: The shop has a door and a small window at the side.
      T: The bench is made of wood and it stands in the sun.
    `);
    expect(said(kept(lines, 11))).toEqual(['I lost eleven thousand pounds in one night and nobody told me.', 'I was scared to open the letter for nine days.']);
  });

  it('gives one line when none is short enough, and the one that is nearest', () => {
    const lines = talk(`T: ${'word '.repeat(60).trim()}\nT: ${'other '.repeat(40).trim()}\nT: coffee break`);
    expect(kept(lines, 12).map((l) => l.words)).toEqual([40]);
    expect(kept(lines.slice(0, 1), 5)).toHaveLength(1);
  });

  it('ends an ad with what it asks for, said once, and begins it near its beginning', () => {
    const lines = talk(`
      A: I've had back pain for about six years, and I tried everything.
      A: Pillows, a new chair, forty dollar creams, you name it.
      A: My sister sent me this cushion and I honestly thought it was a joke.
      A: But I sat on it for a week and I stopped noticing my back.
      A: I work at a desk nine hours a day.
      A: The cover comes off and you can wash it, which matters if you have kids.
      A: I have two kids and one of them put yoghurt on it on the first day.
      A: It was sixty dollars, and I was annoyed about that for two weeks.
      A: They give you a hundred nights, so if it does nothing you send it back.
      A: If you sit all day, just try it for a week.
      A: The link is down there.
      A: The link is below.
    `);
    for (const seconds of [15, 20, 30]) {
      const text = said(kept(lines, seconds, 'ad'));
      expect(text.slice(-2), `${seconds} s`).toEqual(['If you sit all day, just try it for a week.', 'The link is below.']);
      expect(text, `${seconds} s`).not.toContain('The link is down there.');
      expect(lines.findIndex((l) => l.text === text[0]), `${seconds} s`).toBeLessThan(3);
      expect(long(kept(lines, seconds, 'ad')), `${seconds} s`).toBeLessThanOrEqual(seconds + 0.1);
    }
    expect(said(kept(lines, 15)).at(-1)).not.toBe('The link is below.');
  });

  it('keeps to the length with hours of talk and many stretches as well', () => {
    const hours = Array.from({ length: 90 }, () => SHOW).flat().map((l, i) => ({ ...l, start: i * 4, end: i * 4 + 3.5 }));
    for (const seconds of [60, 600, 1800]) {
      const length = long(kept(hours, seconds));
      expect(length, `${seconds} s`).toBeLessThanOrEqual(seconds + 0.1);
      expect(length, `${seconds} s`).toBeGreaterThan(seconds * 0.9);
    }
  });
});
