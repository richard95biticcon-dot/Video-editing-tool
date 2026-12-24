import { describe, expect, it } from 'vitest';
import { linesIn, repeatsIn } from './paper';
import { BROKEN_OFF, FALSE_START, inOrder, judgeTakes, restartsIn, SAID_AGAIN, SAID_BETTER, TO_THE_CREW, type Take } from './takes';
import type { TranscriptWord } from './types';

/** Lines as they are heard, a second apart. "Ana: text" names the speaker, "[0.5]" is a silence of that length. */
function heard(...lines: string[]): TranscriptWord[] {
  let at = 0;
  return lines.flatMap((line) => {
    const [, speaker, text] = /^(?:(\w+): )?(.*)$/.exec(line)!;
    const words = text!.split(' ').flatMap((word) => {
      const silence = /^\[([\d.]+)\]$/.exec(word);
      if (silence) at += Number(silence[1]);
      return silence ? [] : [{ text: word, start: (at += 0.05), end: (at += 0.25), ...(speaker ? { speaker } : {}) }];
    });
    at += 1;
    return words;
  });
}
const project = { fixes: {}, brand: { spellings: [] } } as never;
const takes = (assetId: string, ...lines: string[]): Take[] => linesIn(project, assetId, heard(...lines));
const verdicts = (...lines: Take[][]) => judgeTakes(lines.flat()).map((l) => l.out ?? 'keep');

