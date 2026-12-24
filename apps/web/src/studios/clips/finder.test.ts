import { closing, lineEnd } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { findLocally, headlinesFrom, judge, keywords, openingsFrom, titleFrom, usualCount } from './finder';
import { overlap, type Line } from './moments';

/** "M: text" lines at two and a half words a second. `[laugh]` marks a loud reaction after the line. */
function talk(script: string): Line[] {
  let at = 0;
  return script.trim().split('\n').map((row) => {
    const [, speaker, rest] = /^\s*(\w): (.*)$/.exec(row)!;
    const text = rest!.replace(' [laugh]', '');
    const words = text.split(' ').length;
    const start = at + 0.3;
    const end = start + words / 2.5;
    const reaction = text === rest ? null : { start: end + 0.2, end: end + 1.2 };
    at = reaction ? reaction.end + 0.2 : end;
    return { text, start, end, speaker, words, gap: 0.3, level: null, reaction };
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
      expect(SHOW.some((l) => l.start === f.start) && SHOW.some((l) => lineEnd(l) === f.end)).toBe(true);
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

describe('where a moment ends', () => {
  const [scared, bought, reply, open] = [14, 16, 17, 18].map((i) => SHOW[i]!);
  it('is after the laugh and after the short answer to it', () => {
    expect(closing(SHOW, 16)).toEqual({ to: 17, end: reply!.end });
    expect(closing(SHOW, 7)).toEqual({ to: 8, end: SHOW[8]!.end });
    expect(findLocally(SHOW, { ...limits, count: 5 }).some((f) => f.start <= scared!.start && f.end === reply!.end)).toBe(true);
  });
  it('is the line itself where nobody reacts, or where the answer is one that was asked for', () => {
    expect(closing(SHOW, 18)).toEqual({ to: 18, end: open!.end });
    expect(closing(talk('M: Did it work?\nT: No.\nT: Never.'), 0).to).toBe(0);
    expect(closing(talk('T: I nearly gave up.\nM: Hmm.\nT: Every day.'), 0).to).toBe(0);
  });
  it('says so, and asks for a laugh that was left out', () => {
    const times = { start: scared!.start, end: reply!.end };
    expect(judge(SHOW, times)!.why).toContain('Ends on a sound without words, such as a laugh, and "No way".');
    expect(judge(SHOW, { ...times, end: bought!.end })!.warnings).toContain('Something is heard right after its end. Take it in if it is a laugh, or an answer that nobody wrote down.');
    expect(judge(SHOW, { ...times, end: bought!.end - 1 })).toMatchObject({ warnings: ['It stops in the middle of a sentence.'], scores: { payoff: 1 } });
  });
  it('takes in how the story turned out when that follows at once', () => {
    const story = talk(`
      M: Has it ever gone wrong?
      T: One Saturday I dropped two hundred croissants on the floor in front of a full shop.
      T: The oven was broken, my brother was ill, and everybody was looking at me.
      T: I sat down on the floor and I started laughing, and I could not stop.
      T: A woman in the queue wrote about it the next day.
      T: That was the best review we ever got.
      M: Let's talk about flour.
      T: We buy it from a mill that is about ten miles away from here.
      T: It comes in sacks and we have to carry them up the stairs ourselves.
    `);
    expect(findLocally(story, { minSeconds: 12, maxSeconds: 40, count: 1 })[0]!.end).toBe(story[5]!.end);
  });
});

describe('where a moment begins', () => {
  const LATER = talk(`
    M: I want to go back to something you said earlier, about the lights and the ovens.
    M: Do you share everything with the team now, the good weeks and the bad ones too?
    T: Every Friday I put the numbers on the wall and everybody can see them.
    T: Our electricity bill dropped by thirty percent in two months because of that.
    T: The people who pay attention to a number are the ones who change it.
    M: That's brilliant.
  `);
  it('is neither a line that points back nor a long question whose answer stands alone', () => {
    const [found] = findLocally(LATER, { minSeconds: 10, maxSeconds: 40, count: 1 });
    expect([LATER[2]!.start, LATER[3]!.start]).toContain(found!.start);
  });
  it('may be a short question, or one whose answer needs it', () => {
    const short = talk('M: Has it ever gone wrong?\nT: Two hundred croissants went over her coat and everybody saw it.');
    expect(judge(short, { start: 0, end: 99 })!.warnings).toEqual([]);
    const needed = talk('M: Is it true that you sold everything you had to buy the first oven?\nT: Yes, all of it.');
    expect(judge(needed, { start: 0, end: 99 })!.warnings).toEqual([]);
  });
  it('says what is wrong with an opening, and about the one it has now', () => {
    const from = (i: number) => judge(LATER, { start: LATER[i]!.start, end: LATER[5]!.end })!;
    expect(from(0)).toMatchObject({ warnings: ['It opens by pointing back to something said earlier. Start at the line after it.'], scores: { hook: 0, standalone: 2 } });
    expect(from(1).warnings).toEqual(['It opens on a long question. The answer makes sense without it: "Every Friday I put the numbers on the wall".']);
    expect(from(3)).toMatchObject({ why: expect.stringMatching(/^Opens on a number\./), warnings: [] });
    expect(from(3).scores.hook).toBeGreaterThan(from(4).scores.hook!);
  });
  it('knows a line that speaks of somebody nobody has met', () => {
    const judged = (text: string) => judge(talk(`T: ${text}`), { start: 0, end: 99 })!.warnings;
    expect(judged('I sat all four of them down and told the truth.')).toEqual(['Its first line says "them" before anybody knows who that is.']);
    for (const clear of ['Nobody thanks you for being cheap, they just expect it.', 'My brother said he would help.', 'When Maya called, she was crying.', 'Banks lie because they can.']) expect(judged(clear)).toEqual([]);
  });
  it('reads only what is left of a line that is cut into', () => {
    const line = LATER[3]!;
    expect(judge(LATER, { start: line.start + 1, end: LATER[5]!.end }, 'dropped by thirty percent in two months.')!.why).toMatch(/^Opens on a number\./);
    expect(judge(LATER, { start: 500, end: 600 })).toBeNull();
  });
});

describe('titleFrom', () => {
  it('breaks off where a part of the sentence ends, and shows that it goes on', () => {
    expect(titleFrom('I would rather sleep three hours a night than charge fifty pence more for a loaf.', 11)).toBe('I would rather sleep three hours a night…');
    expect(titleFrom('I swear, he bought two loaves and he didn\'t say a word about it.')).toBe('I swear, he bought two loaves…');
    expect(titleFrom('Our electricity bill dropped by thirty percent in two months.')).toBe('Our electricity bill dropped by thirty percent…');
  });
  it('leaves a short line whole', () => expect(titleFrom('um, That\'s how scared I was.')).toBe('That\'s how scared I was'));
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
