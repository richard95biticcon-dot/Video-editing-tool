import { describe, expect, it } from 'vitest';
import { findLocally, headlinesFrom, keywords, openingsFrom, usualCount } from './finder';
import { overlap, type Line } from './moments';

/** "M: text" lines at two and a half words a second. `[laugh]` marks a loud reaction after the line. */
function talk(script: string): Line[] {
  let at = 0;
  return script.trim().split('\n').map((row) => {
    const [, speaker, rest] = /^\s*(\w): (.*)$/.exec(row)!;
    const text = rest!.replace(' [laugh]', '');
    const words = text.split(' ').length;
    const start = at + 0.3;
    at = start + words / 2.5;
    return { text, start, end: at, speaker, words, gap: 0.3, level: null, reaction: text !== rest };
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
  T: That was the moment I realised I had been hiding the numbers from the only people who could help. [laugh]
  M: Wow.
  M: Before we go on, a quick word from our sponsor, Ledgerly.
  M: Ledgerly does your books while you sleep and never makes a mistake, which nobody else can say.
  M: Listeners of the show get the first two months free with the code bake.
  M: Let's talk about mornings, because people have a romantic idea of them.
  T: They imagine the sunrise and the smell of bread in the oven.
  T: Raising my prices was the decision I was scared of for three years.
  T: I would rather sleep three hours a night than charge fifty pence more for a loaf.
  T: One man complained, and he came back the next day and bought two. [laugh]
  M: No way.
  T: The shop is open from seven until the bread is gone.
  T: We sell rolls and buns and also some cakes on a Saturday.
`);
const limits = { minSeconds: 12, maxSeconds: 40 };

describe('findLocally', () => {
  const found = findLocally(SHOW, { ...limits, count: 5 });

  it('finds the stories', () => {
    expect(found.some((f) => overlap(f, { start: SHOW[4]!.start, end: SHOW[7]!.end }) > 0.6)).toBe(true);
    expect(found.some((f) => overlap(f, { start: SHOW[14]!.start, end: SHOW[16]!.end }) > 0.6)).toBe(true);
  });
  it('stays away from the greeting and the advert', () => {
    for (const chore of [0, 1, 2, 9, 10, 11]) expect(found.every((f) => overlap(f, SHOW[chore]!) === 0)).toBe(true);
  });
  it('keeps to the length asked for, on whole lines, without overlaps', () => {
    for (const f of found) {
      expect(f.end - f.start).toBeGreaterThanOrEqual(limits.minSeconds);
      expect(f.end - f.start).toBeLessThanOrEqual(limits.maxSeconds);
      expect(SHOW.some((l) => l.start === f.start) && SHOW.some((l) => l.end === f.end)).toBe(true);
      expect(found.every((g) => g === f || overlap(f, g) < 0.2)).toBe(true);
    }
  });
  it('can look for a subject', () => {
    const about = findLocally(SHOW, { ...limits, count: 5, about: 'price rises' });
    expect(about.length).toBeGreaterThan(0);
    for (const f of about) expect(SHOW.some((l) => l.start >= f.start && l.end <= f.end && /prices/.test(l.text))).toBe(true);
    expect(findLocally(SHOW, { ...limits, count: 5, about: 'submarines' })).toEqual([]);
  });
  it('makes one clip of a recording that is shorter than a clip, and none of silence', () => {
    expect(findLocally(SHOW.slice(4, 8), { minSeconds: 60, maxSeconds: 90, count: 3 })).toHaveLength(1);
    expect(findLocally([], { ...limits, count: 3 })).toEqual([]);
  });
});

describe('headlinesFrom', () => {
  it('gives different lines of nine words or fewer that do not break off', () => {
    const lines = headlinesFrom(SHOW, { from: 4, to: 7 });
    expect(lines[0]).toBe('How did it all begin?');
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line.split(' ').length).toBeLessThanOrEqual(9);
      expect(line).not.toMatch(/ (a|the|and|in|I|to|of)$/);
    }
  });
});

it('offers stronger openings from inside, never the first line', () => {
  const lines = openingsFrom(SHOW, { from: 13, to: 16 });
  expect(lines[0]!.text).toMatch(/scared|rather sleep/);
  expect(lines.map((l) => l.text)).not.toContain(SHOW[13]!.text);
});

it('reduces a request to the words that matter', () => expect(keywords('What about raising the prices?')).toEqual(['raisi', 'pric']));

it('expects more from longer recordings', () => expect([60, 600, 3600, 36000].map(usualCount)).toEqual([3, 6, 24, 24]));
