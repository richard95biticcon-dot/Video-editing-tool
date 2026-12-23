import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { spokenCards, spokenNumbers, type SpokenCard } from './spoken';

const say = (text: string) => text.split(' ').map((t, i) => ({ text: t, start: i / 2, end: i / 2 + 0.4 }));
/** What stands on the graphics of a sentence: the lines of a number, or the title and the rows of a chart. */
const shown = (text: string): string[] => spokenNumbers(say(text)).map(({ template, fields: { label, value, text, title, data } }) => `${template}: ${(template === 'number' ? [label, value, text] : [title, ...data!.split('\n')]).filter(Boolean).join(' / ')}`);

describe('numbers that are said', () => {
  it('are shown with the words around them, as digits', () => {
    expect(shown('And then we sold twelve thousand mugs in the first year.')).toEqual(['number: We sold / 12,000 / mugs in the first year']);
    expect(shown('It takes just three minutes to clean.')).toEqual(['number: It takes just / 3 minutes / to clean']);
    expect(shown('Look, it costs 29 dollars.')).toEqual(['number: It costs / $29']);
    expect(shown('Das kostet 29 Euro im Monat.')).toEqual(['number: Das kostet / 29 € / im Monat']);
    expect(shown("That's 40 percent less than a new one.")).toEqual(["number: That's / 40% / less than a new one"]);
    expect(shown("It's three times faster than a towel.")).toEqual(["number: It's / 3 / times faster than a towel"]);
    expect(shown('In 2024 we sold 12,000 mugs.')).toEqual(['number: In 2024 we sold / 12,000 / mugs']);
    expect(shown('If you buy two, you get 20% off.')).toEqual(['number: If you buy two, you get / 20% / off']);
  });

  it('keep the value they were said with', () => {
    const number = (text: string) => spokenNumbers(say(`We counted ${text} of it.`))[0]?.number ?? spokenNumbers(say(`We counted ${text} mugs.`))[0]?.number;
    expect(['two hundred and fifty thousand', 'one point two million', 'two and a half million', 'a million and a half', 'a hundred and twenty', 'fifteen hundred', 'forty-five', '12 thousand', '1.2 million', '12k'].map(number))
      .toEqual(['250,000', '1.2 million', '2.5 million', '1.5 million', '120', '1,500', '45', '12,000', '1.2 million', '12k']);
    expect(['zero point five percent', 'three and a half hours', 'five million dollars', '$49.99', 'nine out of ten', '3 in 4'].map((text) => spokenNumbers(say(`That is ${text} better than before.`))[0]?.number))
      .toEqual(['0.5%', '3.5 hours', '$5 million', '$49.99', '9 out of 10', '3 in 4']);
  });

  it('are a ring when they are a share of something', () => {
    expect(shown('More than 73 percent of our customers come back within a month.')).toEqual(['ring: More than / of our customers come back within a month 73%']);
    expect(shown('Three out of four would buy it again.')).toEqual(['ring: would buy it again 3 out of 4']);
    expect(shown('73 Prozent der Kunden kaufen wieder.')).toEqual(['ring: der Kunden kaufen wieder 73%']);
  });

  it('are bars when they are compared', () => {
    expect(shown('We went from 12 orders a day to 140 orders a day.')).toEqual(['bars: We went from 12 orders a day to 140 orders a day / From 12 / * To 140']);
    expect(shown('We lowered the error rate from 30 to 5 percent.')).toEqual(['bars: We lowered the error rate from 30 to 5 percent / From 30% / * To 5%']);
    expect(shown("62% said it doesn't leak and 48% said it keeps coffee hot.")).toEqual(["bars: Said it doesn't leak 62% / Said it keeps coffee hot 48%"]);
    expect(shown('Sweden has 62%, Norway 48%, and Denmark 30%.')).toEqual(['bars: Sweden has 62% / Norway 48% / Denmark 30%']);
  });

  it('are left alone when they are a date, a name, a guess, a range, or nothing much', () => {
    for (const text of [
      'In 2024 everything changed.', 'Our 2024 sales were great.', 'Twenty twenty four was our best year.', 'Call me at 9 am.', 'See you on May 15.', 'We are open from 9 to 5.', 'Open 24/7.', 'Episode 12 is about sleep.', 'The iPhone 15 looks great.', 'The Model 30 looks great.',
      'It takes 10 to 15 minutes.', 'Between 10 and 15 people came.', '200 - 300 people came.', 'Half a million people watched it.', 'A couple hundred people came.', 'He is 30 years old.', 'There are two things you need.', 'One two three go.', 'It was minus twenty degrees outside.', 'We tested 4K video.',
      "I'm a hundred percent sure.", "I've told you a hundred times.", "It's fifty-fifty.", "We're at 120 now.", 'It costs 29 dollars and 99 cents.', 'Ninety-nine percent.',
    ]) expect(shown(text), text).toEqual([]);
  });

  it('are left out when their graphic would say something else than the sentence', () => {
    expect(shown('Would you pay 50 dollars for this?')).toEqual([]);
    expect(shown("Nobody in my parents' garage believed us back then, when all of it began, but in the end we sold 12,000 mugs.")).toEqual([]);
    expect(shown("People say 12,000 mugs were sold, but that's a myth, and only 90 people bought one.")).toEqual([]);
    // What is on the graphic as well can stay.
    expect(shown("73% of our customers don't come back.")).toEqual(["ring: of our customers don't come back 73%"]);
    expect(shown('Did you know that 80% of people brush their teeth wrong?')).toEqual(['ring: of people brush their teeth wrong 80%']);
  });

  it('get the thought they stand in, when the sentence goes on', () => {
    expect(shown('So we looked at 214 reviews, and most people said the same thing.')).toEqual(['number: We looked at / 214 / reviews']);
    expect(shown('We made 300,000 dollars and hired 14 people in the same year.')).toEqual(['number: We made / $300,000', 'number: Hired / 14 / people in the same year']);
    expect(shown('In the first 30 days we got 40 new customers.')).toEqual(['number: In the first 30 days we got / 40 / new customers']);
    expect(shown('Over 90 days, the skin gets smoother for eight out of ten women who tried it.')).toEqual(['ring: The skin gets smoother for / women who tried it 8 out of 10']);
  });

  it('come up while they are said, and stay until they could be read, or the next one comes', () => {
    const found = spokenNumbers(say('Listen up. We sold twelve thousand mugs in the first year. We made 300,000 dollars and hired 14 people.'));
    expect(found.map((n) => n.number)).toEqual(['12,000', '$300,000', '14']);
    expect(found[0]).toMatchObject({ start: 2, end: 2.9, until: 5.4, said: 'We sold twelve thousand mugs in the first year' });
    const [first, second, third] = spokenCards(found) as [SpokenCard, SpokenCard, SpokenCard];
    expect(first).toMatchObject({ template: 'number', at: 1.65, fields: { build: 0.9, value: '12,000' } });
    expect(first.at + first.duration).toBeGreaterThan(5.4);
    expect(second.at + second.duration).toBeCloseTo(third.at);
    expect(third.at + third.duration).toBeGreaterThan(9);
    expect(spokenCards(found, 9)[2]!.duration).toBeCloseTo(9 - third.at);
    const e = new Editor();
    const { clipId } = e.run('add_card', first);
    expect(e.clip(clipId).name).toBe('Counting number: 12,000');
    expect(e.lastNotes).toEqual([]);
  });
});