describe('takes', () => {
  it('keeps the last good take of a line, however it was worded', () => {
    expect(verdicts(takes('a', 'Here is exactly how it works for you.', 'You drop the footage in.', 'Here\'s exactly how this works for you.'))).toEqual([SAID_AGAIN, 'keep', 'keep']);
  });

  it('does not take a worse take only because it came last', () => {
    expect(verdicts(takes('a', 'The first draft took me four minutes to make.', 'The first draft took um me uh um four minutes to make.'))).toEqual(['keep', SAID_BETTER]);
    expect(verdicts(takes('a', 'The first draft took me four minutes to make.', 'The first draft took me four...'))).toEqual(['keep', BROKEN_OFF]);
  });

  it('drops a line that was only begun', () => {
    expect(verdicts(takes('a', 'Most people cut their', 'Most people cut their videos the slow way.', 'I did too.'))).toEqual([FALSE_START, 'keep', 'keep']);
  });

  it('leaves a finished sentence alone, even when the next one begins the same', () => {
    expect(verdicts(takes('a', 'I did too.', 'I did too many of them.'))).toEqual(['keep', 'keep']);
  });

  it('is not misled by a full stop that the transcriber put behind half a line', () => {
    expect(verdicts(takes('a', 'I keep it in the fridge at work, and at 3 I open one instead of.', 'I keep it in the fridge at work, and at 3 I open one instead of queuing for 10 minutes.'))).toEqual([FALSE_START, 'keep']);
    expect(verdicts(takes('a', 'Your first pack with free shipping.', 'Your first pack with free shipping until the end of January, the link is below.'))).toEqual([FALSE_START, 'keep']);
    expect(verdicts(takes('a', 'I have never heard of the.', 'We opened in May.'))).toEqual(['keep', 'keep']);
  });

  it('hears a slip at the end of a line, and a remark between two goes at one', () => {
    expect(verdicts(takes('a', 'I drank four coffees a day and [0.5] sorry, again.', 'I drank four coffees a day and I was still tired.'))).toEqual([FALSE_START, 'keep']);
    expect(verdicts(takes('a', 'My barista hates this can, and here is why.', 'No, that was too fast.', 'My barista hates this can, and here is why.'))).toEqual([SAID_AGAIN, TO_THE_CREW, 'keep']);
    // "With, uh, with free shipping", as the free transcriber writes it down.
    expect(verdicts(takes('a', 'Your first pack with up with free shipping.', 'Your first pack with free shipping until the end of January, the link is below.'))).toEqual([FALSE_START, 'keep']);
    expect(verdicts(takes('a', 'We ship it day after day to you.', 'We ship it to people in four countries, all of them in Europe.'))).toEqual(['keep', 'keep']);
    // Anywhere else it is what somebody has to say.
    expect(verdicts(takes('a', 'They wanted it in a week.', 'No, that was too fast.', 'So we took a month for it.'))).toEqual(['keep', 'keep', 'keep']);
    expect(verdicts(takes('a', 'I told her that I was sorry.', 'I told her that I was leaving for good.'))).toEqual(['keep', 'keep']);
  });

  it('does not take a list for repeats', () => {
    expect(verdicts(takes('a', 'Step one is to drop all the footage in here.', 'Step two is to drop all the music in here.'))).toEqual(['keep', 'keep']);
  });

  it('hears what is meant for the people behind the camera', () => {
    expect(verdicts(takes('a', 'Okay, take two.', 'Sorry, let me start again.', 'Let me start with the price.', 'Is it recording?'))).toEqual([TO_THE_CREW, TO_THE_CREW, 'keep', TO_THE_CREW]);
    expect(verdicts(takes('a', 'Can we do that one again?', 'I would buy it again.', 'Let\'s try that again.', 'Would you do it again?'))).toEqual([TO_THE_CREW, 'keep', TO_THE_CREW, 'keep']);
  });

  it('does not mix up two people, short answers, or a line that comes back much later', () => {
    expect(verdicts(takes('a', 'Ana: So you cut the whole thing yourself.', 'Ben: So you cut the whole thing yourself.'))).toEqual(['keep', 'keep']);
    expect(verdicts(takes('a', 'Yes.', 'No.', 'Yes.'))).toEqual(['keep', 'keep', 'keep']);
    const talk = Array.from({ length: 16 }, (_, i) => `Now comes point ${['a', 'b', 'c', 'd'][i % 4]}${i} with words of its own number ${i}.`);
    expect(verdicts(takes('a', 'Try it free with the link below.', ...talk, 'Try it free with the link below.')).filter((v) => v !== 'keep')).toEqual([]);
  });

  it('compares files with each other and leaves a line that was said once in its place', () => {
    const lines = [...takes('one', 'This is the opening of the ad.', 'Then we show what it does.', 'And this is how it ends today.'), ...takes('two', 'This is the opening of the ad.', 'Then we show what it does.')];
    const judged = judgeTakes(lines);
    const told = inOrder(judged).filter((i) => judged[i]!.out === undefined).map((i) => `${judged[i]!.assetId} ${judged[i]!.text}`);
    expect(told).toEqual(['two This is the opening of the ad.', 'two Then we show what it does.', 'one And this is how it ends today.']);
  });

  it('finds the first go of a phrase that was started twice', () => {
    const at = (text: string) => restartsIn(heard(text)).map(({ from, to }) => text.split(' ').slice(from, to + 1).join(' '));
    expect(at('So the best way, the best way to cut is this')).toEqual(['the best way,']);
    expect(at('I I think the the price is fair')).toEqual(['I', 'the']);
    expect(at('It is very very good')).toEqual([]);
    expect(at('Call 55 55 55 55 now')).toEqual([]);
    expect(at('We did it. We did it again')).toEqual([]);
  });

  it('does not call a line on the timeline a repeat of itself when it is used twice', () => {
    const words = linesIn(project, 'a', heard('This one line is the teaser of it all.')).flatMap((l) => l.words.map((w) => ({ ...w, assetId: 'a' })));
    const later = words.map((w) => ({ ...w, start: w.start + 20, end: w.end + 20 }));
    expect(repeatsIn([...words, ...later])).toEqual([]);
    const retake = later.map((w) => ({ ...w, index: w.index + 40 }));
    expect(repeatsIn([...words, ...retake])).toEqual([{ from: 0, to: 8, why: SAID_AGAIN }]);
  });

  it('takes a remark between two takes out with them, and leaves an apology in a conversation alone', () => {
    const dropped = (...lines: string[]) => {
      const words = takes('a', ...lines).flatMap((l) => l.words.map((w) => ({ ...w, assetId: 'a' })));
      return repeatsIn(words).map(({ from, to }) => words.slice(from, to + 1).map((w) => w.text).join(' '));
    };
    expect(dropped('Two years ago I nearly closed the shop.', 'Sorry.', 'Once more.', 'Two years ago I nearly closed my shop.', 'Then it got better.')).toEqual(['Two years ago I nearly closed the shop.', 'Sorry.', 'Once more.']);
    expect(dropped('Ana: You are late for the third time.', 'Ben: Sorry.', 'Ana: It is fine, sit down.')).toEqual([]);
  });
});
