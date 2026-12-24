import { describe, expect, it } from 'vitest';
import { onVoice } from './onVoice';

const words = (...list: [string, number, number][]) => list.map(([text, start, end]) => ({ text, start, end }));
const times = (list: { start: number; end: number }[]) => list.map((w) => [w.start, w.end]);

describe('the times of words beside a pause', () => {
  it('goes on to where the voice ends, so that no cut falls into the last word', () => {
    expect(times(onVoice(words(['iced', 2.66, 2.98], ['coffee.', 2.98, 3]), [[0, 1.02], [3.45, 4.36]]))).toEqual([[2.66, 2.98], [2.98, 3.45]]);
  });

  it('begins with the voice, not in the pause before it or a moment late', () => {
    expect(times(onVoice(words(['Stop', 0.77, 1.44], ['paying', 1.44, 1.8]), [[0, 1.02], [1.8, 2.5]]))).toEqual([[1.02, 1.44], [1.44, 1.8]]);
    expect(times(onVoice(words(['Stop', 1.2, 1.44]), [[0, 1.02], [1.44, 2]]))).toEqual([[1.02, 1.44]]);
  });

  it('does not last through a pause: the word is where most of it is heard', () => {
    expect(times(onVoice(words(['I', 12.7, 12.98], ['keep', 12.98, 14.3], ['it', 14.3, 14.5]), [[11.42, 12.41], [13.07, 13.92], [14.5, 15]]))).toEqual([[12.41, 13.07], [13.92, 14.3], [14.3, 14.5]]);
  });

  it('may hold a short stop, as before a hard sound', () => {
    expect(times(onVoice(words(['cocktail', 1, 1.9]), [[0, 1], [1.4, 1.62], [1.9, 3]]))).toEqual([[1, 1.9]]);
  });

  it('stays as it is far from a pause, where the file ends without one, and for a word too quiet to be measured', () => {
    const list = words(['so', 0.4, 0.6], ['that', 0.6, 0.9], ['(whispers)', 3.2, 3.6], ['is', 5.5, 5.7]);
    expect(onVoice(list, [[3, 4]])).toEqual(list);
    expect(onVoice(list, [])).toEqual(list);
  });

  it('changes nothing the second time', () => {
    const silences: [number, number][] = [[0, 0.91], [3.33, 4.36], [5.62, 6.71]];
    const once = onVoice(words(['My', 0.87, 1.12], ['why.', 3.08, 3.4], ['No,', 4.4, 4.66], ['fast.', 5.2, 5.4], ['My', 6.76, 6.98]), silences);
    expect(once.at(-2)).toMatchObject({ end: 5.62 });
    expect(onVoice(once, silences)).toEqual(once);
  });
});
