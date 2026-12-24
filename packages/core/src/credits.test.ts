import { expect, it } from 'vitest';
import { creditLines, wantsCredit } from './credits';
import { makeAsset } from './defaults';
import type { Clip } from './types';

const song = (license: string, author = 'Al Berg') => makeAsset({ id: `ast_${license}`, kind: 'audio', name: 'dawn.mp3', rights: { source: 'ccMixter', author, license } });

it('knows the licences that ask for a name', () => {
  expect(['CC BY 3.0', 'CC-BY-SA 4.0', 'Free with attribution', 'CC0', 'Pixabay licence'].map((l) => wantsCredit(song(l)))).toEqual([true, true, true, false, false]);
});

it('finds the lines that name somebody, and no others', () => {
  const [named, free] = [song('CC BY 3.0'), song('CC0', 'Mo Lind')];
  const names = creditLines({ assets: { [named.id]: named, [free.id]: free } });
  const says = (text: string) => names({ text: { text } } as Clip);
  expect(['Music: Dawn by Al Berg, CC BY 3.0', '*al berg*', 'Al Bergmann is new', 'Alberg', 'Music by Mo Lind'].map(says)).toEqual([true, true, false, false, false]);
  expect(names({ name: 'Al Berg' } as Clip)).toBe(false);
});
