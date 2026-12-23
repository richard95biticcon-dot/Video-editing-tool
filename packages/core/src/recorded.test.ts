import { describe, expect, it } from 'vitest';
import { linesIn } from './paper';
import { takesOfLines, type SpokenFile } from './recorded';
import type { TranscriptWord } from './types';

/** Words as they are heard. "|" is a pause of a second and a half, "/" one in the middle of a sentence. */
function heard(text: string): TranscriptWord[] {
  let at = 0;
  return text.split(' ').flatMap((word) => {
    if (word === '|') at += 1.5;
    else if (word === '/') at += 0.5;
    else return [{ text: word, start: (at += 0.05), end: (at += 0.25) }];
    return [];
  });
}
const project = { fixes: {}, brand: { spellings: [] } } as never;
const file = (assetId: string, text: string): SpokenFile => ({ assetId, words: linesIn(project, assetId, heard(text)).flatMap((l) => l.words) });
const lines = (...texts: string[]) => texts.map((text, i) => ({ id: `l${i + 1}`, text }));
const find = (texts: string[], ...recordings: string[]) => takesOfLines(lines(...texts), recordings.map((text, i) => file(`file${i + 1}`, text)));
const texts = (found: ReturnType<typeof find>, id: string) => (found.get(id) ?? []).map((t) => t.text);

describe('the lines of a script in what was recorded', () => {
  it('finds every line in one long file, whatever the order', () => {
    const found = find(
      ['Your egg sticks to the pan again.', 'This one lets go of everything.', 'Try it for thirty nights.'],
      'Try it for thirty nights. | Your egg sticks to the pan again. | This one lets go of everything.',
    );
    expect(['l1', 'l2', 'l3'].map((id) => texts(found, id))).toEqual([['Your egg sticks to the pan again.'], ['This one lets go of everything.'], ['Try it for thirty nights.']]);
    expect(found.get('l1')![0]).toMatchObject({ assetId: 'file1', fit: 1, why: 'Word for word' });
  });

  it('takes the last good one and offers the others, the best of them first', () => {
    const [best, ...others] = find(
      ['Most people cut their videos the slow way.'],
      'Most people cut the videos in a slow way. | Most people cut their videos the slow way. | Most people um cut their videos the slow way. | Sorry, once more. | Most people cut their videos the slow way. | Most people cut their',
    ).get('l1')!;
    expect(best).toMatchObject({ why: 'Word for word' });
    expect(best!.start).toBeGreaterThan(others[0]!.start);
    expect(others.map((t) => t.why)).toEqual(['Word for word', 'Word for word, an "um"', '3 words different']);
  });

  it('prefers a clean take over a later one with a stumble or a forgotten word', () => {
    expect(texts(find(['The first draft took me four minutes to make.'], 'The first draft took me four minutes to make. | The first draft took me me four minutes to make. | The first draft took four minutes.'), 'l1')).toEqual([
      'The first draft took me four minutes to make.', 'The first draft took me me four minutes to make.', 'The first draft took four minutes.',
    ]);
  });

  it('begins where the line was started again', () => {
    for (const begun of ['Most', 'Most people cut']) {
      expect(find(['Most people cut their videos the slow way.'], `${begun} most people cut their videos the slow way.`).get('l1')).toMatchObject([{ text: 'most people cut their videos the slow way.', why: 'Word for word' }]);
    }
  });

  it('knows a number in digits and in words', () => {
    expect(find(['Now $29, that is 50% off.'], 'Now twenty nine dollars, that\'s fifty percent off.').get('l1')![0]).toMatchObject({ fit: 1 });
  });

  it('takes a small word at the edge along, and cuts a line out of a longer sentence', () => {
    const found = (said: string) => find(['The first draft took four minutes.'], said).get('l1')![0]!;
    expect(found('So the first draft took four minutes.')).toMatchObject({ text: 'So the first draft took four minutes.', why: '1 word different' });
    expect(found('So / the first draft took four minutes.')).toMatchObject({ text: 'the first draft took four minutes.', why: 'Word for word' });
    expect(found('Um the first draft took four minutes.')).toMatchObject({ text: 'the first draft took four minutes.', why: 'Word for word' });
    expect(found('And then I saw that the first draft took four minutes.')).toMatchObject({ text: 'the first draft took four minutes.', why: 'Word for word, cut out of a longer sentence' });
  });

  it('takes two or three words for a line only where they stand alone', () => {
    expect(find(['Try it.'], 'If you try it for a week you will never go back.').size).toBe(0);
    expect(texts(find(['Try it.'], 'If you try it for a week you will never go back. | Try it.'), 'l1')).toEqual(['Try it.']);
    expect(texts(find(['It just slides.'], 'And it just slides. | It just slides off the pan.'), 'l1')).toEqual(['And it just slides.']);
  });

  it('gives a take to the line it says best', () => {
    const found = find(['Stop buying new pans every single year.', 'Stop buying new pans every single time it sticks.'], 'Stop buying new pans every single time it sticks.');
    expect([...found.keys()]).toEqual(['l2']);
    // Two scripts may share a line.
    expect([...find(['The same line in both.', 'The same line in both.'], 'The same line in both.').keys()]).toEqual(['l1', 'l2']);
  });

  it('leaves a breath around the line, and says where the next words begin', () => {
    const [take] = find(['It lets go of everything.'], 'Look at this. | It lets go of everything. / Again. | | | Bye.').get('l1')!;
    expect(take).toMatchObject({ start: 2.37, end: 4.04, next: 4.45 });
    expect(find(['It lets go of everything.'], 'It lets go of everything. | | | Bye.').get('l1')![0]!.next).toBeUndefined();
  });

  it('looks through several files, and does not mistake other talk for the line', () => {
    const found = find(['You drop the footage in and it finds the best line.'], 'You drop the footage and it finds your line.', 'We talked about the footage in the morning, and it was fine.', 'You drop the footage in and it finds the best line.');
    expect(found.get('l1')!.map((t) => t.assetId)).toEqual(['file3', 'file1']);
  });

  it('reads scripts that are written without spaces', () => {
    const said = ['鸡蛋', '不', '再', '粘', '锅', '了。'].map((text, i) => ({ text, start: i * 0.3, end: i * 0.3 + 0.25, index: i }));
    expect(takesOfLines(lines('鸡蛋不再粘锅了。'), [{ assetId: 'a', words: said }]).get('l1')![0]).toMatchObject({ fit: 1 });
  });
});
