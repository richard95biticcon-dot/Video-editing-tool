import { emptyBrand, FONTS } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { blocksOf } from '../lib/docs';
import { lookOf, swatchesIn } from './guide';

const look = (text: string) => lookOf(blocksOf(text), FONTS, emptyBrand().colors);

const GUIDE = `[Page 1]
Brand guide, version 3

[Page 2]
# Colours
Pine

#1F3A34
Backgrounds, text on light

Straw

#E8D9B5
Text on pine, backgrounds

Honey

#C9973F
Honey only

Rust

#D8562A
The rust flavour, and the one button we have

# Type
Headlines: Poppins SemiBold, sentence case, never all capitals. Small text: Inter Regular.
Captions: Poppins, white on a pine box.`;

describe('a brand guide', () => {
  it('gives the colours in the order of the brand kit, by what each is for', () => {
    expect(look(GUIDE)).toMatchObject({ colors: ['#e8d9b5', '#1f3a34', '#d8562a', '#c9973f'], headingFont: 'Poppins', bodyFont: 'Inter' });
    expect(look(GUIDE)).not.toHaveProperty('instead');
  });

  it('says how heavy titles are, when the guide does', () => {
    expect(look(GUIDE)).toHaveProperty('headingWeight', 600);
    expect(look('Titles: Gotham Bold\nBody: Georgia Regular')).toHaveProperty('headingWeight', 700);
    expect(look('Headlines: Poppins, never light.')).not.toHaveProperty('headingWeight');
  });

  it('gives captions their type, their colour and their box', () => {
    expect(look(GUIDE)!.captions).toEqual({ said: 'Poppins, white on a pine box', preset: 'broadcast', style: { font: 'Poppins', fill: '#ffffff', activeColor: '#ffffff', box: { color: '#1f3a34' } } });
    expect(look('Captions are set in Inter Bold, yellow (#ffd400).')!.captions).toMatchObject({ preset: 'clean', style: { font: 'Inter', weight: 700, fill: '#ffd400', activeColor: '#ffd400' } });
  });

  it('takes the closest typeface for one that is not here, and says which it stands for', () => {
    expect(look('Titles: Gotham Bold\nBody: Georgia Regular')).toMatchObject({ headingFont: 'Montserrat', bodyFont: 'Inter', instead: 'Gotham' });
    // "Sentence case" is no typeface.
    expect(look('Headlines: Sentence case, never in capitals.')).toBeNull();
  });

  it('says nothing about papers that say nothing about the look', () => {
    expect(look('# Offer\nFree shipping until 31 January.')).toBeNull();
    expect(look('The button should be #ff0000.')).toBeNull();
  });
});

describe('colours on paper', () => {
  const all = (text: string) => swatchesIn(blocksOf(text)).map((s) => [s.name, s.hex, s.use]);
  it('are named in front of the number, above it, or in a table', () => {
    expect(all('Pine #1F3A34 – backgrounds\nStraw #E8D9B5')).toEqual([['Pine', '#1f3a34', 'backgrounds'], ['Straw', '#e8d9b5', '']]);
    expect(all('Pine\n#1F3A34\nRGB 31 58 52\nStraw\n#E8D9B5')).toEqual([['Pine', '#1f3a34', ''], ['Straw', '#e8d9b5', '']]);
    expect(all('Colour\tNumber\tUse\nPine\t#1F3A34\tBackgrounds\nStraw\t#E8D9B5\tText')).toEqual([['Pine', '#1f3a34', 'Backgrounds'], ['Straw', '#e8d9b5', 'Text']]);
    expect(all('Pine\tStraw\n#1F3A34\t#E8D9B5')).toEqual([['Pine', '#1f3a34', ''], ['Straw', '#e8d9b5', '']]);
    expect(all('Background: Pine (HEX 1F3A34)')).toEqual([['Pine', '#1f3a34', 'Background']]);
  });

  it('are sorted like those of a logo when nobody says what they are for', () => {
    expect(look('Pine #1F3A34\nRust #D8562A\nSnow #FFFFFF')!.colors).toHaveLength(3);
    expect(look('Pine #1F3A34\nRust #D8562A\nSnow #FFFFFF')!.colors![2]).toBe('#d8562a');
  });
});
